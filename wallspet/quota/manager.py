"""Synchronous polling coordinator with atomic, last-successful quota caching."""

from copy import deepcopy
import json
import os
from pathlib import Path
import tempfile
import time

from wallspet.config import QuotaSettings, resolve_data_dir
from wallspet.contracts import DualQuotaSnapshot, QuotaBar, QuotaProviderSnapshot
from .antigravity_probe import AntigravityQuotaProbe
from .codex_probe import CodexQuotaProbe, stale_note


class DualQuotaManager:
    def __init__(self, settings: QuotaSettings, data_dir: Path | None = None,
                 codex_probe=None, antigravity_probe=None):
        self.settings = settings
        self.data_dir = Path(data_dir) if data_dir is not None else resolve_data_dir()
        self.cache_path = self.data_dir / "quota_cache.json"
        self.codex_probe = codex_probe if codex_probe is not None else CodexQuotaProbe()
        self.antigravity_probe = antigravity_probe if antigravity_probe is not None else AntigravityQuotaProbe()
        self._last_poll = {"gemini": float("-inf"), "gpt": float("-inf")}
        self._success = {}
        self._current = {p: QuotaProviderSnapshot(provider=p) for p in ("gemini", "gpt")}
        self._load_cache()

    def _load_cache(self):
        try:
            raw = json.loads(self.cache_path.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            return
        if not isinstance(raw, dict):
            return
        for provider in ("gemini", "gpt"):
            try:
                item = dict(raw[provider])
                item["bars"] = [QuotaBar(**b) for b in item.get("bars", [])]
                snapshot = QuotaProviderSnapshot(**item)
                if snapshot.provider == provider and snapshot.available and snapshot.bars:
                    self._success[provider] = snapshot
                    self._current[provider] = self._stale(snapshot)
            except (KeyError, TypeError, ValueError):
                continue

    @staticmethod
    def _stale(snapshot, error=None):
        result = deepcopy(snapshot)
        result.source = "stale"
        result.note = stale_note(result.updated_at)
        result.error = error
        result.reset_celebration = False
        return result

    def _save_cache(self):
        self.data_dir.mkdir(parents=True, exist_ok=True)
        fd, path = tempfile.mkstemp(prefix="quota_cache-", suffix=".tmp", dir=self.data_dir)
        try:
            with os.fdopen(fd, "w", encoding="utf-8") as stream:
                json.dump({p: s.to_dict() for p, s in self._success.items()}, stream, ensure_ascii=False)
            os.replace(path, self.cache_path)
        finally:
            if os.path.exists(path):
                os.unlink(path)

    def _poll_provider(self, provider, now):
        self._last_poll[provider] = now
        try:
            if provider == "gpt":
                binary = self.codex_probe.find_binary(self.settings.codex_bin_override)
                snapshot = self.codex_probe.query_live(binary)
            else:
                snapshot = self.antigravity_probe.query_live()
            if not isinstance(snapshot, QuotaProviderSnapshot) or not snapshot.available or not snapshot.bars or snapshot.provider != provider:
                raise ValueError("Quota probe unavailable")
            snapshot = deepcopy(snapshot)
            snapshot.source = "live"
            snapshot.updated_at = snapshot.updated_at or now
            snapshot.note = ""
            snapshot.error = None
            self._success[provider] = snapshot
            self._current[provider] = snapshot
        except Exception as exc:
            # Do not propagate daemon tokens or arbitrary subprocess text into cache/UI.
            error = type(exc).__name__
            self._current[provider] = self._stale(self._success[provider], error) if provider in self._success else QuotaProviderSnapshot(provider=provider, error=error)

    def snapshot(self, now_sec=None):
        now = time.time() if now_sec is None else now_sec
        gemini = deepcopy(self._current["gemini"]) if self.settings.gemini_enabled else QuotaProviderSnapshot(provider="gemini")
        gpt = deepcopy(self._current["gpt"]) if self.settings.gpt_enabled else QuotaProviderSnapshot(provider="gpt")
        return DualQuotaSnapshot(gemini=gemini, gpt=gpt, merged_bars=gemini.bars + gpt.bars,
            any_low=gemini.low or gpt.low, updated_at=now)

    def poll(self, busy=False, now_sec=None):
        now = time.time() if now_sec is None else now_sec
        changed = False
        for provider, enabled, interval in (
            ("gemini", self.settings.gemini_enabled, 15 if busy else 30),
            ("gpt", self.settings.gpt_enabled, 60 if busy else 120),
        ):
            if enabled and now - self._last_poll[provider] >= interval:
                self._poll_provider(provider, now)
                changed = True
        if changed and self._success:
            try:
                self._save_cache()
            except OSError:
                pass
        return self.snapshot(now)

    def refresh_now(self, provider=None):
        provider = {"codex": "gpt", "antigravity": "gemini"}.get(provider, provider)
        if provider is not None and provider not in self._current:
            raise ValueError("Unknown quota provider")
        now = time.time()
        for name in ((provider,) if provider else ("gemini", "gpt")):
            if getattr(self.settings, name + "_enabled"):
                self._poll_provider(name, now)
        if self._success:
            try:
                self._save_cache()
            except OSError:
                pass
        return self.snapshot(now)
