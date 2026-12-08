"""Fail-open, credential-free CLI hook. Only allowlisted metadata reaches disk."""

import hashlib
import json
import os
from pathlib import Path
import sys
import time

BIG_JOB_TOOLS = 8
SOURCES = ("antigravity", "gemini-cli", "codex")
TOOL_EVENTS = ("PreToolUse", "BeforeTool", "PostToolUse", "AfterTool")
START_EVENTS = ("SessionStart", "UserPromptSubmit", "BeforeAgent", "PreInvocation")
STOP_EVENTS = ("Stop", "AfterAgent", "SessionEnd")
EVENTS = START_EVENTS + TOOL_EVENTS + STOP_EVENTS + (
    "PreCompact", "PreCompress", "PostCompact", "SubagentStart", "Notification",
    "PermissionRequest",
)


def classify_tool(name):
    name = str(name).lower()
    # Specific categories precede general substrings (e.g. run_command vs cmd).
    for state, words in (
        ("asking", ("ask", "question", "confirm", "approval")),
        ("drawing", ("image", "draw", "generate_image")),
        ("delegating", ("subagent", "delegate", "task", "swarm", "agent")),
        ("searching", ("search_web", "web_search", "web", "browser", "fetch", "url")),
        ("running", ("bash", "shell", "cmd", "exec", "run_command", "terminal", "powershell")),
        ("writing", ("write", "edit", "patch", "create", "replace", "multi_replace")),
        ("reading", ("grep", "read", "view", "find", "list", "glob", "ls", "cat", "open", "search")),
    ):
        if any(word in name for word in words):
            return state
    return "thinking"


def write_event(source, payload, explicit_event="", state_dir=None):
    """Write one event, returning metadata or None when the bounded lock is busy."""
    # These project modules have only stdlib dependencies; no Qt or SDK startup.
    if __package__ in (None, ""):
        sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
    from wallspet.config import resolve_state_dir
    from wallspet.contracts import AgentProvider, AgentSource, PetState

    source = AgentSource(source).value
    if source not in SOURCES:
        return None
    payload = payload if isinstance(payload, dict) else {}
    event = explicit_event or payload.get("hook_event_name") or payload.get("event") or ""
    # Never preserve arbitrary payload strings in the event/status fields.
    event = event if event in EVENTS else "Unknown"
    raw_session = payload.get("session_id", payload.get("sessionId", "default"))
    session_hash = hashlib.sha256(str(raw_session).encode("utf-8")).hexdigest()[:8]
    tool = payload.get("tool_name", payload.get("toolName", ""))
    tool = str(tool)[:128] if isinstance(tool, str) else ""
    # Tool names are identifiers, not free-form argument or response text.
    tool = "".join(c for c in tool if c.isalnum() or c in "_-.:/")
    directory = Path(state_dir) if state_dir is not None else resolve_state_dir()
    directory.mkdir(parents=True, exist_ok=True)
    path = directory / (source + "-" + session_hash + ".json")
    lock = path.with_suffix(".lock")
    deadline = time.monotonic() + 0.12
    while True:
        try:
            fd = os.open(str(lock), os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600)
            os.close(fd)
            break
        except FileExistsError:
            try:
                if time.time() - lock.stat().st_mtime > 2.0:
                    lock.unlink(missing_ok=True)
                    continue
            except OSError:
                pass
            if time.monotonic() >= deadline:
                return None
            time.sleep(0.005)
    tmp = path.with_name(path.name + "." + str(os.getpid()) + ".tmp")
    try:
        try:
            old = json.loads(path.read_text(encoding="utf-8"))
            count = max(0, int(old.get("tool_count", 0)))
        except (OSError, ValueError, TypeError, AttributeError):
            count = 0
        # Count invocations, not both halves of the same invocation.
        if event in ("PreToolUse", "BeforeTool"):
            count += 1
        error = bool(payload.get("error") or payload.get("is_error") or
                     str(payload.get("status", "")).lower() in ("error", "failure", "failed"))
        status = "active"
        if event in TOOL_EVENTS:
            state = classify_tool(tool)
        elif event in ("PreCompact", "PreCompress"):
            state = "compact"
        elif event == "SubagentStart":
            state = "delegating"
        elif event in ("Notification", "PermissionRequest"):
            state = "asking"
        elif event in STOP_EVENTS:
            state = "oops" if error else ("proud" if count >= BIG_JOB_TOOLS else "happy")
            status = "error" if error else "done"
        else:
            state = "thinking"
        if state == "asking":
            status = "asking"
        record = dict(t=time.time(), source=source,
                      provider=AgentProvider.GPT.value if source == "codex" else AgentProvider.GEMINI.value,
                      session_hash=session_hash, event=event, state=PetState(state).value,
                      tool_name=tool, status=status, tool_count=count)
        tmp.write_text(json.dumps(record, ensure_ascii=False), encoding="utf-8")
        os.replace(str(tmp), str(path))
        return record
    finally:
        for leftover in (tmp, lock):
            try:
                leftover.unlink()
            except OSError:
                pass


def _restore_pipe_streams():
    # pythonw / the windowless bundle have no Python standard streams, even
    # when an agent passed valid stdin/stdout pipes to the Windows process.
    if os.name != "nt":
        return
    import ctypes
    from ctypes import wintypes
    import io
    import msvcrt
    kernel = ctypes.WinDLL("kernel32", use_last_error=True)
    kernel.GetStdHandle.argtypes = [wintypes.DWORD]
    kernel.GetStdHandle.restype = wintypes.HANDLE
    for name, code, flags, mode in (("stdin", -10, os.O_RDONLY, "r"),
                                   ("stdout", -11, os.O_WRONLY, "w")):
        if getattr(sys, name) is not None:
            continue
        try:
            handle = kernel.GetStdHandle(code & 0xffffffff)
            if handle in (None, 0, ctypes.c_void_p(-1).value):
                raise OSError("No inherited pipe")
            fd = msvcrt.open_osfhandle(handle, flags | os.O_BINARY)
            setattr(sys, name, os.fdopen(fd, mode, encoding="utf-8"))
        except OSError:
            setattr(sys, name, io.StringIO())


def main(argv=None):
    _restore_pipe_streams()
    args = sys.argv[1:] if argv is None else argv
    try:
        try:
            payload = json.loads(sys.stdin.read())
        except (ValueError, OSError):
            payload = {}
        if args and args[0] in SOURCES:
            write_event(args[0], payload, args[1] if len(args) > 1 else "")
    except BaseException:
        # A broken filesystem or unexpected hook payload must never block the AI.
        pass
    if args and args[0] == "antigravity":
        try:
            print("{}")
        except BaseException:
            pass
    return 0


if __name__ == "__main__":
    sys.exit(main())
