"""Canonical schemas and a deliberately small, local companion tool executor."""

from __future__ import annotations

import copy
import json
import math
from pathlib import Path
from typing import Callable

from wallspet.config import AISettings
from wallspet.contracts import PetState, PetToolAction
from .memory import GitMemoryStore
from .providers import _arguments, normalize_tool_call
from .reminders import ReminderStore
from .screen import capture_screen_jpeg


def _schema(name, description, properties, required=()):
    return {"name": name, "description": description, "parameters": {
        "type": "object", "properties": properties, "required": list(required),
        "additionalProperties": False}}


TOOL_DECLARATIONS = [
    _schema("pet_act", "摆出桌宠姿势，表达当前心情。", {
        "state": {"type": "string", "enum": [state.value for state in PetState]},
        "duration_sec": {"type": "number", "minimum": 0.1, "maximum": 120}}, ["state"]),
    _schema("pet_move", "让桌宠走到屏幕左侧、中间或右侧。", {
        "target": {"type": "string", "enum": ["left", "center", "right"]}}, ["target"]),
    _schema("memory_update", "保存用户明确的偏好或有用事实；partner 覆盖档案，topic 覆盖主题，daily 追加日记。", {
        "scope": {"type": "string", "enum": ["partner", "topic", "daily"]},
        "content": {"type": "string"}, "topic_name": {"type": "string"}}, ["scope", "content"]),
    _schema("memory_read", "读取记忆 Markdown 文件。", {
        "rel_path": {"type": "string"}}, ["rel_path"]),
    _schema("memory_search", "在伙伴档案、主题和日记中搜索文字。", {
        "query": {"type": "string"}}, ["query"]),
    _schema("reminder_set", "设置本地提醒，in_minutes 与 at_time 二选一。", {
        "message": {"type": "string"}, "in_minutes": {"type": "number", "minimum": 0.1},
        "at_time": {"type": "string", "description": "HH:MM 或 YYYY-MM-DD HH:MM"},
        "daily": {"type": "boolean"}}, ["message"]),
    _schema("reminder_list", "列出尚未触发的提醒。", {}),
    _schema("reminder_cancel", "取消指定提醒。", {
        "reminder_id": {"type": "string"}}, ["reminder_id"]),
    _schema("capture_screen", "只读截取桌宠当前所在的完整显示器，在下一轮查看；不控制鼠标或键盘。", {
        "reason": {"type": "string"}}, ["reason"]),
]


def get_tool_declarations(provider: str = "canonical", *, screen_vision_enabled: bool = True,
                          protocol: str = "responses") -> list[dict]:
    declarations = copy.deepcopy([tool for tool in TOOL_DECLARATIONS
                                 if screen_vision_enabled or tool["name"] != "capture_screen"])
    if provider == "gemini":
        return [{"functionDeclarations": declarations}]
    if provider in {"gpt", "openai"}:
        if protocol == "chat":
            return [{"type": "function", "function": tool} for tool in declarations]
        return [{"type": "function", **tool, "strict": False} for tool in declarations]
    return declarations


class ToolExecutor:
    def __init__(self, memory_store: GitMemoryStore, reminder_store: ReminderStore,
                 ai_settings: AISettings, on_pet_action: Callable[[PetToolAction], None] | None = None,
                 *, screenshot_dir: Path | None = None, screenshot_capture=None):
        self.memory_store = memory_store
        self.reminder_store = reminder_store
        self.ai_settings = ai_settings
        self.on_pet_action = on_pet_action
        self.screenshot_dir = screenshot_dir
        self.screenshot_capture = screenshot_capture
        self._images: list[tuple[bytes, Path | None]] = []

    def drain_images(self) -> list[tuple[bytes, Path | None]]:
        images, self._images = self._images, []
        return images

    def _emit(self, action: PetToolAction) -> None:
        if self.on_pet_action:
            self.on_pet_action(action)

    def execute(self, call: dict | str, arguments: dict | str | None = None) -> str:
        self._images = []
        try:
            normalized = normalize_tool_call(call) if isinstance(call, dict) else {
                "name": call, "arguments": arguments or {}}
            name, args = normalized["name"], _arguments(normalized["arguments"])
            declaration = next((tool for tool in TOOL_DECLARATIONS if tool["name"] == name), None)
            if declaration is None:
                raise ValueError("未知的桌宠工具")
            schema = declaration["parameters"]
            if any(key not in args for key in schema["required"]):
                raise ValueError("缺少必需的工具参数")
            if set(args) - schema["properties"].keys():
                raise ValueError("包含未知的工具参数")
            for key, value in args.items():
                kind = schema["properties"][key]["type"]
                valid = ((kind == "string" and isinstance(value, str)) or
                         (kind == "boolean" and isinstance(value, bool)) or
                         (kind == "number" and isinstance(value, (int, float))
                          and not isinstance(value, bool) and math.isfinite(value)))
                if not valid:
                    raise ValueError(f"参数 {key} 的类型无效")
                if "enum" in schema["properties"][key] and value not in schema["properties"][key]["enum"]:
                    raise ValueError(f"参数 {key} 的取值无效")
            if name == "pet_act":
                duration = float(args.get("duration_sec", 3.5))
                if not 0.1 <= duration <= 120:
                    raise ValueError("动作持续时间范围为 0.1–120 秒")
                self._emit(PetToolAction(kind="act", state=PetState(args["state"]).value, duration_sec=duration))
                result = {"state": args["state"], "duration_sec": duration}
            elif name == "pet_move":
                self._emit(PetToolAction(kind="move", target=args["target"]))
                result = {"target": args["target"]}
            elif name == "memory_update":
                scope, content = args["scope"], args["content"]
                if scope == "partner":
                    path = self.memory_store.write_partner(content)
                elif scope == "topic":
                    path = self.memory_store.write_topic(args.get("topic_name", ""), content)
                else:
                    path = self.memory_store.append_daily(content)
                result = {"path": path.relative_to(self.memory_store.root).as_posix()}
            elif name == "memory_read":
                result = {"content": self.memory_store.read_file(args["rel_path"])}
            elif name == "memory_search":
                result = {"matches": self.memory_store.search(args["query"])}
            elif name == "reminder_set":
                result = self.reminder_store.add_reminder(**args).to_dict()
            elif name == "reminder_list":
                result = {"reminders": [item.to_dict() for item in self.reminder_store.list_reminders()]}
            elif name == "reminder_cancel":
                result = {"cancelled": self.reminder_store.cancel_reminder(args["reminder_id"])}
            else:
                if not self.ai_settings.screen_vision_enabled:
                    raise ValueError("屏幕视觉已关闭，无法截图")
                capture = self.screenshot_capture or capture_screen_jpeg
                content, path = capture(save_dir=self.screenshot_dir)
                self._images.append((content, path))
                result = {"message": "已只读截取屏幕，截图将附在下一轮供你查看。", "reason": args["reason"],
                          "image_path": str(path) if path else None}
            return json.dumps({"ok": True, **result}, ensure_ascii=False)
        except (ValueError, TypeError, KeyError, OSError, RuntimeError) as exc:
            return json.dumps({"ok": False, "error": str(exc)}, ensure_ascii=False)
