"""Windows desktop integration helpers for WallsPet (click-through, topmost, multi-monitor, fullscreen)."""

from __future__ import annotations

import os
from typing import Optional

from wallspet.contracts import ScreenWorkArea

if os.name == "nt":
    import ctypes
    from ctypes import wintypes

    _user32 = ctypes.WinDLL("user32", use_last_error=True)
    _HWND_TOPMOST = wintypes.HWND(-1)
    _HWND_NOTOPMOST = wintypes.HWND(-2)
    _SWP_NOSIZE = 0x0001
    _SWP_NOMOVE = 0x0002
    _SWP_NOACTIVATE = 0x0010
    _VK_CONTROL = 0x11
    _MONITOR_DEFAULTTONEAREST = 2

    class _RECT(ctypes.Structure):
        _fields_ = [
            ("left", wintypes.LONG),
            ("top", wintypes.LONG),
            ("right", wintypes.LONG),
            ("bottom", wintypes.LONG),
        ]

    class _MONITORINFO(ctypes.Structure):
        _fields_ = [
            ("cbSize", wintypes.DWORD),
            ("rcMonitor", _RECT),
            ("rcWork", _RECT),
            ("dwFlags", wintypes.DWORD),
        ]

    # Explicit 64-bit safe ctypes signatures so HWND/HMONITOR handles are never truncated
    _user32.SetWindowPos.argtypes = [
        wintypes.HWND,
        wintypes.HWND,
        ctypes.c_int,
        ctypes.c_int,
        ctypes.c_int,
        ctypes.c_int,
        wintypes.UINT,
    ]
    _user32.SetWindowPos.restype = wintypes.BOOL
    _user32.GetAsyncKeyState.argtypes = [ctypes.c_int]
    _user32.GetAsyncKeyState.restype = ctypes.c_short
    _user32.GetCursorPos.argtypes = [ctypes.POINTER(wintypes.POINT)]
    _user32.GetCursorPos.restype = wintypes.BOOL
    _user32.GetForegroundWindow.argtypes = []
    _user32.GetForegroundWindow.restype = wintypes.HWND
    _user32.GetClassNameW.argtypes = [wintypes.HWND, wintypes.LPWSTR, ctypes.c_int]
    _user32.GetClassNameW.restype = ctypes.c_int
    _user32.GetWindowRect.argtypes = [wintypes.HWND, ctypes.POINTER(_RECT)]
    _user32.GetWindowRect.restype = wintypes.BOOL
    _user32.MonitorFromWindow.argtypes = [wintypes.HWND, wintypes.DWORD]
    _user32.MonitorFromWindow.restype = wintypes.HMONITOR
    _user32.GetMonitorInfoW.argtypes = [wintypes.HMONITOR, ctypes.POINTER(_MONITORINFO)]
    _user32.GetMonitorInfoW.restype = wintypes.BOOL
else:
    _user32 = None


def set_window_topmost(hwnd: int, topmost: bool) -> bool:
    """Reinforce Windows HWND_TOPMOST / HWND_NOTOPMOST without activating the window."""
    if os.name != "nt" or _user32 is None or not hwnd:
        return False
    try:
        handle = wintypes.HWND(int(hwnd))
        target = _HWND_TOPMOST if topmost else _HWND_NOTOPMOST
        return bool(
            _user32.SetWindowPos(
                handle,
                target,
                0,
                0,
                0,
                0,
                _SWP_NOMOVE | _SWP_NOSIZE | _SWP_NOACTIVATE,
            )
        )
    except Exception:
        return False


def is_ctrl_pressed() -> bool:
    """Return True when the Ctrl modifier key is currently held (for temporary click-through yield)."""
    if os.name != "nt" or _user32 is None:
        return False
    try:
        return bool(_user32.GetAsyncKeyState(_VK_CONTROL) & 0x8000)
    except Exception:
        return False


def get_cursor_screen_pos() -> Optional[tuple[float, float]]:
    """Return current global mouse cursor coordinates in screen pixels, or None."""
    if os.name != "nt" or _user32 is None:
        return None
    try:
        pt = wintypes.POINT()
        if _user32.GetCursorPos(ctypes.byref(pt)):
            return (float(pt.x), float(pt.y))
    except Exception:
        pass
    return None


def is_foreground_fullscreen(ignore_hwnds: Optional[set[int]] = None) -> bool:
    """Return True if a non-shell foreground window covers its entire monitor."""
    if os.name != "nt" or _user32 is None:
        return False
    try:
        fg = _user32.GetForegroundWindow()
        if not fg:
            return False
        if ignore_hwnds and int(fg) in ignore_hwnds:
            return False
        cls_buf = ctypes.create_unicode_buffer(128)
        _user32.GetClassNameW(fg, cls_buf, 128)
        if cls_buf.value in ("Progman", "WorkerW", "Shell_TrayWnd", "Shell_SecondaryTrayWnd"):
            return False
        rect = _RECT()
        if not _user32.GetWindowRect(fg, ctypes.byref(rect)):
            return False
        mon = _user32.MonitorFromWindow(fg, _MONITOR_DEFAULTTONEAREST)
        if not mon:
            return False
        mi = _MONITORINFO()
        mi.cbSize = ctypes.sizeof(_MONITORINFO)
        if not _user32.GetMonitorInfoW(mon, ctypes.byref(mi)):
            return False
        mr = mi.rcMonitor
        tol = 2
        return (
            rect.left <= mr.left + tol
            and rect.top <= mr.top + tol
            and rect.right >= mr.right - tol
            and rect.bottom >= mr.bottom - tol
        )
    except Exception:
        return False


def qt_screens_to_work_areas() -> list[ScreenWorkArea]:
    """Query all Qt screens' available work areas cleanly (works across multi-monitor DPI)."""
    try:
        from PySide6.QtGui import QGuiApplication

        screens = QGuiApplication.screens()
        areas: list[ScreenWorkArea] = []
        for idx, scr in enumerate(screens):
            g = scr.availableGeometry()
            areas.append(
                ScreenWorkArea(
                    index=idx,
                    x=float(g.x()),
                    y=float(g.y()),
                    width=float(g.width()),
                    height=float(g.height()),
                    scale=float(scr.devicePixelRatio() or 1.0),
                )
            )
        if areas:
            return areas
    except Exception:
        pass
    return [ScreenWorkArea(index=0, x=0.0, y=0.0, width=1920.0, height=1040.0, scale=1.0)]
