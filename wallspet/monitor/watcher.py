"""Read-only session aggregation for the desktop pet."""

import json
import os
from pathlib import Path
import time

from wallspet.config import resolve_state_dir
from wallspet.contracts import AgentProvider, AgentSource, AgentSessionCard, MonitorSnapshot, PetState

TERMINAL = {PetState.HAPPY.value, PetState.PROUD.value, PetState.OOPS.value}
BUBBLES = {
    "thinking": "认真想想喵～", "reading": "翻翻代码喵～", "writing": "写写代码喵～",
    "running": "跑命令冲呀！", "searching": "找找线索喵～", "delegating": "叫伙伴来帮忙喵～",
    "drawing": "画点星星喵～", "compact": "压缩上下文喵～", "asking": "等你点点头喵～",
    "happy": "完成啦喵～", "proud": "✦ 大功告成喵 ✦", "oops": "遇到问题了喵～",
    "busy_left": "两边都在忙喵～", "busy_right": "两边都在忙喵～",
    "swamped_left": "好多伙伴在忙喵！", "swamped_right": "好多伙伴在忙喵！",
}


def detect_foreground_ai():
    if os.name != "nt":
        return None
    try:
        import ctypes
        from ctypes import wintypes
        user32 = ctypes.windll.user32
        user32.GetForegroundWindow.restype = wintypes.HWND
        user32.GetWindowTextW.argtypes = [wintypes.HWND, wintypes.LPWSTR, ctypes.c_int]
        title = ctypes.create_unicode_buffer(1024)
        user32.GetWindowTextW(user32.GetForegroundWindow(), title, len(title))
        text = title.value.lower()
        return next((name for name in ("antigravity", "codex", "gemini") if name in text), None)
    except Exception:
        return None


class AgentMonitorWatcher:
    MAX_CARDS = 6

    def __init__(self, state_dir=None, big_job_tools=8, session_ttl_sec=600, done_ttl_sec=15):
        self.state_dir = Path(state_dir) if state_dir is not None else resolve_state_dir()
        self.big_job_tools = big_job_tools
        self.session_ttl_sec = session_ttl_sec
        self.done_ttl_sec = done_ttl_sec
        self._events = {}

    def ingest_event(self, event):
        try:
            source = AgentSource(event["source"]).value
            session = str(event.get("session_hash", event.get("session_id", "default")))
            state = PetState(event.get("state", "thinking")).value
            count = max(0, int(event.get("tool_count", 0)))
            if state == "happy" and count >= self.big_job_tools:
                state = PetState.PROUD.value
            card = AgentSessionCard(session_id=session,
                provider=AgentProvider.GPT.value if source == "codex" else AgentProvider.GEMINI.value,
                source=source, state=state, tool_name=str(event.get("tool_name", "")),
                status="error" if state == "oops" else "done" if state in TERMINAL else
                       "asking" if state == "asking" else "active",
                tool_count=count, updated_at=float(event.get("t", event.get("updated_at", time.time()))))
            key = (source, session)
            if key not in self._events or self._events[key].updated_at <= card.updated_at:
                self._events[key] = card
        except (KeyError, TypeError, ValueError):
            pass

    def snapshot(self, now_sec=None, facing_right=True):
        now = time.time() if now_sec is None else now_sec
        try:
            paths = self.state_dir.glob("*.json")
            for path in paths:
                try:
                    self.ingest_event(json.loads(path.read_text(encoding="utf-8")))
                except (OSError, ValueError, TypeError):
                    pass
        except OSError:
            pass
        cards = sorted((c for c in self._events.values()
                        if 0 <= now - c.updated_at < (self.done_ttl_sec if c.state in TERMINAL else self.session_ttl_sec)),
                       key=lambda c: c.updated_at, reverse=True)
        active = [c for c in cards if c.state not in TERMINAL]
        chosen = active[0] if active else (cards[0] if cards else None)
        state = chosen.state if chosen else PetState.IDLE.value
        side = "right" if facing_right else "left"
        if len(active) >= 3:
            state = PetState("swamped_" + side).value
        elif len(active) >= 2:
            state = PetState("busy_" + side).value
        bubble = BUBBLES.get(state, "")
        if any(c.source == AgentSource.CODEX.value for c in active) or (chosen and chosen.source == "codex"):
            bubble = "[Codex] " + bubble
        # Prune old in-process sessions; files remain read-only and expire by timestamp.
        self._events = {(c.source, c.session_id): c for c in cards}
        return MonitorSnapshot(active_provider=chosen.provider if chosen else "gemini",
            active_state=state, bubble_text=bubble, sessions=(active + [c for c in cards if c.state in TERMINAL])[:self.MAX_CARDS],
            big_job=any(c.tool_count >= self.big_job_tools for c in cards), updated_at=now)

    poll = snapshot
    detect_foreground_ai = staticmethod(detect_foreground_ai)
