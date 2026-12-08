"""Merge-only hook installation with bounded backup retention."""

from datetime import datetime
import json
import os
from pathlib import Path
import shlex
import shutil
import sys
import tempfile

from .hook_script import EVENTS


class HookInstaller:
    def __init__(self, home_dir: Path | None = None):
        self.home_dir = Path(home_dir) if home_dir is not None else Path.home()
        self.paths = {
            "codex": self.home_dir / ".codex" / "hooks.json",
            "antigravity": self.home_dir / ".gemini" / "antigravity" / "hooks.json",
            "gemini-cli": self.home_dir / ".gemini" / "settings.json",
        }

    @staticmethod
    def _script_path() -> Path:
        return Path(__file__).with_name("hook_script.py").resolve()

    @classmethod
    def _owned(cls, entry):
        if not isinstance(entry, dict):
            return False
        command = entry.get("command", "")
        if not isinstance(command, str) or not command.strip():
            return False
        try:
            tokens = shlex.split(command, posix=True)
        except ValueError:
            tokens = command.split()
        expected = cls._script_path().as_posix().lower()
        if (tokens and Path(tokens[0].replace("\\", "/")).name.lower() == "wallspet.exe"
                and "--hook" in tokens):
            return True
        for tok in tokens:
            norm = tok.strip('"').strip("'").replace("\\", "/").lower()
            if norm == expected or norm.endswith("/wallspet/monitor/hook_script.py"):
                return True
        return False

    @classmethod
    def _strip(cls, value):
        if isinstance(value, list):
            return [cls._strip(item) for item in value
                    if not cls._owned(item) and not (
                        isinstance(item, dict) and isinstance(item.get("hooks"), list)
                        and item["hooks"] and not cls._strip(item["hooks"]))]
        if isinstance(value, dict):
            return {key: cls._strip(item) for key, item in value.items()}
        return value

    @staticmethod
    def _read(path):
        if not path.exists():
            return {}
        data = json.loads(path.read_text(encoding="utf-8-sig"))
        if not isinstance(data, dict) or not isinstance(data.get("hooks", {}), dict):
            raise ValueError("Hook config must be a JSON object with a hooks object")
        return data

    def _write(self, path, data):
        path.parent.mkdir(parents=True, exist_ok=True)
        if path.exists():
            stamp = datetime.now().strftime("%Y%m%d-%H%M%S")
            backup = path.with_name(path.name + ".bak-wallspet-" + stamp)
            # Distinct backups even for multiple installs in the same second.
            suffix = 0
            while backup.exists():
                suffix += 1
                backup = path.with_name(path.name + ".bak-wallspet-" + stamp + "-" + str(suffix))
            shutil.copy2(path, backup)
            backups = sorted(path.parent.glob(path.name + ".bak-wallspet-*"),
                             key=lambda p: (p.stat().st_mtime_ns, p.name), reverse=True)
            for old in backups[3:]:
                old.unlink()
        fd, name = tempfile.mkstemp(prefix=path.name, suffix=".tmp", dir=path.parent)
        try:
            with os.fdopen(fd, "w", encoding="utf-8") as stream:
                json.dump(data, stream, ensure_ascii=False, indent=2)
                stream.write("\n")
            os.replace(name, path)
        finally:
            if os.path.exists(name):
                os.unlink(name)

    def install(self, target):
        path = self.paths[target]
        data = self._read(path)
        hooks = self._strip(data.get("hooks", {}))
        script = Path(__file__).with_name("hook_script.py").resolve().as_posix()
        python = Path(sys.executable).as_posix()
        for event in EVENTS:
            parts = ([python, "--hook", target, event] if getattr(sys, "frozen", False)
                     else [python, script, target, event])
            command = (" ".join('"' + part + '"' for part in parts) if os.name == "nt"
                       else shlex.join(parts))
            entries = hooks.setdefault(event, [])
            if not isinstance(entries, list):
                raise ValueError("Hook event entries must be arrays")
            entries.append({"matcher": "*", "hooks": [{"type": "command", "command": command}]})
        data["hooks"] = hooks
        self._write(path, data)
        return path

    def uninstall(self, target):
        path = self.paths[target]
        if path.exists():
            data = self._read(path)
            if "hooks" in data:
                data["hooks"] = self._strip(data["hooks"])
            self._write(path, data)
        return path

    def status(self):
        def contains(value):
            if isinstance(value, dict):
                return self._owned(value) or any(contains(v) for v in value.values())
            return isinstance(value, list) and any(contains(v) for v in value)
        result = {}
        for target, path in self.paths.items():
            try:
                installed = contains(self._read(path).get("hooks", {}))
            except (OSError, ValueError):
                installed = False
            result[target] = dict(installed=installed, available=path.parent.exists(), path=str(path))
        return result


MonitorHookInstaller = HookInstaller
