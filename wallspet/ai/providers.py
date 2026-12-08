"""Small HTTP-only Gemini/OpenAI adapters with a shared tool-call format.

Both ``generate`` and ``agenerate`` accept ChatMessage objects or dictionaries.
Dictionary tool calls use {id, name, arguments}; tool results use role='tool',
name, tool_call_id and content. Images are in-memory bytes in ``images``.
Clients supplied by the caller remain caller-owned.
"""

from __future__ import annotations

import asyncio
from dataclasses import dataclass, field
import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
from typing import Callable
import uuid

import httpx

from wallspet.config import AISettings
from wallspet.contracts import ChatMessage
from .screen import encode_image_base64


@dataclass
class ProviderResponse:
    text: str = ""
    tool_calls: list[dict] = field(default_factory=list)
    input_tokens: int = 0
    output_tokens: int = 0
    model: str = ""
    provider: str = ""
    raw_error: str | None = None


def _messages(messages, image_bytes_list=None) -> list[dict]:
    result = [message.to_dict() if isinstance(message, ChatMessage) else dict(message)
              for message in messages]
    if image_bytes_list:
        if not result or result[-1].get("role") != "user":
            result.append({"role": "user", "content": "请查看附图。"})
        result[-1]["images"] = list(result[-1].get("images", [])) + list(image_bytes_list)
    return result


def _image(image_bytes: bytes) -> tuple[str, str]:
    mime = "image/png" if image_bytes.startswith(b"\x89PNG") else "image/jpeg"
    return encode_image_base64(image_bytes, mime)


def _arguments(value) -> dict:
    if isinstance(value, dict):
        return value
    decoded = json.loads(value or "{}")
    if not isinstance(decoded, dict):
        raise ValueError("工具参数必须是 JSON 对象")
    return decoded


def normalize_tool_call(call: dict) -> dict:
    function = call.get("function", call)
    return {"id": call.get("call_id") or call.get("id") or "call_" + uuid.uuid4().hex,
            "name": function.get("name", ""),
            "arguments": function.get("arguments", function.get("args", {})),
            **{key: call[key] for key in ("gemini_part", "gemini_parts", "response_items") if key in call}}


def _declarations(tools) -> list[dict]:
    result = []
    for tool in tools or []:
        if "functionDeclarations" in tool:
            result.extend(tool["functionDeclarations"])
        else:
            function = tool.get("function", tool)
            result.append({key: function[key] for key in ("name", "description", "parameters")
                           if key in function})
    return result


def _sse(lines):
    """SSE data may span lines or TCP chunks; httpx handles the latter."""
    pending = []
    for line in lines:
        if not line:
            if pending:
                value = "\n".join(pending)
                pending = []
                if value != "[DONE]":
                    yield json.loads(value)
        elif line.startswith("data:"):
            pending.append(line[5:].lstrip())
    if pending and "\n".join(pending) != "[DONE]":
        yield json.loads("\n".join(pending))


async def _async_sse(lines):
    pending = []
    async for line in lines:
        if not line:
            if pending:
                value = "\n".join(pending)
                pending = []
                if value != "[DONE]":
                    yield json.loads(value)
        elif line.startswith("data:"):
            pending.append(line[5:].lstrip())
    if pending and "\n".join(pending) != "[DONE]":
        yield json.loads("\n".join(pending))


class _Accumulator:
    def __init__(self, protocol: str, provider: str, model: str, on_delta=None):
        self.protocol = protocol
        self.response = ProviderResponse(provider=provider, model=model)
        self.on_delta = on_delta
        self.calls: dict[str, dict] = {}
        self.streamed = False
        self.gemini_parts: list[dict] = []
        self.response_items: list[dict] = []

    def text(self, value: str) -> None:
        if value:
            self.response.text += value
            self.streamed = True
            if self.on_delta:
                self.on_delta(value)

    def consume(self, event: dict) -> None:
        if event.get("error") or event.get("type") in {"error", "response.failed"}:
            raise ValueError("服务端返回错误")
        if self.protocol == "gemini":
            usage = event.get("usageMetadata", {})
            self.response.input_tokens = max(self.response.input_tokens, usage.get("promptTokenCount", 0))
            # Thinking tokens are generated/billable output too.
            self.response.output_tokens = max(self.response.output_tokens,
                usage.get("candidatesTokenCount", 0) + usage.get("thoughtsTokenCount", 0))
            candidates = event.get("candidates", [])
            for part in (candidates[0].get("content", {}).get("parts", []) if candidates else []):
                self.gemini_parts.append(part)
                if "text" in part and not part.get("thought"):
                    self.text(part["text"])
                if "functionCall" in part:
                    call = part["functionCall"]
                    self.response.tool_calls.append({"id": call.get("id") or "call_" + uuid.uuid4().hex,
                        "name": call["name"], "arguments": call.get("args", {}),
                        "gemini_part": part})
            if event.get("promptFeedback", {}).get("blockReason"):
                raise ValueError("请求被服务端拦截")
        elif self.protocol == "chat":
            usage = event.get("usage") or {}
            self.response.input_tokens = max(self.response.input_tokens, usage.get("prompt_tokens", 0))
            self.response.output_tokens = max(self.response.output_tokens, usage.get("completion_tokens", 0))
            choices = event.get("choices", [])
            if choices:
                delta = choices[0].get("delta", choices[0].get("message", {}))
                self.text(delta.get("content") or "")
                for fragment in delta.get("tool_calls", []):
                    key = str(fragment.get("index", len(self.calls)))
                    call = self.calls.setdefault(key, {"id": "", "name": "", "arguments": ""})
                    call["id"] = fragment.get("id") or call["id"]
                    function = fragment.get("function", {})
                    call["name"] += function.get("name", "")
                    call["arguments"] += function.get("arguments", "")
        else:
            kind = event.get("type", "")
            if kind == "response.output_text.delta":
                self.text(event.get("delta", ""))
            if kind in {"response.output_item.added", "response.output_item.done"}:
                item = event.get("item", {})
                if kind.endswith(".done") and item:
                    self.response_items.append(item)
                if item.get("type") == "function_call":
                    key = item.get("id") or str(event.get("output_index", 0))
                    call = self.calls.setdefault(key, {"id": "", "name": "", "arguments": ""})
                    call.update(id=item.get("call_id", call["id"]), name=item.get("name", call["name"]))
                    if item.get("arguments"):
                        call["arguments"] = item["arguments"]
            if kind in {"response.function_call_arguments.delta", "response.function_call_arguments.done"}:
                key = event.get("item_id") or str(event.get("output_index", 0))
                call = self.calls.setdefault(key, {"id": "", "name": "", "arguments": ""})
                if kind.endswith(".delta"):
                    call["arguments"] += event.get("delta", "")
                else:
                    call["arguments"] = event.get("arguments", call["arguments"])
            if kind in {"response.completed", "response.incomplete"} or "output" in event:
                data = event.get("response", event)
                if data.get("output"):
                    self.response_items = data["output"]
                usage = data.get("usage") or {}
                self.response.input_tokens = usage.get("input_tokens", 0)
                self.response.output_tokens = usage.get("output_tokens", 0)
                needs_text = not self.streamed
                for item in data.get("output", []):
                    if item.get("type") == "function_call":
                        self.calls[item.get("id", item.get("call_id", ""))] = {
                            "id": item.get("call_id", ""), "name": item["name"],
                            "arguments": item.get("arguments", "{}")}
                    elif needs_text:
                        for part in item.get("content", []):
                            if part.get("type") == "output_text":
                                self.text(part.get("text", ""))

    def finish(self) -> ProviderResponse:
        if self.protocol != "gemini":
            self.response.tool_calls = [normalize_tool_call(call) for call in self.calls.values()]
        if self.response.tool_calls:
            if self.protocol == "gemini":
                self.response.tool_calls[0]["gemini_parts"] = self.gemini_parts
            elif self.protocol == "responses" and self.response_items:
                self.response.tool_calls[0]["response_items"] = self.response_items
        return self.response


class _HTTPProvider:
    provider = ""

    def __init__(self, settings: AISettings, client: httpx.Client | None = None, *,
                 async_client: httpx.AsyncClient | None = None, transport=None,
                 timeout: float = 90.0):
        self.settings = settings
        self.client = client
        self.async_client = async_client
        self.transport = transport
        self.timeout = timeout

    def _error(self, exc=None, status: int | None = None) -> ProviderResponse:
        if status in {401, 403}:
            message = "API 密钥无效或没有权限，请检查 AI 设置。"
        elif status == 429:
            message = "请求太频繁或额度已用完，请稍后再试。"
        elif status:
            message = f"AI 服务暂时不可用（HTTP {status}），请稍后再试。"
        elif isinstance(exc, (httpx.RequestError, OSError)):
            message = "连接 AI 服务失败，请检查网络和服务地址。"
        else:
            message = "AI 服务返回了无法解析的内容，请稍后重试。"
        # Deliberately exclude response bodies, URLs and keys from errors.
        return ProviderResponse(text=message, provider=self.provider, model=self.model,
                                raw_error=f"HTTP {status}" if status else type(exc).__name__)

    def _missing_key(self):
        if not self.api_key.strip():
            return ProviderResponse(text="请先在 AI 设置中填写 API 密钥。", provider=self.provider,
                                    model=self.model, raw_error="missing_api_key")
        return None

    def generate(self, messages, *, system_prompt: str = "", tools=None,
                 on_delta: Callable[[str], None] | None = None, image_bytes_list=None) -> ProviderResponse:
        missing = self._missing_key()
        if missing:
            return missing
        owned = self.client is None
        client = self.client or httpx.Client(transport=self.transport, timeout=self.timeout)
        try:
            payload = self.build_payload(messages, system_prompt=system_prompt, tools=tools,
                                         image_bytes_list=image_bytes_list)
            accumulator = _Accumulator(self.protocol, self.provider, self.model, on_delta)
            for fallback in (False, True) if self.provider == "gemini" else (False,):
                with client.stream("POST", self._url(fallback), headers=self._headers(), json=payload) as response:
                    if response.status_code in {404, 405, 501} and self.provider == "gemini" and not fallback:
                        continue
                    if response.is_error:
                        return self._error(status=response.status_code)
                    if "text/event-stream" in response.headers.get("content-type", ""):
                        for event in _sse(response.iter_lines()):
                            accumulator.consume(event)
                    else:
                        response.read()
                        data = response.json()
                        for event in data if isinstance(data, list) else [data]:
                            accumulator.consume(event)
                    return accumulator.finish()
            return self._error(status=404)
        except (httpx.HTTPError, OSError, ValueError, TypeError, KeyError) as exc:
            return self._error(exc)
        finally:
            if owned:
                client.close()

    async def agenerate(self, messages, *, system_prompt: str = "", tools=None,
                        on_delta=None, image_bytes_list=None) -> ProviderResponse:
        missing = self._missing_key()
        if missing:
            return missing
        owned = self.async_client is None
        client = self.async_client or httpx.AsyncClient(transport=self.transport, timeout=self.timeout)
        try:
            payload = self.build_payload(messages, system_prompt=system_prompt, tools=tools,
                                         image_bytes_list=image_bytes_list)
            accumulator = _Accumulator(self.protocol, self.provider, self.model, on_delta)
            for fallback in (False, True) if self.provider == "gemini" else (False,):
                async with client.stream("POST", self._url(fallback), headers=self._headers(), json=payload) as response:
                    if response.status_code in {404, 405, 501} and self.provider == "gemini" and not fallback:
                        continue
                    if response.is_error:
                        return self._error(status=response.status_code)
                    if "text/event-stream" in response.headers.get("content-type", ""):
                        async for event in _async_sse(response.aiter_lines()):
                            accumulator.consume(event)
                    else:
                        await response.aread()
                        data = response.json()
                        for event in data if isinstance(data, list) else [data]:
                            accumulator.consume(event)
                    return accumulator.finish()
            return self._error(status=404)
        except (httpx.HTTPError, OSError, ValueError, TypeError, KeyError) as exc:
            return self._error(exc)
        finally:
            if owned:
                await client.aclose()


class GeminiProvider(_HTTPProvider):
    provider = "gemini"
    protocol = "gemini"

    @property
    def model(self):
        return self.settings.gemini_model.removeprefix("models/")

    @property
    def api_key(self):
        return self.settings.gemini_api_key

    def _url(self, fallback=False):
        suffix = ":generateContent" if fallback else ":streamGenerateContent?alt=sse"
        return f"{self.settings.gemini_base_url.rstrip('/')}/models/{self.model}{suffix}"

    def _headers(self):
        return {"x-goog-api-key": self.api_key}

    def build_payload(self, messages, *, system_prompt="", tools=None, image_bytes_list=None):
        contents = []
        system = [system_prompt] if system_prompt else []
        for message in _messages(messages, image_bytes_list):
            role = message.get("role", "user")
            if role == "system":
                system.append(message["content"])
                continue
            parts = []
            # Retain all current-turn signed parts, including an empty text part
            # carrying a Gemini 3+ thoughtSignature after the function call.
            preserved = next((call.get("gemini_parts") for call in message.get("tool_calls", [])
                              if call.get("gemini_parts")), None)
            if role == "assistant" and preserved:
                contents.append({"role": "model", "parts": preserved})
                continue
            if role == "tool":
                try:
                    result = json.loads(message.get("content", "{}"))
                except ValueError:
                    result = {"result": message.get("content", "")}
                function_response = {"name": message["name"], "response": result if isinstance(result, dict) else {"result": result}}
                if message.get("gemini_call_id"):
                    function_response["id"] = message["gemini_call_id"]
                parts.append({"functionResponse": function_response})
            elif message.get("content"):
                parts.append({"text": message["content"]})
            for call in message.get("tool_calls", []):
                call = normalize_tool_call(call)
                parts.append(call.get("gemini_part") or {"functionCall": {
                    "name": call["name"], "args": _arguments(call["arguments"])}})
            for image_bytes in message.get("images", []):
                encoded, mime = _image(image_bytes)
                parts.append({"inlineData": {"mimeType": mime, "data": encoded}})
            if parts:
                wire_role = "model" if role == "assistant" else "user"
                if contents and contents[-1]["role"] == wire_role:
                    contents[-1]["parts"].extend(parts)
                else:
                    contents.append({"role": wire_role, "parts": parts})
        payload = {"contents": contents}
        if system:
            payload["systemInstruction"] = {"parts": [{"text": "\n".join(system)}]}
        if tools:
            payload["tools"] = [{"functionDeclarations": _declarations(tools)}]
        return payload


def locate_codex_binary(override: str = "") -> str | None:
    # Share lookup with the quota subsystem when it is installed. The fallback
    # keeps the AI package independently usable during staged installations.
    try:
        from wallspet.quota.codex_probe import CodexQuotaProbe
    except ImportError:
        pass
    else:
        found = CodexQuotaProbe().find_binary(override)
        if found:
            return found
    if override and Path(override).is_file():
        return str(Path(override))
    for name in ("codex.exe", "codex", "codex.cmd"):
        found = shutil.which(name)
        if found:
            return found
    home = Path.home()
    candidates = [home / ".local/bin/codex", home / ".cargo/bin/codex.exe"]
    appdata = os.environ.get("APPDATA")
    if appdata:
        npm = Path(appdata) / "npm"
        candidates.extend(npm.glob("node_modules/@openai/codex*/vendor/*/codex/codex.exe"))
    candidates.extend((home / ".vscode/extensions").glob("openai.chatgpt-*/bin/windows-*/codex.exe"))
    return next((str(item) for item in candidates if item.is_file()), None)


class OpenAIProvider(_HTTPProvider):
    provider = "gpt"

    def __init__(self, settings: AISettings, client=None, *, codex_bin: str = "", **kwargs):
        super().__init__(settings, client, **kwargs)
        self.codex_bin = codex_bin

    @property
    def model(self):
        return self.settings.openai_model

    @property
    def protocol(self):
        return self.settings.openai_protocol

    @property
    def api_key(self):
        return self.settings.openai_api_key

    def _url(self, fallback=False):
        if self.protocol not in {"chat", "responses"}:
            raise ValueError("未知的 OpenAI 协议")
        return self.settings.openai_base_url.rstrip("/") + ("/responses" if self.protocol == "responses" else "/chat/completions")

    def _headers(self):
        return {"Authorization": f"Bearer {self.api_key}"}

    def build_payload(self, messages, *, system_prompt="", tools=None, image_bytes_list=None):
        source = _messages(messages, image_bytes_list)
        declarations = _declarations(tools)
        if self.protocol == "chat":
            wire = [{"role": "system", "content": system_prompt}] if system_prompt else []
            for message in source:
                role = message.get("role", "user")
                item = {"role": role, "content": message.get("content", "")}
                if role == "tool":
                    item["tool_call_id"] = message["tool_call_id"]
                if message.get("tool_calls"):
                    item["tool_calls"] = []
                    for value in message["tool_calls"]:
                        call = normalize_tool_call(value)
                        item["tool_calls"].append({"id": call["id"], "type": "function", "function": {
                            "name": call["name"], "arguments": json.dumps(call["arguments"], ensure_ascii=False)
                            if isinstance(call["arguments"], dict) else call["arguments"]}})
                if message.get("images"):
                    item["content"] = [{"type": "text", "text": message.get("content", "")}]
                    for image_bytes in message["images"]:
                        encoded, mime = _image(image_bytes)
                        item["content"].append({"type": "image_url", "image_url": {"url": f"data:{mime};base64,{encoded}"}})
                wire.append(item)
            payload = {"model": self.model, "messages": wire, "stream": True,
                       "stream_options": {"include_usage": True}}
            if declarations:
                payload["tools"] = [{"type": "function", "function": item} for item in declarations]
            return payload
        wire = []
        instructions = [system_prompt] if system_prompt else []
        for message in source:
            role = message.get("role", "user")
            preserved = next((call.get("response_items") for call in message.get("tool_calls", [])
                              if call.get("response_items")), None)
            if role == "assistant" and preserved:
                wire.extend(preserved)
                continue
            if role == "system":
                instructions.append(message["content"])
                continue
            if role == "tool":
                wire.append({"type": "function_call_output", "call_id": message["tool_call_id"],
                             "output": message.get("content", "")})
                continue
            if message.get("content") or message.get("images"):
                text_type = "output_text" if role == "assistant" else "input_text"
                content = [{"type": text_type, "text": message.get("content", "")}]
                for image_bytes in message.get("images", []):
                    encoded, mime = _image(image_bytes)
                    content.append({"type": "input_image", "image_url": f"data:{mime};base64,{encoded}"})
                wire.append({"role": role, "content": content})
            for value in message.get("tool_calls", []):
                call = normalize_tool_call(value)
                wire.append({"type": "function_call", "call_id": call["id"], "name": call["name"],
                             "arguments": json.dumps(call["arguments"], ensure_ascii=False)
                             if isinstance(call["arguments"], dict) else call["arguments"]})
        payload = {"model": self.model, "input": wire, "instructions": "\n".join(instructions), "stream": True,
                   "store": False, "include": ["reasoning.encrypted_content"]}
        if declarations:
            payload["tools"] = [{"type": "function", **item, "strict": False} for item in declarations]
        return payload

    def _cli(self, messages, *, system_prompt="", tools=None, on_delta=None, image_bytes_list=None):
        binary = locate_codex_binary(self.codex_bin)
        if not binary:
            return ProviderResponse(text="找不到本地 Codex CLI，请先安装并登录 Codex。", model=self.model,
                                    provider="gpt", raw_error="codex_not_found")
        try:
            with tempfile.TemporaryDirectory(prefix="wallspet-codex-") as folder:
                output = Path(folder) / "reply.txt"
                command = [binary, "exec", "--ephemeral", "-s", "read-only", "--skip-git-repo-check",
                           "--color", "never", "--output-last-message", str(output)]
                conversation = []
                for index, message in enumerate(_messages(messages, image_bytes_list)):
                    conversation.append(f"{message.get('role', 'user')}: {message.get('content', '')}")
                    for offset, image in enumerate(message.get("images", [])):
                        suffix = ".png" if image.startswith(b"\x89PNG") else ".jpg"
                        image_path = Path(folder) / f"image-{index}-{offset}{suffix}"
                        image_path.write_bytes(image)
                        command.extend(["-i", str(image_path)])
                command.append("-")
                instruction = "仅作文字对话：不执行命令，不调用工具，不读取本地文件，不进行鼠标或键盘自动化。\n"
                subprocess.run(command, input=instruction + system_prompt + "\n\n" + "\n".join(conversation),
                               text=True, encoding="utf-8", capture_output=True, cwd=folder,
                               timeout=180, check=True, creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
                reply = output.read_text(encoding="utf-8").strip()
                if on_delta:
                    on_delta(reply)
                # CLI does not expose reliable per-request token counts here.
                return ProviderResponse(text=reply, model="codex-cli", provider="gpt")
        except (OSError, subprocess.SubprocessError, ValueError) as exc:
            return ProviderResponse(text="本地 Codex 调用失败，请检查安装、登录状态或稍后重试。",
                                    model="codex-cli", provider="gpt", raw_error=type(exc).__name__)

    def generate(self, messages, **kwargs):
        return self._cli(messages, **kwargs) if self.protocol == "codex-cli" else super().generate(messages, **kwargs)

    async def agenerate(self, messages, **kwargs):
        if self.protocol == "codex-cli":
            return await asyncio.to_thread(self._cli, messages, **kwargs)
        return await super().agenerate(messages, **kwargs)
