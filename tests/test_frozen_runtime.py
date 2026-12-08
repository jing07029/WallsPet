"""Regression checks for the portable application's launch and hook paths."""
import json
from pathlib import Path
import sys

from wallspet import runtime
from wallspet.monitor.installer import HookInstaller
from wallspet.startup import StartupManager
from test_windows_startup import Registry


def test_bundle_resources_are_separate_from_installation(monkeypatch, tmp_path):
    monkeypatch.setattr(sys, 'frozen', True, raising=False)
    monkeypatch.setattr(sys, '_MEIPASS', str(tmp_path / '_internal'), raising=False)
    monkeypatch.setattr(sys, 'executable', str(tmp_path / 'WallsPet.exe'))
    assert runtime.resource_root() == tmp_path / '_internal'
    assert runtime.application_root() == tmp_path


def test_frozen_startup_does_not_require_python_or_launcher(tmp_path):
    executable = tmp_path / 'WallsPet.exe'
    executable.touch()
    registry = Registry()
    startup = StartupManager(tmp_path, executable, registry, frozen=True)
    assert startup.launch_arguments() == []
    startup.set_enabled(True)
    assert startup.is_enabled()
    assert 'launch.pyw' not in startup.command(True)
    assert startup.command(True).endswith('WallsPet.exe" --startup') or startup.command(True).endswith('WallsPet.exe --startup')
    startup.set_enabled(False)
    assert registry.values == {'OtherApp': 'leave this alone'}


def test_frozen_hook_reinstall_preserves_unrelated_commands(monkeypatch, tmp_path):
    monkeypatch.setattr(sys, 'frozen', True, raising=False)
    monkeypatch.setattr(sys, 'executable', str(tmp_path / 'Install with spaces' / 'WallsPet.exe'))
    installer = HookInstaller(tmp_path)
    path = installer.paths['codex']
    path.parent.mkdir()
    unrelated = {'matcher': '*', 'hooks': [{'type': 'command', 'command': 'other-tool --hook'}]}
    path.write_text(json.dumps({'hooks': {'PreToolUse': [unrelated]}}))
    installer.install('codex')
    installer.install('codex')
    entries = json.loads(path.read_text())['hooks']['PreToolUse']
    assert entries[0] == unrelated
    assert len(entries) == 2
    command = entries[1]['hooks'][0]['command']
    assert 'WallsPet.exe' in command and '"--hook" "codex" "PreToolUse"' in command
    assert 'hook_script.py' not in command
    assert installer.status()['codex']['installed']
    installer.uninstall('codex')
    assert json.loads(path.read_text())['hooks']['PreToolUse'] == [unrelated]
    assert not installer.status()['codex']['installed']
