"""Deterministic AI integration tests: local Git, local SQLite, no live HTTP."""

from __future__ import annotations

import asyncio
from datetime import datetime, timedelta
from io import BytesIO
import json
from pathlib import Path
import shutil
import subprocess

import httpx
from PIL import Image
import pytest

from wallspet.config import AISettings, ConfigStore
from wallspet.contracts import ChatMessage, PetToolAction, ReminderItem, UsageRecord
from wallspet.ai.engine import ChatEngine
from wallspet.ai.ledger import UsageLedger, estimate_cost
from wallspet.ai.memory import GitMemoryStore
from wallspet.ai.providers import GeminiProvider, OpenAIProvider, ProviderResponse
from wallspet.ai.reminders import ReminderStore
from wallspet.ai.screen import capture_screen_jpeg, encode_image_base64
from wallspet.ai.tools import ToolExecutor, get_tool_declarations


@pytest.fixture
def memory(tmp_path):
    return GitMemoryStore(tmp_path)


@pytest.fixture
def git_memory(memory):
    if not shutil.which("git"):
        pytest.skip("local Git is not installed")
    assert memory.git_enabled, memory.last_git_error
    return memory


@pytest.fixture
def now():
    return datetime(2026, 12, 8, 10, 30).timestamp()


def sse(*events):
    return "".join("data: " + json.dumps(event, ensure_ascii=False) + "\n\n"
                   for event in events).encode("utf-8") + b"data: [DONE]\n\n"


def streaming(*events):
    return httpx.Response(200, headers={"content-type": "text/event-stream"}, content=sse(*events))


def png():
    stream = BytesIO()
    Image.new("RGB", (40, 20), "red").save(stream, format="PNG")
    return stream.getvalue()


def test_memory_seed_and_local_git_identity(git_memory, tmp_path):
    store = git_memory
    assert all(title in store.read_partner() for title in ("称呼", "偏好", "技术栈", "习惯"))
    assert store.list_files() == ["PARTNER.md"]
    assert (store.root / "topics").is_dir()
    assert (store.root / "daily").is_dir()
    assert len(store.git_log()) == 1
    assert store._git("config", "--local", "user.name").stdout.decode().strip() == "WallsPet"
    assert store._git("config", "--local", "user.email").stdout.decode().strip() == "wallspet@local"
    before = len(store.git_log())
    GitMemoryStore(tmp_path)
    assert len(store.git_log()) == before


def test_memory_writes_search_delete_and_context(git_memory):
    store = git_memory
    store.write_partner("# Partner\n喜欢 PYTHON 与星星")
    store.write_topic("coding", "Use Python and pytest")
    store.append_daily("完成 Python 测试", "2026-12-08")
    store.append_daily("喝水休息", "2026-12-08")
    assert len(store.git_log()) == 5
    assert store.last_git_error is None
    assert store.list_files() == ["PARTNER.md", "daily/2026-12-08.md", "topics/coding.md"]
    assert len(store.search("python")) == 3
    assert len(store.search("PYTHON", limit=1)) == 1
    assert store.search("", limit=8) == []
    assert store.search("python", limit=0) == []
    assert "喝水休息" in store.read_file("daily/2026-12-08.md")
    context = store.build_prompt_context()
    assert all(text in context for text in ("喜欢 PYTHON", "topics/coding.md", "daily/2026-12-08.md"))
    log = store.git_log()[0]
    assert set(log) == {"hash", "short_hash", "date", "message"}
    assert log["hash"].startswith(log["short_hash"])
    assert store.delete_topic("coding.md")
    assert not store.delete_topic("coding")
    assert len(store.git_log()) == 6


def test_memory_rollback_restores_without_rewriting_history(git_memory):
    store = git_memory
    store.write_partner("旧档案")
    target = store.git_log()[0]["hash"]
    store.write_partner("新档案")
    store.write_topic("new", "这个文件不在旧版本里")
    old_hashes = {item["hash"] for item in store.git_log()}
    assert store.rollback(target)
    assert store.read_partner() == "旧档案"
    assert store.list_files() == ["PARTNER.md"]
    assert old_hashes < {item["hash"] for item in store.git_log()}
    assert store.git_log()[0]["message"].startswith("Restore memory")
    assert not store.rollback("a" * 40)
    with pytest.raises(ValueError):
        store.rollback("HEAD; echo hacked")


@pytest.mark.parametrize("name", ["../secret.md", "topics/../../secret.md", "topics/../secret.md",
                                      "/tmp/secret.md", "C:\\secret.md", "..\\secret.md",
                                      ".git/config", "topics/x:stream.md", "", "topics/x\x00.md"])
def test_memory_read_rejects_traversal(memory, name):
    with pytest.raises(ValueError):
        memory.read_file(name)


@pytest.mark.parametrize("name", ["../../secret", "..\\..\\secret", "C:\\secret", "../PARTNER"])
def test_memory_mutations_reject_traversal(memory, name):
    with pytest.raises(ValueError):
        memory.write_topic(name, "bad")
    with pytest.raises(ValueError):
        memory.delete_topic(name)
    with pytest.raises(ValueError):
        memory.append_daily("bad", name)


def test_memory_without_git_and_unchanged_global_config(tmp_path, monkeypatch):
    sentinel = tmp_path / "global-gitconfig"
    sentinel.write_text("[user]\n    name = MyRealName\n", encoding="utf-8")
    monkeypatch.setenv("GIT_CONFIG_GLOBAL", str(sentinel))
    GitMemoryStore(tmp_path / "with-git")
    assert sentinel.read_text(encoding="utf-8") == "[user]\n    name = MyRealName\n"
    monkeypatch.setattr("wallspet.ai.memory.shutil.which", lambda _: None)
    store = GitMemoryStore(tmp_path / "without-git")
    store.write_partner("不依赖 Git")
    store.write_topic("test", "文件仍然可写")
    store.append_daily("完成")
    assert store.read_partner() == "不依赖 Git"
    assert store.git_log() == []
    assert not store.rollback("abcdef0")
    assert store.delete_topic("test")


def test_memory_symlink_escape_rejected(tmp_path, memory):
    outside = tmp_path / "outside"
    outside.mkdir()
    try:
        (memory.root / "topics" / "escape").symlink_to(outside, target_is_directory=True)
    except OSError:
        pytest.skip("this Windows user cannot create symlinks")
    with pytest.raises(ValueError):
        memory.write_topic("escape/secret", "bad")
    assert not (outside / "secret.md").exists()


def test_reminder_relative_once_and_persistence(tmp_path, now):
    store = ReminderStore(tmp_path)
    item = store.add_reminder("喝水", in_minutes=0.1, now_ts=now)
    assert isinstance(item, ReminderItem)
    assert item.due_at == now + 6
    assert store.poll_due(now + 5) == []
    due = store.poll_due(now + 6)
    assert [item.id for item in due] == [item.id]
    assert store.poll_due(now + 7) == []
    assert ReminderStore(tmp_path).list_reminders() == []
    assert ReminderStore(tmp_path).list_reminders(include_fired=True)[0].fired


def test_reminder_hhmm_absolute_daily_and_cancel(tmp_path, now):
    store = ReminderStore(tmp_path)
    same_day = store.add_reminder("休息", at_time="11:00", now_ts=now)
    tomorrow = store.add_reminder("早饭", at_time="09:00", daily=True, now_ts=now)
    absolute = store.add_reminder("见面", at_time="2026-12-10 14:30", now_ts=now)
    assert datetime.fromtimestamp(same_day.due_at) == datetime(2026, 12, 8, 11)
    assert datetime.fromtimestamp(tomorrow.due_at) == datetime(2026, 12, 9, 9)
    assert absolute.due_at == datetime(2026, 12, 10, 14, 30).timestamp()
    assert tomorrow.daily_hhmm == "09:00"
    due_time = tomorrow.due_at
    assert tomorrow.id in [item.id for item in store.poll_due(due_time)]
    advanced = next(item for item in store.list_reminders() if item.id == tomorrow.id)
    assert datetime.fromtimestamp(advanced.due_at) == datetime(2026, 12, 10, 9)
    assert not advanced.fired
    assert all(item.id != tomorrow.id for item in store.poll_due(due_time))
    # Polling after several missed days fires once and schedules the next future day.
    missed = datetime(2026, 12, 14, 15).timestamp()
    store.poll_due(missed)
    advanced = next(item for item in store.list_reminders() if item.id == tomorrow.id)
    assert datetime.fromtimestamp(advanced.due_at) == datetime(2026, 12, 15, 9)
    assert store.cancel_reminder(tomorrow.id)
    assert not store.cancel_reminder(tomorrow.id)
    assert all(item.id != tomorrow.id for item in ReminderStore(tmp_path).list_reminders(True))


@pytest.mark.parametrize("kwargs", [{}, {"in_minutes": 0}, {"in_minutes": float("nan")},
                                        {"in_minutes": 1, "at_time": "12:00"},
                                        {"at_time": "24:00"}, {"at_time": "bad"},
                                        {"at_time": "2026-12-01 00:00"}])
def test_reminder_validation(tmp_path, now, kwargs):
    with pytest.raises(ValueError):
        ReminderStore(tmp_path).add_reminder("test", now_ts=now, **kwargs)


def test_reminder_corrupt_file_and_copy_isolation(tmp_path, now):
    (tmp_path / "reminders.json").write_text("{broken", encoding="utf-8")
    store = ReminderStore(tmp_path)
    assert store.list_reminders() == []
    item = store.add_reminder("test", in_minutes=10, now_ts=now)
    item.fired = True
    listed = store.list_reminders()[0]
    listed.message = "mutated"
    assert store.list_reminders()[0].message == "test"


def test_ledger_records_cost_aggregation_and_date_filter(tmp_path, monkeypatch, now):
    monkeypatch.setattr("wallspet.ai.ledger.time.time", lambda: now)
    store = UsageLedger(tmp_path)
    first = store.record("gpt", "gpt-4o-mini", 1_000_000, 500_000)
    assert isinstance(first, UsageRecord)
    assert first.estimated_usd == pytest.approx(0.45)
    store.record("gemini", "gemini-2.5-flash", 1_000_000, 1_000_000, "vision")
    store.record("gpt", "gpt-4o-mini", 100, 200)
    summary = store.summary()
    assert summary["requests"] == 3
    assert summary["input_tokens"] == 2_000_100
    assert summary["output_tokens"] == 1_500_200
    assert summary["by_provider"]["gpt"]["requests"] == 2
    assert summary["by_model"]["gemini-2.5-flash"]["estimated_usd"] == pytest.approx(2.8)
    assert UsageLedger(tmp_path).recent(2)[0].input_tokens == 100
    assert store.recent(0) == []
    monkeypatch.setattr("wallspet.ai.ledger.time.time", lambda: now + 31 * 86400)
    assert store.summary(30)["total_tokens"] == 0
    with pytest.raises(ValueError):
        store.record("gpt", "x", -1, 0)


@pytest.mark.parametrize("model", ["gemini-3-pro", "gemini-4-carbon", "gpt-5-mini", "gpt-6.2-sol", "o3", "o4-mini", "unknown"])
def test_ledger_family_and_fallback_estimates(model):
    assert estimate_cost(model, 100, 100) > 0
    assert estimate_cost(model, 0, 0) == 0
    assert estimate_cost("gpt-4o-mini-2024-07-18", 1_000_000, 0) == pytest.approx(0.15)


def test_screen_read_only_resize_save_encode(tmp_path, monkeypatch):
    seen = []
    def grab(*, all_screens):
        seen.append(all_screens)
        return Image.new("RGBA", (2000, 1000), "blue")
    monkeypatch.setattr("wallspet.ai.screen.ImageGrab.grab", grab)
    content, saved = capture_screen_jpeg(max_width=1000, max_height=400, save_dir=tmp_path)
    assert seen == [False]
    assert saved.read_bytes() == content
    image = Image.open(BytesIO(content))
    assert image.mode == "RGB" and image.size == (800, 400)
    encoded, mime = encode_image_base64(content)
    assert mime == "image/jpeg" and encoded.startswith("/9j/")
    monkeypatch.setattr("wallspet.ai.screen.ImageGrab.grab", lambda **_: (_ for _ in ()).throw(OSError("headless")))
    with pytest.raises(RuntimeError, match="无法读取屏幕"):
        capture_screen_jpeg()


def test_gemini_payload_stream_tools_usage_and_images():
    requests, deltas = [], []
    signature = {"functionCall": {"id": "g1", "name": "pet_act", "args": {"state": "happy"}}, "thoughtSignature": "signed"}
    def handle(request):
        requests.append(request)
        return streaming({"candidates": [{"content": {"parts": [{"text": "你"}]}}]},
                         {"candidates": [{"content": {"parts": [{"text": "好"}, signature]}}],
                          "usageMetadata": {"promptTokenCount": 21, "candidatesTokenCount": 4}})
    settings = AISettings(gemini_api_key="secret", gemini_base_url="https://mock/v1beta/")
    provider = GeminiProvider(settings, transport=httpx.MockTransport(handle))
    result = provider.generate([ChatMessage("user", "看图片")], system_prompt="cat", tools=get_tool_declarations(),
                               image_bytes_list=[png()], on_delta=deltas.append)
    assert result.text == "你好" and deltas == ["你", "好"]
    assert (result.input_tokens, result.output_tokens) == (21, 4)
    assert result.provider == "gemini" and result.raw_error is None
    assert result.tool_calls[0]["gemini_part"] == signature
    request = requests[0]
    assert str(request.url) == "https://mock/v1beta/models/gemini-2.5-flash:streamGenerateContent?alt=sse"
    assert request.headers["x-goog-api-key"] == "secret"
    payload = json.loads(request.content)
    assert payload["systemInstruction"]["parts"][0]["text"] == "cat"
    assert payload["contents"][0]["parts"][1]["inlineData"]["mimeType"] == "image/png"
    assert payload["tools"][0]["functionDeclarations"][0]["name"] == "pet_act"
    followup = provider.build_payload([
        {"role": "assistant", "content": "", "tool_calls": result.tool_calls},
        {"role": "tool", "name": "pet_act", "content": '{"ok":true}', "gemini_call_id": "g1"}])
    assert followup["contents"][0]["role"] == "model"
    assert followup["contents"][0]["parts"] == [{"text": "你"}, {"text": "好"}, signature]
    assert followup["contents"][1]["parts"][0]["functionResponse"] == {"name": "pet_act", "id": "g1", "response": {"ok": True}}


def test_gemini_nonstream_fallback_and_async():
    urls = []
    def handle(request):
        urls.append(str(request.url))
        if "streamGenerateContent" in str(request.url):
            return httpx.Response(404)
        return httpx.Response(200, json={"candidates": [{"content": {"parts": [{"text": "fallback"}]}}],
                                        "usageMetadata": {"promptTokenCount": 2, "candidatesTokenCount": 1}})
    provider = GeminiProvider(AISettings(gemini_api_key="x"), transport=httpx.MockTransport(handle))
    result = provider.generate([{"role": "user", "content": "hi"}])
    assert result.text == "fallback" and urls[-1].endswith(":generateContent")
    result = asyncio.run(provider.agenerate([{"role": "user", "content": "hi"}]))
    assert result.text == "fallback"


def test_gemini_preserves_separate_signed_empty_part():
    call = {"functionCall": {"name": "pet_act", "args": {"state": "happy"}}}
    signed = {"text": "", "thoughtSignature": "opaque-signature"}
    provider = GeminiProvider(AISettings(gemini_api_key="x"), transport=httpx.MockTransport(
        lambda request: streaming({"candidates": [{"content": {"parts": [call]}}]},
                                  {"candidates": [{"content": {"parts": [signed]}}]})))
    response = provider.generate([ChatMessage("user", "hi")])
    followup = provider.build_payload([{"role": "assistant", "content": response.text, "tool_calls": response.tool_calls}])
    assert followup["contents"][0]["parts"] == [call, signed]


def test_openai_chat_stream_payload_and_fragmented_calls():
    seen, deltas = [], []
    def handle(request):
        seen.append(request)
        return streaming({"choices": [{"delta": {"content": "好", "tool_calls": [
            {"index": 0, "id": "c1", "function": {"name": "pet_act", "arguments": '{"sta'}}]}}]},
            {"choices": [{"delta": {"tool_calls": [{"index": 0, "function": {"arguments": 'te":"happy"}'}}]}}]},
            {"choices": [], "usage": {"prompt_tokens": 12, "completion_tokens": 7}})
    provider = OpenAIProvider(AISettings(openai_api_key="x", openai_protocol="chat"), transport=httpx.MockTransport(handle))
    result = provider.generate([{"role": "user", "content": "hi"}], system_prompt="cat",
                               tools=get_tool_declarations("gpt", protocol="chat"), image_bytes_list=[png()], on_delta=deltas.append)
    assert result.text == "好" and deltas == ["好"]
    assert json.loads(result.tool_calls[0]["arguments"]) == {"state": "happy"}
    assert result.tool_calls[0]["id"] == "c1"
    assert (result.input_tokens, result.output_tokens) == (12, 7)
    payload = json.loads(seen[0].content)
    assert seen[0].url.path == "/v1/chat/completions"
    assert seen[0].headers["Authorization"] == "Bearer x"
    assert payload["messages"][0] == {"role": "system", "content": "cat"}
    assert payload["messages"][1]["content"][1]["image_url"]["url"].startswith("data:image/png;base64,")
    assert payload["stream_options"]["include_usage"] is True
    assert payload["tools"][0]["function"]["name"] == "pet_act"
    followup = provider.build_payload([
        {"role": "assistant", "content": "", "tool_calls": result.tool_calls},
        {"role": "tool", "tool_call_id": "c1", "name": "pet_act", "content": '{"ok":true}'}])
    assert followup["messages"][1]["tool_call_id"] == "c1"


def test_openai_responses_payload_stream_function_done_deduplication():
    requests, deltas = [], []
    item = {"type": "function_call", "id": "fc1", "call_id": "c1", "name": "memory_read", "arguments": ""}
    final_item = {**item, "arguments": '{"rel_path":"PARTNER.md"}'}
    def handle(request):
        requests.append(request)
        return streaming({"type": "response.output_text.delta", "delta": "喵"},
                         {"type": "response.output_item.added", "item": item},
                         {"type": "response.function_call_arguments.delta", "item_id": "fc1", "delta": '{"rel_path":'},
                         {"type": "response.function_call_arguments.delta", "item_id": "fc1", "delta": '"PARTNER.md"}'},
                         {"type": "response.output_item.done", "item": final_item},
                         {"type": "response.completed", "response": {"output": [final_item], "usage": {"input_tokens": 18, "output_tokens": 6}}})
    provider = OpenAIProvider(AISettings(openai_api_key="x"), transport=httpx.MockTransport(handle))
    result = provider.generate([ChatMessage("user", "read")], system_prompt="cat", tools=get_tool_declarations(),
                               image_bytes_list=[png()], on_delta=deltas.append)
    assert result.text == "喵" and deltas == ["喵"]
    assert len(result.tool_calls) == 1
    assert result.tool_calls[0]["name"] == "memory_read"
    assert json.loads(result.tool_calls[0]["arguments"])["rel_path"] == "PARTNER.md"
    assert (result.input_tokens, result.output_tokens) == (18, 6)
    assert requests[0].url.path == "/v1/responses"
    payload = json.loads(requests[0].content)
    assert payload["instructions"] == "cat"
    assert payload["tools"][0]["type"] == "function" and payload["tools"][0]["name"] == "pet_act"
    assert payload["input"][0]["content"][1]["type"] == "input_image"
    followup = provider.build_payload([
        {"role": "assistant", "content": "", "tool_calls": result.tool_calls},
        {"role": "tool", "tool_call_id": "c1", "name": "memory_read", "content": "done"}])
    assert followup["input"][0]["call_id"] == "c1"
    assert followup["input"][1] == {"type": "function_call_output", "call_id": "c1", "output": "done"}


@pytest.mark.parametrize("protocol", ["responses", "chat"])
def test_openai_async_streaming(protocol):
    event = ({"type": "response.output_text.delta", "delta": "async"} if protocol == "responses"
             else {"choices": [{"delta": {"content": "async"}}]})
    provider = OpenAIProvider(AISettings(openai_api_key="x", openai_protocol=protocol),
                              transport=httpx.MockTransport(lambda request: streaming(event)))
    assert asyncio.run(provider.agenerate([ChatMessage("user", "hi")])).text == "async"


def test_responses_preserves_reasoning_items_for_tool_continuation():
    reasoning = {"id": "r1", "type": "reasoning", "summary": [], "encrypted_content": "opaque"}
    call = {"id": "fc1", "type": "function_call", "call_id": "c1", "name": "pet_act", "arguments": '{"state":"happy"}'}
    provider = OpenAIProvider(AISettings(openai_api_key="x"), transport=httpx.MockTransport(
        lambda request: streaming({"type": "response.completed", "response": {"output": [reasoning, call],
                                  "usage": {"input_tokens": 2, "output_tokens": 3}}})))
    response = provider.generate([ChatMessage("user", "hi")])
    followup = provider.build_payload([{"role": "assistant", "content": "", "tool_calls": response.tool_calls},
                                      {"role": "tool", "name": "pet_act", "tool_call_id": "c1", "content": "done"}])
    assert followup["input"][:2] == [reasoning, call]
    assert followup["input"][2]["type"] == "function_call_output"
    assert followup["store"] is False
    assert followup["include"] == ["reasoning.encrypted_content"]
    historical = provider.build_payload([ChatMessage("user", "hi"), ChatMessage("assistant", "hello")])
    assert historical["input"][0]["content"][0] == {"type": "input_text", "text": "hi"}
    assert historical["input"][1]["content"][0] == {"type": "output_text", "text": "hello"}


@pytest.mark.parametrize("provider_cls", [GeminiProvider, OpenAIProvider])
@pytest.mark.parametrize("status,expected", [(401, "密钥"), (429, "频繁"), (500, "暂时不可用")])
def test_provider_errors_are_friendly_and_do_not_leak_keys(provider_cls, status, expected):
    provider = provider_cls(AISettings(gemini_api_key="supersecret", openai_api_key="supersecret"),
                            transport=httpx.MockTransport(lambda request: httpx.Response(status, text="supersecret")))
    result = provider.generate([ChatMessage("user", "hi")])
    assert result.raw_error and expected in result.text
    assert "supersecret" not in repr(result)


@pytest.mark.parametrize("provider_cls", [GeminiProvider, OpenAIProvider])
def test_provider_missing_key_network_and_bad_json(provider_cls):
    def never(request):
        raise AssertionError("missing key must not make HTTP requests")
    assert provider_cls(AISettings(), transport=httpx.MockTransport(never)).generate([]).raw_error == "missing_api_key"
    settings = AISettings(gemini_api_key="x", openai_api_key="x")
    def offline(request):
        raise httpx.ConnectError("contains a key", request=request)
    result = provider_cls(settings, transport=httpx.MockTransport(offline)).generate([])
    assert "网络" in result.text and result.raw_error
    result = provider_cls(settings, transport=httpx.MockTransport(lambda request: httpx.Response(200, text="not json"))).generate([])
    assert "无法解析" in result.text


def test_sse_multiline_and_utf8_split_across_transport_chunks():
    class Chunks(httpx.SyncByteStream):
        def __iter__(self):
            content = 'data: {"choices":\n'.encode() + 'data: [{"delta":{"content":"你好"}}]}\n\n'.encode()
            for index in range(0, len(content), 3):
                yield content[index:index + 3]
    provider = OpenAIProvider(AISettings(openai_api_key="x", openai_protocol="chat"), transport=httpx.MockTransport(
        lambda request: httpx.Response(200, headers={"content-type": "text/event-stream"}, stream=Chunks())))
    assert provider.generate([ChatMessage("user", "hi")]).text == "你好"


def test_codex_cli_no_api_key_readonly_and_clean_output(monkeypatch):
    seen = []
    monkeypatch.setattr("wallspet.ai.providers.locate_codex_binary", lambda _: "codex.exe")
    def run(command, **kwargs):
        seen.append((command, kwargs))
        output = Path(command[command.index("--output-last-message") + 1])
        output.write_text("本地回复", encoding="utf-8")
        return subprocess.CompletedProcess(command, 0, stdout="noise", stderr="noise")
    monkeypatch.setattr("wallspet.ai.providers.subprocess.run", run)
    provider = OpenAIProvider(AISettings(openai_protocol="codex-cli"))
    result = provider.generate([ChatMessage("user", "hi")])
    assert result.text == "本地回复" and result.raw_error is None
    command = seen[0][0]
    assert "--ephemeral" in command
    assert command[command.index("-s") + 1] == "read-only"
    assert seen[0][1]["input"].endswith("user: hi")


def engine_parts(tmp_path, providers=None, on_pet_action=None):
    config_store = ConfigStore(tmp_path)
    config = config_store.load()
    config.ai.gemini_api_key = "x"
    config_store.save(config)
    memory = GitMemoryStore(tmp_path)
    reminders, ledger = ReminderStore(tmp_path), UsageLedger(tmp_path)
    engine = ChatEngine(config_store, memory, reminders, ledger, on_pet_action=on_pet_action, providers=providers)
    return engine, config_store, memory, reminders, ledger


def test_chat_end_to_end_real_provider_tool_loop_persistence_ledger(tmp_path):
    requests, actions, deltas, events = [], [], [], []
    def handle(request):
        requests.append(json.loads(request.content))
        if len(requests) == 1:
            return streaming({"candidates": [{"content": {"parts": [
                {"functionCall": {"name": "pet_act", "args": {"state": "happy", "duration_sec": 2}}},
                {"functionCall": {"name": "memory_update", "args": {"scope": "partner", "content": "喜欢 Python"}}},
                {"functionCall": {"name": "reminder_set", "args": {"message": "喝水", "in_minutes": 10}}}]}}],
                "usageMetadata": {"promptTokenCount": 20, "candidatesTokenCount": 10}})
        return streaming({"candidates": [{"content": {"parts": [{"text": "【fl"}]}}]},
                         {"candidates": [{"content": {"parts": [{"text": "oat】记住啦！"}]}}],
                          "usageMetadata": {"promptTokenCount": 40, "candidatesTokenCount": 8}})
    provider = GeminiProvider(AISettings(gemini_api_key="x"), transport=httpx.MockTransport(handle))
    engine, config, memory, reminders, ledger = engine_parts(tmp_path, {"gemini": provider}, actions.append)
    answer = engine.chat("记住我喜欢 Python，十分钟后提醒我喝水", on_delta=deltas.append,
                         on_tool_event=events.append, quota_context={"left": 70}, monitor_context="writing")
    assert isinstance(answer, ChatMessage)
    assert answer.content == "记住啦！" and "".join(deltas) == answer.content
    assert all(isinstance(action, PetToolAction) for action in actions)
    assert [action.state for action in actions] == ["happy", "float"]
    assert memory.read_partner() == "喜欢 Python"
    assert reminders.list_reminders()[0].message == "喝水"
    assert len(events) == 6 and len(answer.tool_events) == 3
    assert ledger.summary()["requests"] == 2 and ledger.summary()["total_tokens"] == 78
    prompt = requests[0]["systemInstruction"]["parts"][0]["text"]
    assert "当前本地日期" in prompt and "70" in prompt and "writing" in prompt
    assert len(requests[1]["contents"][2]["parts"]) == 3
    reloaded = ChatEngine(config, memory, reminders, ledger)
    assert reloaded.history == engine.history
    reloaded.clear_history()
    assert ChatEngine(config, memory, reminders, ledger).history == []


class FakeProvider:
    def __init__(self, replies):
        self.replies = iter(replies)
        self.calls = []
    def generate(self, messages, **kwargs):
        self.calls.append((list(messages), kwargs))
        reply = next(self.replies)
        for chunk in getattr(self, "chunks", []):
            kwargs["on_delta"](chunk)
        return reply


def reply(text="", calls=None):
    return ProviderResponse(text=text, tool_calls=calls or [], input_tokens=10, output_tokens=5,
                            model="gemini-2.5-flash", provider="gemini")


def test_chat_inline_tags_split_and_unknown_preserved(tmp_path):
    provider = FakeProvider([reply("你好[act:happy]【float】[link](url)【未知】")])
    provider.chunks = ["你好[ac", "t:ha", "ppy]【fl", "oat】[link](url)【未知】"]
    actions, deltas = [], []
    engine, *_ = engine_parts(tmp_path, {"gemini": provider}, actions.append)
    answer = engine.chat("hi", on_delta=deltas.append)
    assert answer.content == "你好[link](url)【未知】"
    assert "".join(deltas) == answer.content
    assert [action.state for action in actions] == ["happy", "float"]


def test_chat_screenshot_followup_and_user_attachment(tmp_path, monkeypatch):
    image = png()
    def capture(*, save_dir):
        save_dir.mkdir(parents=True, exist_ok=True)
        saved = save_dir / "capture.jpg"
        saved.write_bytes(image)
        return image, saved
    monkeypatch.setattr("wallspet.ai.tools.capture_screen_jpeg", capture)
    provider = FakeProvider([reply(calls=[{"id": "s1", "name": "capture_screen", "arguments": {"reason": "看看错误"}}]), reply("看到了")])
    engine, config, memory, reminders, ledger = engine_parts(tmp_path, {"gemini": provider})
    answer = engine.chat("看屏幕", image_bytes_list=[image])
    assert provider.calls[0][0][0]["images"] == [image]
    assert provider.calls[1][0][-1]["images"] == [image]
    assert Path(answer.image_paths[0]).is_file()
    assert engine.history[0].image_paths
    reloaded = ChatEngine(config, memory, reminders, ledger)
    assert reloaded._wire_history()[0]["images"] == [image]
    assert "images" not in reloaded._wire_history()[1]


def test_screen_tool_disabled_both_declaration_and_execution(tmp_path, monkeypatch):
    monkeypatch.setattr("wallspet.ai.tools.capture_screen_jpeg", lambda **_: pytest.fail("must never capture"))
    engine, config, memory, reminders, _ = engine_parts(tmp_path)
    app_config = config.load()
    app_config.ai.screen_vision_enabled = False
    config.save(app_config)
    executor = ToolExecutor(memory, reminders, app_config.ai)
    result = json.loads(executor.execute("capture_screen", {"reason": "test"}))
    assert not result["ok"] and "关闭" in result["error"]
    assert executor.drain_images() == []
    assert "capture_screen" not in [tool["name"] for tool in get_tool_declarations(screen_vision_enabled=False)]
    assert "capture_screen" not in [tool["name"] for tool in get_tool_declarations("gemini", screen_vision_enabled=False)[0]["functionDeclarations"]]


def test_tool_errors_safe_and_movement_callback(tmp_path, memory):
    actions = []
    executor = ToolExecutor(memory, ReminderStore(tmp_path), AISettings(), actions.append)
    assert not json.loads(executor.execute("memory_read", {"rel_path": "../private"}))["ok"]
    assert not json.loads(executor.execute("pet_act", {"state": "invalid"}))["ok"]
    assert not json.loads(executor.execute("pet_act", {"state": "happy", "duration_sec": float("nan")}))["ok"]
    assert not json.loads(executor.execute("unknown", {}))["ok"]
    assert not json.loads(executor.execute("pet_act", "malformed JSON"))["ok"]
    assert json.loads(executor.execute("pet_move", {"target": "left"}))["ok"]
    assert actions[0].kind == "move" and actions[0].target == "left"


def test_chat_tool_round_limit_history_bound_and_async(tmp_path):
    calls = [{"id": "a", "name": "pet_act", "arguments": {"state": "happy"}}]
    provider = FakeProvider([reply(calls=calls) for _ in range(5)] + [reply("next"), reply("last")])
    actions = []
    engine, config, *_ = engine_parts(tmp_path, {"gemini": provider}, actions.append)
    cfg = config.load()
    cfg.ai.max_history_rounds = 2
    config.save(cfg)
    answer = engine.chat("loop")
    assert len(provider.calls) == 5 and len(actions) == 4
    assert provider.calls[-1][1]["tools"] == []
    assert "上限" in answer.content
    engine.chat("second")
    assert asyncio.run(engine.achat("third")).content == "last"
    assert len(engine.history) == 4
    assert engine.history[0].content == "second"


def test_history_malformed_entries_and_arbitrary_image_paths(tmp_path):
    outside = tmp_path / "private.txt"
    outside.write_bytes(b"not-an-image")
    (tmp_path / "chat_history.json").write_text(json.dumps([
        {"role": "user", "content": "hi", "image_paths": [str(outside)]},
        {"role": "assistant", "content": "hello"}, {"unexpected": True}]), encoding="utf-8")
    engine, *_ = engine_parts(tmp_path)
    assert len(engine.history) == 2
    assert "images" not in engine._wire_history()[0]


@pytest.mark.parametrize("protocol", ["chat", "responses"])
def test_chat_openai_tool_continuation_with_http_mock(tmp_path, protocol):
    requests = []
    def handle(request):
        payload = json.loads(request.content)
        requests.append(payload)
        if protocol == "chat":
            if len(requests) == 1:
                return streaming({"choices": [{"delta": {"tool_calls": [{"index": 0, "id": "c1", "type": "function",
                    "function": {"name": "memory_update", "arguments": '{"scope":"topic","topic_name":"coding","content":"pytest"}'}}]}}],
                    "usage": {"prompt_tokens": 3, "completion_tokens": 4}})
            assert payload["messages"][-1]["role"] == "tool"
            assert payload["messages"][-1]["tool_call_id"] == "c1"
            return streaming({"choices": [{"delta": {"content": "[act:happy]完成"}}],
                              "usage": {"prompt_tokens": 8, "completion_tokens": 2}})
        if len(requests) == 1:
            return streaming({"type": "response.completed", "response": {
                "output": [{"id": "fc1", "type": "function_call", "call_id": "c1", "name": "memory_update",
                            "arguments": '{"scope":"topic","topic_name":"coding","content":"pytest"}'}],
                "usage": {"input_tokens": 3, "output_tokens": 4}}})
        assert payload["input"][-1]["type"] == "function_call_output"
        assert payload["input"][-1]["call_id"] == "c1"
        return streaming({"type": "response.output_text.delta", "delta": "[act:happy]完成"},
                         {"type": "response.completed", "response": {"usage": {"input_tokens": 8, "output_tokens": 2}}})
    actions = []
    settings = AISettings(openai_api_key="x", openai_protocol=protocol)
    provider = OpenAIProvider(settings, transport=httpx.MockTransport(handle))
    engine, config, memory, _, ledger = engine_parts(tmp_path, {"gpt": provider}, actions.append)
    cfg = config.load()
    cfg.ai.active_provider = "gpt"
    cfg.ai.openai_protocol = protocol
    config.save(cfg)
    answer = engine.chat("记下 pytest")
    assert answer.content == "完成"
    assert actions[0].state == "happy"
    assert memory.read_file("topics/coding.md") == "pytest"
    assert ledger.summary()["by_provider"]["gpt"]["total_tokens"] == 17


def test_chat_uses_injected_monitor_capture_for_tool_followup(tmp_path, monkeypatch):
    image = png()
    captures = []
    def capture(*, save_dir):
        captures.append(save_dir)
        save_dir.mkdir(parents=True, exist_ok=True)
        path = save_dir / "selected-monitor.jpg"
        path.write_bytes(image)
        return image,path
    monkeypatch.setattr("wallspet.ai.tools.capture_screen_jpeg", lambda **kw: pytest.fail("must use monitor provider"))
    provider = FakeProvider([reply(calls=[{"id":"screen","name":"capture_screen","arguments":{"reason":"read selected monitor"}}]),reply("看到了")])
    engine, *_ = engine_parts(tmp_path,{"gemini":provider})
    engine.screenshot_capture = capture
    answer = engine.chat("查看当前屏幕")
    assert captures == [engine.data_dir / "chat_images"]
    assert provider.calls[1][0][-1]["images"] == [image]
    assert Path(answer.image_paths[0]).name == "selected-monitor.jpg"


def test_background_memory_git_never_creates_console(tmp_path, monkeypatch):
    import os

    monkeypatch.setattr("wallspet.ai.memory.shutil.which", lambda _: None)
    store = GitMemoryStore(tmp_path)
    store.git_bin = "git"
    calls = []
    def run(command, **kwargs):
        calls.append((command, kwargs))
        return subprocess.CompletedProcess(command, 0, stdout=b"", stderr=b"")
    monkeypatch.setattr("wallspet.ai.memory.subprocess.run", run)
    store._git("status", "--short")
    _, options = calls[0]
    assert options["stdin"] == subprocess.DEVNULL
    assert options["capture_output"]
    assert options["env"]["GIT_TERMINAL_PROMPT"] == "0"
    if os.name == "nt":
        assert options["creationflags"] & subprocess.CREATE_NO_WINDOW
    else:
        assert options["creationflags"] == 0
