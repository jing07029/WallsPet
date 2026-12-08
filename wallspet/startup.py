"""Current-user Windows startup registration and reusable launch shortcuts."""
from __future__ import annotations

import os
from pathlib import Path
import subprocess
import sys

if os.name == "nt":
    import winreg
else:
    winreg = None

RUN_KEY = r"Software\Microsoft\Windows\CurrentVersion\Run"
RUN_NAME = "WallsPet"


class StartupManager:
    def __init__(self, root=None, executable=None, registry=None):
        self.root = Path(root) if root is not None else Path(__file__).resolve().parent.parent
        executable = Path(executable or sys.executable)
        windowless = executable.with_name("pythonw.exe")
        self.executable = windowless if windowless.is_file() else executable
        self.registry = registry if registry is not None else winreg

    @property
    def supported(self):
        return self.registry is not None

    def command(self, startup=False):
        args = [str(self.executable), str(self.root / "launch.pyw")]
        if startup:
            args.append("--startup")
        return subprocess.list2cmdline(args)

    def is_enabled(self):
        if not self.supported:
            return False
        try:
            with self.registry.OpenKey(self.registry.HKEY_CURRENT_USER, RUN_KEY) as key:
                value, _ = self.registry.QueryValueEx(key, RUN_NAME)
            return value == self.command(startup=True)
        except FileNotFoundError:
            return False

    def set_enabled(self, enabled):
        if not self.supported:
            raise OSError("开机自启目前仅支持 Windows")
        if enabled:
            if not self.executable.is_file() or not (self.root / "launch.pyw").is_file():
                raise FileNotFoundError("启动入口或 Python 环境不存在，请重新运行 setup_windows.py")
            command = self.command(startup=True)
            if len(command) > 260:
                raise OSError("启动路径过长，请将项目移到较短的目录")
            with self.registry.CreateKeyEx(self.registry.HKEY_CURRENT_USER, RUN_KEY,
                                           0, self.registry.KEY_SET_VALUE) as key:
                self.registry.SetValueEx(key, RUN_NAME, 0, self.registry.REG_SZ, command)
        else:
            try:
                with self.registry.OpenKey(self.registry.HKEY_CURRENT_USER, RUN_KEY,
                                           0, self.registry.KEY_SET_VALUE) as key:
                    self.registry.DeleteValue(key, RUN_NAME)
            except FileNotFoundError:
                pass

    def create_shortcut(self, destination=None):
        """Create a shortcut at the selected path, or on the redirected Desktop."""
        if os.name != "nt":
            raise OSError("桌面快捷方式目前仅支持 Windows")
        env = os.environ.copy()
        env.update({"WALLSPET_LINK_PATH": str(destination or ""),
                    "WALLSPET_LINK_TARGET": str(self.executable),
                    "WALLSPET_LINK_ARGS": subprocess.list2cmdline([str(self.root / "launch.pyw")]),
                    "WALLSPET_LINK_ROOT": str(self.root),
                    "WALLSPET_LINK_ICON": str(self.root / "assets" / "AppIcon.ico")})
        # Paths travel as environment data, never as interpolated PowerShell code.
        script = '''$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.UTF8Encoding]::new()
$path = $env:WALLSPET_LINK_PATH
if (-not $path) { $path = Join-Path ([Environment]::GetFolderPath('Desktop')) 'WallsPet.lnk' }
$shell = New-Object -ComObject WScript.Shell
$link = $shell.CreateShortcut($path)
$link.TargetPath = $env:WALLSPET_LINK_TARGET
$link.Arguments = $env:WALLSPET_LINK_ARGS
$link.WorkingDirectory = $env:WALLSPET_LINK_ROOT
$link.IconLocation = $env:WALLSPET_LINK_ICON + ',0'
$link.Description = 'WallsPet - Gemini desktop companion'
$link.WindowStyle = 1
$link.Save()
[Console]::WriteLine($path)
'''
        powershell = Path(os.environ.get("SystemRoot", r"C:\Windows")) / "System32/WindowsPowerShell/v1.0/powershell.exe"
        result = subprocess.run([str(powershell), "-NoProfile", "-NonInteractive", "-Command", script],
                                env=env, capture_output=True, text=True, encoding="utf-8",
                                errors="replace", timeout=20,
                                creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0), check=True)
        path = Path(result.stdout.strip())
        if not path.is_file():
            raise OSError("快捷方式创建失败")
        return path
