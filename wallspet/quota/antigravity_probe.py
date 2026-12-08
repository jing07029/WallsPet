"""Ephemeral loopback daemon access; no Google account credentials are read."""

from datetime import datetime
import json
import os
from pathlib import Path
import ssl
import time
import urllib.error
import urllib.request

from wallspet.contracts import AgentProvider, QuotaBar, QuotaProviderSnapshot, quota_level
from .codex_probe import fraction, reset_text, stale_note


class AntigravityQuotaProbe:
    def __init__(self, daemon_dir: Path | None = None):
        self.daemon_dir = daemon_dir

    @staticmethod
    def _pid_alive(pid):
        try:
            pid = int(pid)
            if pid <= 0:
                return False
            if os.name == "nt":
                import ctypes
                from ctypes import wintypes
                kernel = ctypes.windll.kernel32
                kernel.OpenProcess.restype = wintypes.HANDLE
                kernel.CloseHandle.argtypes = [wintypes.HANDLE]
                kernel.GetExitCodeProcess.argtypes = [wintypes.HANDLE, ctypes.POINTER(wintypes.DWORD)]
                handle = kernel.OpenProcess(0x1000, False, pid)
                if not handle:
                    return False
                try:
                    code = wintypes.DWORD()
                    return bool(kernel.GetExitCodeProcess(handle, ctypes.byref(code))) and code.value == 259
                finally:
                    kernel.CloseHandle(handle)
            os.kill(pid, 0)
            return True
        except PermissionError:
            return True
        except (OSError, ValueError, TypeError, OverflowError):
            return False

    def find_hub(self, daemon_dir: Path | None = None, pid_alive_fn=None):
        directory = Path(daemon_dir or self.daemon_dir or Path.home() / ".gemini" / "antigravity" / "daemon")
        alive = pid_alive_fn or self._pid_alive
        candidates = []
        for path in directory.glob("hub_*.json"):
            try:
                candidates.append((path.stat().st_mtime_ns, path))
            except OSError:
                pass
        for _, path in sorted(candidates, reverse=True):
            try:
                hub = json.loads(path.read_text(encoding="utf-8"))
                if isinstance(hub, dict) and isinstance(hub.get("csrfToken"), str) and hub["csrfToken"] and alive(hub.get("pid")):
                    return hub
            except (OSError, ValueError, TypeError):
                continue
        return None

    def query_live(self, timeout=5.0):
        hub = self.find_hub()
        if not hub:
            raise ConnectionError("Antigravity daemon unavailable")
        port = int(hub.get("httpsPort") or hub.get("port") or 0)
        if not 1 <= port <= 65535:
            raise ValueError("Antigravity daemon has no valid HTTPS port")
        body = json.dumps({"metadata": {"ideName": "antigravity", "extensionName": "antigravity", "locale": "en"}}).encode()
        # Trust exception is confined to this fixed loopback URL. Disable proxies and
        # redirects so the ephemeral token can never be forwarded to another host.
        class NoRedirect(urllib.request.HTTPRedirectHandler):
            def redirect_request(self, req, fp, code, msg, headers, newurl):
                return None

        context = ssl.SSLContext(ssl.PROTOCOL_TLS_CLIENT)
        context.check_hostname = False
        context.verify_mode = ssl.CERT_NONE
        opener = urllib.request.build_opener(urllib.request.ProxyHandler({}),
            urllib.request.HTTPSHandler(context=context), NoRedirect())
        deadline = time.monotonic() + timeout
        last_error = None
        for method in ("RetrieveUserQuotaSummary", "GetUserStatus"):
            request = urllib.request.Request(
                f"https://127.0.0.1:{port}/exa.language_server_pb.LanguageServerService/{method}",
                data=body, headers={"X-Codeium-Csrf-Token": hub["csrfToken"], "Content-Type": "application/json"})
            try:
                remaining = deadline - time.monotonic()
                if remaining <= 0:
                    raise TimeoutError("Antigravity quota request timed out")
                with opener.open(request, timeout=remaining) as response:
                    payload = json.load(response)
                snapshot = self.parse_quota_response(payload)
                if snapshot.available:
                    return snapshot
                last_error = ValueError("Antigravity returned no Gemini quota")
            except (OSError, ValueError) as exc:
                last_error = exc
        raise last_error or ConnectionError("Antigravity quota unavailable")

    @staticmethod
    def _timestamp(value):
        if value in (None, ""):
            return None
        if isinstance(value, (int, float)):
            return int(value)
        return int(datetime.fromisoformat(str(value).replace("Z", "+00:00")).timestamp())

    def parse_quota_response(self, payload: dict, now_sec=None, source="live", updated_at=0.0):
        now = time.time() if now_sec is None else now_sec
        bars = []

        def bar(info, window="5h"):
            ratio = fraction(info.get("remainingFraction", 0))
            reset = self._timestamp(info.get("resetTime"))
            label = {"5h": "5小时", "daily": "今日", "weekly": "本周"}.get(str(window).lower(), str(window))
            pct = round(ratio * 100)
            return QuotaBar(provider=AgentProvider.GEMINI.value, label="Gemini " + label,
                left_pct=pct, left_ratio=ratio, level=quota_level(pct), reset_at=reset,
                reset_text=reset_text(reset, now), group="Gemini")

        root = payload.get("response", payload)
        if not isinstance(root, dict):
            root = {}
        for group in root.get("groups", []):
            if not isinstance(group, dict):
                continue
            names = [str(group.get(k, "")).strip().lower() for k in ("displayName", "name", "groupName")]
            if "gemini models" not in names:
                continue
            for bucket in group.get("buckets", []):
                try:
                    bars.append(bar(bucket, bucket.get("window", "5h")))
                except (ValueError, TypeError, AttributeError, OverflowError):
                    continue
        if not bars:
            status = root.get("userStatus", {})
            configs = status.get("cascadeModelConfigData", {}).get("clientModelConfigs", [])
            fallback = []
            for model in configs:
                if not isinstance(model, dict) or model.get("disabled") or not model.get("quotaInfo"):
                    continue
                name = " ".join(str(model.get(key, "")) for key in ("model", "modelId", "label", "displayName", "name"))
                if "gemini" not in name.lower():
                    continue
                try:
                    fallback.append(bar(model["quotaInfo"], model["quotaInfo"].get("window", "5h")))
                except (ValueError, TypeError, AttributeError, OverflowError):
                    continue
            if fallback:
                bars = [min(fallback, key=lambda b: b.left_ratio)]
        summary = " ｜ ".join(
            f"{b.label} 剩余 {b.left_pct}%" + (f" · {b.reset_text} 重置" if b.reset_text else "")
            for b in bars
        )
        return QuotaProviderSnapshot(provider="gemini", available=bool(bars), source=source if bars else "unavailable",
            text=summary or "Gemini", bars=bars, low=any(b.left_pct <= 10 for b in bars),
            updated_at=updated_at or now, note=stale_note(updated_at) if source == "stale" else "")
