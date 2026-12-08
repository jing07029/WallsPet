"""Deterministic unit tests for Agent Monitor hooks, watcher, and Dual Gemini/GPT Quota probes."""

from __future__ import annotations

import io
import json
import os
from pathlib import Path
import subprocess
import sys
import time
from unittest.mock import patch

import pytest

from wallspet.config import QuotaSettings
from wallspet.contracts import PetState, QuotaBar, QuotaProviderSnapshot
from wallspet.monitor.hook_script import BIG_JOB_TOOLS, classify_tool, main as hook_main, write_event
from wallspet.monitor.installer import HookInstaller
from wallspet.monitor.watcher import AgentMonitorWatcher
from wallspet.quota.antigravity_probe import AntigravityQuotaProbe
from wallspet.quota.codex_probe import CodexQuotaProbe
from wallspet.quota.manager import DualQuotaManager


# ---------------------------------------------------------------------------
# 1. Hook script classification, privacy, and atomicity
# ---------------------------------------------------------------------------
@pytest.mark.parametrize(
    ("tool_name", "expected"),
    [
        ("read_file", "reading"),
        ("grep_search", "reading"),
        ("edit_file", "writing"),
        ("multi_replace_file_content", "writing"),
        ("run_command", "running"),
        ("powershell_exec", "running"),
        ("search_web", "searching"),
        ("invoke_subagent", "delegating"),
        ("generate_image", "drawing"),
        ("ask_question", "asking"),
        ("unknown_custom_tool", "thinking"),
    ],
)
def test_hook_classify_tool(tool_name: str, expected: str) -> None:
    assert classify_tool(tool_name) == expected


def test_hook_write_event_privacy_and_big_job(tmp_path: Path) -> None:
    secret_prompt = "TOP_SECRET_USER_PROMPT_NEVER_LOG_ME"
    secret_args = {"command": "echo super_secret_token_123"}

    # Simulate 8 tool calls in one session
    for i in range(BIG_JOB_TOOLS):
        rec = write_event(
            "codex",
            {
                "hook_event_name": "PreToolUse",
                "session_id": "sess-alpha",
                "tool_name": "edit_file",
                "prompt": secret_prompt,
                "tool_input": secret_args,
            },
            state_dir=tmp_path,
        )
        assert rec is not None
        assert rec["state"] == "writing"
        assert rec["provider"] == "gpt"
        assert rec["tool_count"] == i + 1

    # Verify zero prompt/args leaked to disk
    files = list(tmp_path.glob("*.json"))
    assert len(files) == 1
    raw_text = files[0].read_text(encoding="utf-8")
    assert secret_prompt not in raw_text
    assert "super_secret_token_123" not in raw_text

    # Stop triggers "proud" because tool_count >= 8
    done = write_event("codex", {"hook_event_name": "Stop", "session_id": "sess-alpha"}, state_dir=tmp_path)
    assert done is not None
    assert done["state"] == "proud"
    assert done["status"] == "done"

    # Error stop triggers "oops"
    err = write_event(
        "antigravity",
        {"session_id": "sess-err", "is_error": True},
        explicit_event="Stop",
        state_dir=tmp_path,
    )
    assert err is not None
    assert err["state"] == "oops"
    assert err["status"] == "error"
    assert err["provider"] == "gemini"


def test_hook_main_antigravity_outputs_json_and_never_crashes(tmp_path: Path, capsys, monkeypatch) -> None:
    monkeypatch.setenv("WALLSPET_STATE_DIR", str(tmp_path))
    monkeypatch.setattr(sys, "stdin", io.StringIO("not valid json {{{"))
    rc = hook_main(["antigravity", "PreInvocation"])
    assert rc == 0
    out = capsys.readouterr().out.strip()
    assert out == "{}"
    assert len(list(tmp_path.glob("antigravity-*.json"))) == 1


# ---------------------------------------------------------------------------
# 2. Safe backup-and-merge HookInstaller
# ---------------------------------------------------------------------------
def test_installer_preserves_existing_hooks_and_caps_backups(tmp_path: Path) -> None:
    installer = HookInstaller(home_dir=tmp_path)
    codex_cfg = tmp_path / ".codex" / "hooks.json"
    codex_cfg.parent.mkdir(parents=True)
    existing = {
        "customSetting": True,
        "hooks": {
            "PreToolUse": [
                {"matcher": ".*", "hooks": [{"type": "command", "command": "echo keep-me"}]}
            ]
        },
    }
    codex_cfg.write_text(json.dumps(existing), encoding="utf-8")

    # Install 4 times to verify backup cap <= 3 and no duplicate WallsPet entries
    for _ in range(4):
        installer.install("codex")

    status = installer.status()
    assert status["codex"]["installed"] is True
    assert status["antigravity"]["installed"] is False

    saved = json.loads(codex_cfg.read_text(encoding="utf-8"))
    assert saved["customSetting"] is True
    pre_entries = saved["hooks"]["PreToolUse"]
    assert any("echo keep-me" in json.dumps(e) for e in pre_entries)
    ours = [e for e in pre_entries if "hook_script.py" in json.dumps(e)]
    assert len(ours) == 1

    backups = list(codex_cfg.parent.glob("hooks.json.bak-wallspet-*"))
    assert len(backups) <= 3

    # Uninstall strips ONLY WallsPet hooks and preserves user's hook
    installer.uninstall("codex")
    after = json.loads(codex_cfg.read_text(encoding="utf-8"))
    assert after["customSetting"] is True
    assert any("echo keep-me" in json.dumps(e) for e in after["hooks"]["PreToolUse"])
    assert "hook_script.py" not in json.dumps(after)
    assert installer.status()["codex"]["installed"] is False


# ---------------------------------------------------------------------------
# 3. AgentMonitorWatcher multi-session & expiry logic
# ---------------------------------------------------------------------------
def test_watcher_single_busy_swamped_and_expiry(tmp_path: Path) -> None:
    watcher = AgentMonitorWatcher(state_dir=tmp_path, big_job_tools=8, session_ttl_sec=300, done_ttl_sec=10)
    now = 10_000.0

    watcher.ingest_event(
        {"t": now, "source": "antigravity", "provider": "gemini", "session_hash": "s1", "state": "writing", "tool_name": "edit_file", "status": "active", "tool_count": 2}
    )
    snap1 = watcher.poll(now_sec=now + 1)
    assert snap1.active_state == PetState.WRITING.value
    assert len(snap1.sessions) == 1

    watcher.ingest_event(
        {"t": now + 1, "source": "codex", "provider": "gpt", "session_hash": "s2", "state": "running", "tool_name": "run_command", "status": "active", "tool_count": 3}
    )
    snap2 = watcher.poll(now_sec=now + 2, facing_right=True)
    assert snap2.active_state == PetState.BUSY_RIGHT.value
    assert "[Codex]" in snap2.bubble_text

    watcher.ingest_event(
        {"t": now + 2, "source": "gemini-cli", "provider": "gemini", "session_hash": "s3", "state": "reading", "tool_name": "read_file", "status": "active", "tool_count": 1}
    )
    snap3 = watcher.poll(now_sec=now + 3, facing_right=False)
    assert snap3.active_state == PetState.SWAMPED_LEFT.value
    assert len(snap3.sessions) == 3

    # After session TTL expires -> returns to idle
    snap_idle = watcher.poll(now_sec=now + 400)
    assert snap_idle.active_state == PetState.IDLE.value
    assert snap_idle.sessions == []


# ---------------------------------------------------------------------------
# 4. CodexQuotaProbe parsing, early reset celebration, and mocked app-server
# ---------------------------------------------------------------------------
def test_codex_quota_parse_and_early_reset_celebration() -> None:
    probe = CodexQuotaProbe()
    now = 1_760_000_000.0

    # First live reading: 5h 92% used (low!), weekly 40% used
    snap1 = probe.parse_rate_limits(
        {
            "primary": {"usedPercent": 92, "windowDurationMins": 300, "resetsAt": int(now + 3600)},
            "secondary": {"usedPercent": 40, "windowDurationMins": 10080, "resetsAt": int(now + 4 * 86400)},
        },
        now_sec=now,
    )
    assert snap1.available is True
    assert snap1.low is True
    assert snap1.reset_celebration is False
    assert snap1.bars[0].label == "GPT 5小时"
    assert snap1.bars[0].left_pct == 8
    assert snap1.bars[0].level == "low"
    assert snap1.bars[1].label == "GPT 本周"
    assert snap1.bars[1].left_pct == 60
    assert snap1.bars[1].level == "ok"
    assert "剩余 8%" in snap1.text

    # Early full reset before resetsAt -> celebration!
    snap2 = probe.parse_rate_limits(
        {
            "primary": {"usedPercent": 0, "windowDurationMins": 300, "resetsAt": int(now + 18000)},
            "secondary": {"usedPercent": 40, "windowDurationMins": 10080, "resetsAt": int(now + 4 * 86400)},
        },
        now_sec=now + 60,
    )
    assert snap2.reset_celebration is True
    assert snap2.low is False

    # Past reset timestamp -> treated as 100% left
    snap3 = probe.parse_rate_limits(
        {"primary": {"usedPercent": 95, "windowDurationMins": 300, "resetsAt": int(now - 60)}},
        now_sec=now,
        source="stale",
        updated_at=now - 120,
    )
    assert snap3.bars[0].left_pct == 100
    assert "的数据" in snap3.note


def test_codex_quota_query_live_mocked_pipe() -> None:
    probe = CodexQuotaProbe()

    class _FakeProc:
        pid = 999999

        def __init__(self) -> None:
            self._written: list[str] = []
            self._out_lines = iter(
                [
                    json.dumps({"id": 1, "result": {"serverInfo": {"name": "codex"}}}) + "\n",
                    json.dumps(
                        {
                            "id": 2,
                            "result": {
                                "rateLimitsByLimitId": {
                                    "codex": {
                                        "primary": {"usedPercent": 25, "windowDurationMins": 300, "resetsAt": int(time.time() + 7200)},
                                        "secondary": {"usedPercent": 50, "windowDurationMins": 10080, "resetsAt": int(time.time() + 200000)},
                                    }
                                }
                            },
                        }
                    )
                    + "\n",
                ]
            )
            self.stdin = io.StringIO()
            self.stdout = io.StringIO("".join(self._out_lines))
            self._exited = False

        def poll(self):
            return 0 if self._exited else None

        def kill(self):
            self._exited = True

        def wait(self, timeout=None):
            self._exited = True
            return 0

    fake_proc = _FakeProc()
    with (
        patch("wallspet.quota.codex_probe.subprocess.Popen", return_value=fake_proc),
        patch.object(CodexQuotaProbe, "_terminate", staticmethod(lambda p: p.kill())),
    ):
        snap = probe.query_live(binary="fake-codex.exe", timeout=5.0)
    assert snap.available is True
    assert snap.bars[0].left_pct == 75
    assert snap.bars[1].left_pct == 50


# ---------------------------------------------------------------------------
# 5. AntigravityQuotaProbe hub selection & response parsers
# ---------------------------------------------------------------------------
def test_antigravity_find_hub_and_parsers(tmp_path: Path) -> None:
    probe = AntigravityQuotaProbe(daemon_dir=tmp_path)

    # Dead older hub + alive newer hub
    dead = tmp_path / "hub_1111.json"
    dead.write_text(json.dumps({"pid": 111, "httpsPort": 50001, "csrfToken": "dead-tok"}), encoding="utf-8")
    alive = tmp_path / "hub_2222.json"
    alive.write_text(json.dumps({"pid": 222, "httpsPort": 50002, "csrfToken": "live-tok"}), encoding="utf-8")
    os.utime(dead, (1000, 1000))
    os.utime(alive, (2000, 2000))

    picked = probe.find_hub(daemon_dir=tmp_path, pid_alive_fn=lambda pid: pid == 222)
    assert picked is not None
    assert picked["httpsPort"] == 50002

    # RetrieveUserQuotaSummary with omitted remainingFraction (= 0%)
    summary_payload = {
        "response": {
            "groups": [
                {
                    "name": "pool_gemini",
                    "displayName": "Gemini Models",
                    "buckets": [
                        {"window": "5h", "remainingFraction": 0.72, "resetTime": "2026-12-08T16:00:00Z"},
                        {"window": "weekly", "resetTime": "2026-12-14T00:00:00Z"},
                    ],
                },
                {
                    "displayName": "Claude and GPT models",
                    "buckets": [{"window": "5h", "remainingFraction": 0.5}],
                },
            ]
        }
    }
    snap = probe.parse_quota_response(summary_payload, now_sec=1_796_700_000.0)
    assert snap.available is True
    assert len(snap.bars) == 2
    assert snap.bars[0].label == "Gemini 5小时"
    assert snap.bars[0].left_pct == 72
    assert snap.bars[1].label == "Gemini 本周"
    assert snap.bars[1].left_pct == 0
    assert snap.low is True

    # GetUserStatus fallback skipping disabled Ultra models
    status_payload = {
        "userStatus": {
            "cascadeModelConfigData": {
                "clientModelConfigs": [
                    {"label": "Gemini 4 Argon", "disabled": True, "quotaInfo": {"remainingFraction": 0.0}},
                    {"label": "Gemini 4 Neon", "disabled": False, "quotaInfo": {"remainingFraction": 0.88, "window": "5h"}},
                    {"label": "Claude Sonnet", "disabled": False, "quotaInfo": {"remainingFraction": 0.2}},
                ]
            }
        }
    }
    snap_fb = probe.parse_quota_response(status_payload, now_sec=1_796_700_000.0)
    assert snap_fb.available is True
    assert len(snap_fb.bars) == 1
    assert snap_fb.bars[0].left_pct == 88
    assert snap_fb.low is False


# ---------------------------------------------------------------------------
# 6. DualQuotaManager merged bars, caching & stale fallback
# ---------------------------------------------------------------------------
def test_dual_quota_manager_merge_cache_and_stale_fallback(tmp_path: Path) -> None:
    class _FakeCodex:
        fail = False

        def find_binary(self, override=""):
            return "codex.exe"

        def query_live(self, binary=None):
            if self.fail:
                raise RuntimeError("offline")
            return QuotaProviderSnapshot(
                provider="gpt",
                available=True,
                source="live",
                text="GPT 5小时 剩余 65%",
                bars=[QuotaBar(provider="gpt", label="GPT 5小时", left_pct=65, left_ratio=0.65, level="ok")],
                low=False,
                updated_at=1_760_000_100.0,
            )

    class _FakeAgy:
        fail = False

        def query_live(self):
            if self.fail:
                raise ConnectionError("daemon off")
            return QuotaProviderSnapshot(
                provider="gemini",
                available=True,
                source="live",
                text="Gemini 5小时 剩余 9%",
                bars=[QuotaBar(provider="gemini", label="Gemini 5小时", left_pct=9, left_ratio=0.09, level="low", group="Gemini")],
                low=True,
                updated_at=1_760_000_100.0,
            )

    codex = _FakeCodex()
    agy = _FakeAgy()
    mgr = DualQuotaManager(QuotaSettings(), data_dir=tmp_path, codex_probe=codex, antigravity_probe=agy)
    snap = mgr.refresh_now()
    assert len(snap.merged_bars) == 2
    assert snap.merged_bars[0].provider == "gemini"
    assert snap.merged_bars[1].provider == "gpt"
    assert snap.any_low is True
    assert (tmp_path / "quota_cache.json").exists()

    # Now both go offline -> manager preserves stale cached bars with timestamp note
    codex.fail = True
    agy.fail = True
    stale_snap = mgr.refresh_now()
    assert stale_snap.gemini.source == "stale"
    assert stale_snap.gpt.source == "stale"
    assert len(stale_snap.merged_bars) == 2
    assert "的数据" in stale_snap.gpt.note

    # Fresh manager instance loads cache from disk cleanly
    mgr2 = DualQuotaManager(QuotaSettings(), data_dir=tmp_path, codex_probe=codex, antigravity_probe=agy)
    loaded = mgr2.snapshot()
    assert loaded.gemini.source == "stale"
    assert loaded.gpt.source == "stale"
    assert len(loaded.merged_bars) == 2
