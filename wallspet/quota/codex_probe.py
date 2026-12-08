"""Local Codex app-server quota reads; never opens credential files."""

from datetime import datetime
import json
import math
import os
from pathlib import Path
import queue
import re
import shutil
import signal
import subprocess
import threading
import time

from wallspet.contracts import AgentProvider, QuotaBar, QuotaProviderSnapshot, quota_level


def reset_text(reset_at, now):
    if reset_at is None:
        return ""
    date = datetime.fromtimestamp(reset_at)
    delta = reset_at - now
    if delta < 86400:
        return date.strftime("%H:%M")
    if delta < 604800:
        return "周" + "一二三四五六日"[date.weekday()]
    return f"{date.month}/{date.day}"


def stale_note(updated_at):
    return datetime.fromtimestamp(updated_at).strftime("%H:%M") + " 的数据"


def fraction(value):
    value = float(value)
    if not math.isfinite(value):
        raise ValueError("Non-finite quota")
    return min(1.0, max(0.0, value))


class CodexQuotaProbe:
    def __init__(self, home_dir: Path | None = None):
        self.home_dir = Path(home_dir) if home_dir is not None else Path.home()
        self._previous_live = {}

    @staticmethod
    def _is_cli(path):
        path = Path(path)
        return path.is_file() and not any((path.parent / name).exists() for name in ("resources.pak", "ffmpeg.dll"))

    @staticmethod
    def _running_cli_paths():
        if os.name != "nt":
            return []
        try:
            result = subprocess.run(["powershell.exe", "-NoProfile", "-NonInteractive", "-Command",
                "Get-CimInstance Win32_Process -Filter \"name='codex.exe'\" | Select-Object -ExpandProperty ExecutablePath"],
                capture_output=True, text=True, timeout=3, creationflags=subprocess.CREATE_NO_WINDOW)
            return [line.strip() for line in result.stdout.splitlines() if line.strip()]
        except (OSError, subprocess.SubprocessError):
            return []

    def find_binary(self, override=""):
        explicit = override or os.environ.get("WALLSPET_CODEX_BIN", "")
        if explicit:
            return str(explicit) if Path(explicit).is_file() else shutil.which(explicit)
        for path in self._running_cli_paths():
            if self._is_cli(path):
                return str(path)
        paths = list((self.home_dir / ".vscode" / "extensions").glob(
            "openai.chatgpt-*/bin/windows-x86_64/codex.exe"))

        def version(path):
            name = path.parents[2].name.removeprefix("openai.chatgpt-")
            numbers = tuple(int(n) for n in re.findall(r"\d+", name))
            return numbers, "-" not in name

        for path in sorted(paths, key=version, reverse=True):
            if self._is_cli(path):
                return str(path)
        found = shutil.which("codex")
        if found and self._is_cli(found):
            return found
        npm = Path(os.environ.get("APPDATA", str(self.home_dir / "AppData" / "Roaming"))) / "npm" / "codex.cmd"
        return str(npm) if npm.is_file() else None

    @staticmethod
    def _terminate(process):
        if process.poll() is None:
            if os.name == "nt":
                try:
                    subprocess.run(["taskkill", "/PID", str(process.pid), "/T", "/F"],
                        stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=2,
                        creationflags=subprocess.CREATE_NO_WINDOW)
                except (OSError, subprocess.SubprocessError):
                    process.kill()
            else:
                try:
                    os.killpg(process.pid, signal.SIGKILL)
                except (ProcessLookupError, PermissionError):
                    process.kill()
        try:
            process.wait(timeout=2)
        except subprocess.TimeoutExpired:
            process.kill()
            process.wait(timeout=2)

    def query_live(self, binary=None, timeout=15.0):
        binary = binary or self.find_binary()
        if not binary:
            raise FileNotFoundError("Codex CLI unavailable")
        kwargs = {"creationflags": subprocess.CREATE_NO_WINDOW} if os.name == "nt" else {"start_new_session": True}
        process = subprocess.Popen([str(binary), "app-server"], stdin=subprocess.PIPE,
            stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, text=True, encoding="utf-8", **kwargs)
        lines = queue.Queue()

        def reader():
            try:
                for line in process.stdout:
                    lines.put(line)
            finally:
                lines.put(None)

        thread = threading.Thread(target=reader, daemon=True)
        thread.start()
        deadline = time.monotonic() + timeout

        def send(message):
            process.stdin.write(json.dumps(message) + "\n")
            process.stdin.flush()

        try:
            send({"id": 1, "method": "initialize", "params": {
                "clientInfo": {"name": "wallspet", "version": "0.1.0"}}})
            while True:
                remaining = deadline - time.monotonic()
                if remaining <= 0:
                    raise TimeoutError("Codex quota request timed out")
                try:
                    line = lines.get(timeout=remaining)
                except queue.Empty:
                    raise TimeoutError("Codex quota request timed out") from None
                if line is None:
                    raise RuntimeError("Codex app-server closed before quota response")
                try:
                    message = json.loads(line)
                except ValueError:
                    continue
                if not isinstance(message, dict):
                    continue
                if message.get("id") in (1, 2) and "error" in message:
                    raise RuntimeError("Codex app-server rejected quota request")
                if message.get("id") == 1:
                    send({"method": "initialized"})
                    send({"id": 2, "method": "account/rateLimits/read"})
                if message.get("id") == 2:
                    result = message.get("result") or {}
                    by_id = result.get("rateLimitsByLimitId") if isinstance(result, dict) else None
                    limits = (by_id.get("codex") if isinstance(by_id, dict) else None) or (
                        result.get("rateLimits") if isinstance(result, dict) else None
                    )
                    if not isinstance(limits, dict):
                        raise ValueError("Codex returned no quota windows")
                    return self.parse_rate_limits(limits)
        finally:
            self._terminate(process)
            for stream in (process.stdin, process.stdout):
                if stream:
                    stream.close()
            thread.join(timeout=0.1)

    def parse_rate_limits(self, rate_limits: dict, now_sec=None, source="live", updated_at=0.0):
        now = time.time() if now_sec is None else now_sec
        bars = []
        celebration = False
        current = {}
        for key in ("primary", "secondary"):
            window = rate_limits.get(key)
            if not isinstance(window, dict) or "usedPercent" not in window:
                continue
            try:
                mins = int(window.get("windowDurationMins", 300))
                reset = int(window["resetsAt"]) if window.get("resetsAt") is not None else None
                ratio = fraction(1 - float(window["usedPercent"]) / 100)
                if reset is not None and reset <= now:
                    ratio = 1.0
                pct = round(ratio * 100)
                label = "本周" if mins >= 10080 else "今日" if mins >= 1440 else f"{max(1, mins // 60)}小时"
                bars.append(QuotaBar(provider=AgentProvider.GPT.value, label="GPT " + label,
                    left_pct=pct, left_ratio=ratio, level=quota_level(pct), reset_at=reset,
                    reset_text=reset_text(reset, now)))
                previous = self._previous_live.get(key)
                if source == "live" and previous and previous[0] <= 80 and pct == 100 and previous[1] is not None and now < previous[1]:
                    celebration = True
                current[key] = (pct, reset)
            except (ValueError, TypeError, OverflowError):
                continue
        if source == "live" and bars:
            self._previous_live = current
        summary = " ｜ ".join(
            f"{b.label} 剩余 {b.left_pct}%" + (f" · {b.reset_text} 重置" if b.reset_text else "")
            for b in bars
        )
        return QuotaProviderSnapshot(provider="gpt", available=bool(bars), source=source if bars else "unavailable",
            text=summary or "GPT / Codex", bars=bars, low=any(b.left_pct <= 10 for b in bars),
            updated_at=updated_at or now, note=stale_note(updated_at) if source == "stale" else "",
            reset_celebration=celebration)
