"""Opt-in native Windows regression: python tests/native_cross_screen.py.

Runs the actual QML pet across all attached screens with isolated runtime data.
Unlike offscreen tests this exercises compositor surfaces and mixed-DPI moves.
"""
from __future__ import annotations

import json
import os
from pathlib import Path
import sys
import tempfile
import time

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from PySide6.QtCore import QTimer, QUrl, Qt
from PySide6.QtGui import QImage
from PySide6.QtQml import QQmlApplicationEngine
from PySide6.QtQuick import QQuickWindow
from PySide6.QtQuickControls2 import QQuickStyle
from PySide6.QtTest import QTest
from PySide6.QtWidgets import QApplication
import shiboken6

from wallspet.rendering import configure_rendering
import wallspet.bridge as bridge_module
from wallspet.monitor.installer import HookInstaller
from wallspet.contracts import PetState
from wallspet.physics import active_work_area


def run() -> None:
    configure_rendering()
    QQuickWindow.setDefaultAlphaBuffer(True)
    QQuickStyle.setStyle('Basic')
    app = QApplication([])
    app.setQuitOnLastWindowClosed(False)
    warnings, frame_times, switches, waits, coverages, slow_events = [], [], [], [], [], []
    with tempfile.TemporaryDirectory(prefix='wallspet-cross-screen-') as temp:
        data = Path(temp)
        bridge_module.HookInstaller = lambda: HookInstaller(data / 'home')
        bridge = bridge_module.PetBridge(data_dir=data, state_dir=data / 'state', enable_timers=False)
        engine = QQmlApplicationEngine()
        engine.warnings.connect(lambda messages: warnings.extend(m.toString() for m in messages))
        engine.rootContext().setContextProperty('petBridge', bridge)
        qml = Path(bridge_module.__file__).parent / 'qml' / 'PetWindow.qml'
        engine.load(QUrl.fromLocalFile(str(qml)))
        pet = engine.rootObjects()[0]
        pet.setTitle('WallsPet 跨屏渲染验收')
        bridge.registerPetWindowHandle(int(pet.winId()))
        pet.frameSwapped.connect(lambda: frame_times.append(time.perf_counter()))
        pet.screenChanged.connect(lambda screen: switches.append(screen.name()))
        areas = bridge._work_areas
        assert len(areas) >= 2, 'Native cross-screen test requires two monitors'
        baselines = {}
        geometry_checks = 0
        if os.name == 'nt':
            import ctypes
            from ctypes import wintypes
            user32 = ctypes.WinDLL('user32', use_last_error=True)
            user32.GetClientRect.argtypes = [wintypes.HWND, ctypes.POINTER(wintypes.RECT)]

        def assert_geometry():
            nonlocal geometry_checks
            desired = pet.property('requestedGeometry')
            assert abs(pet.width() - desired.width()) <= 1, ('logical width', pet.width(), desired.width())
            assert abs(pet.height() - desired.height()) <= 1, ('logical height', pet.height(), desired.height())
            if os.name == 'nt':
                client = wintypes.RECT()
                assert user32.GetClientRect(int(pet.winId()), ctypes.byref(client))
                assert abs(client.right - pet.width()*pet.devicePixelRatio()) <= 1, 'Native client width clipped'
                assert abs(client.bottom - pet.height()*pet.devicePixelRatio()) <= 1, 'Native client height clipped'
            geometry_checks += 1
        try:
            for mode in ('chibi', 'standard'):
                bridge.updateConfig({'window': {'style_mode': mode}})
                bridge.physics.dragging = True
                for iteration in range(6):
                    for area in areas:
                        bridge.physics.x = area.left + area.width * .55
                        bridge.physics.y = area.top + area.height * .45
                        bridge.windowGeometryChanged.emit()
                        # Simulate hover loss delivered by the window manager
                        # while moving a mouse-grabbed window to a new DPI.
                        bridge.setInteractiveHit(False)
                        assert not bridge.clickThroughActive
                        start = time.perf_counter()
                        QTest.qWait(80)
                        waits.append(time.perf_counter() - start)
                        if waits[-1] > .12:
                            slow_events.append({'phase': mode, 'iteration': iteration,
                                                'screen': area.index, 'ms': round(waits[-1]*1000, 2)})
                        assert_geometry()
                        image = pet.grabWindow().convertToFormat(QImage.Format_RGBA8888)
                        assert not image.isNull()
                        dpr = pet.devicePixelRatio()
                        x = round((bridge.marginSide - pet.property('contentLeft')) * dpr)
                        y = round((bridge.marginTop - pet.property('contentTop')) * dpr)
                        body = image.copy(x, y, round(bridge.bodyWidth*dpr), round(bridge.bodyHeight*dpr))
                        pixels = bytes(body.constBits())
                        opaque = sum(a > 128 for a in pixels[3::4])
                        key = (mode, area.index)
                        baselines.setdefault(key, opaque)
                        ratio = opaque / max(1, baselines[key])
                        coverages.append(ratio)
                        assert .97 <= ratio <= 1.03, (key, 'sprite alpha changed', ratio)
                        assert abs(dpr - area.scale) < .01, ('DPI did not migrate', dpr, area.scale)
            # Continuous motion through the shared seam, rather than endpoints only.
            x0 = areas[0].left + areas[0].width * .35
            x1 = areas[1].left + areas[1].width * .75
            shared_y = (max(a.top for a in areas) + min(a.bottom for a in areas) - bridge.bodyHeight) / 2
            for _ in range(4):
                for start_x, end_x in ((x0, x1), (x1, x0)):
                    for step in range(25):
                        bridge.physics.x = start_x + (end_x-start_x) * step / 24
                        bridge.physics.y = shared_y
                        bridge.windowGeometryChanged.emit()
                        start = time.perf_counter()
                        QTest.qWait(16)
                        waits.append(time.perf_counter() - start)
                        assert_geometry()
                        if waits[-1] > .08:
                            slow_events.append({'phase': 'continuous', 'ms': round(waits[-1]*1000, 2)})
            # Exercise the actual drag spring and projection around the top
            # and bottom height differences, in both directions. Do not force
            # a framebuffer grab during the path: it can hide stale surfaces.
            offset_paths = 0
            for mode in ('chibi', 'standard'):
                bridge.updateConfig({'window': {'style_mode': mode}})
                for src, dst in ((areas[0], areas[1]), (areas[1], areas[0])):
                    for edge in ('top', 'bottom'):
                        bw, bh = bridge.physics.width, bridge.physics.height
                        rightward = dst.left > src.left
                        sx = src.right-bw-8 if rightward else src.left+8
                        tx = dst.left+8 if rightward else dst.right-bw-8
                        sy = src.top+8 if edge == 'top' else src.bottom-bh-8
                        ty = dst.top+8 if edge == 'top' else dst.bottom-bh-8
                        bridge.physics.x, bridge.physics.y = sx, sy
                        bridge.physics.begin_drag(sx, sy)
                        for step in range(65):
                            fraction = step / 64
                            bridge.physics.drag_to(sx+(tx-sx)*fraction, sy+(ty-sy)*fraction)
                            for _ in range(2):
                                bridge.physics.step(1/60, PetState.IDLE, areas)
                            bridge.windowGeometryChanged.emit()
                            QTest.qWait(16)
                            assert_geometry()
                        for _ in range(90):
                            bridge.physics.step(1/60, PetState.IDLE, areas)
                        bridge.windowGeometryChanged.emit()
                        QTest.qWait(60)
                        assert_geometry()
                        current = active_work_area(bridge.physics.x, bridge.physics.y, bw, bh, areas)
                        assert current.index == dst.index, ('Drag did not reach target monitor', edge)
                        bridge.physics.dragging = False
                        offset_paths += 1
            report = {
                'platform': app.platformName(),
                'backend': str(pet.rendererInterface().graphicsApi()),
                'screen_dpi': [a.scale for a in areas],
                'screen_changes': len(switches),
                'native_geometry_checks': geometry_checks,
                'height_offset_drag_paths': offset_paths,
                'rendered_frames': len(frame_times),
                'max_event_wait_ms': round(max(waits) * 1000, 2),
                'p95_event_wait_ms': round(sorted(waits)[int(len(waits)*.95)] * 1000, 2),
                'min_sprite_alpha_ratio': round(min(coverages), 4),
                'warnings': warnings,
                'slow_events': slow_events,
            }
            print(json.dumps(report, ensure_ascii=False), flush=True)
            assert not warnings
            assert len(switches) >= 20
            assert max(waits) < .5, 'GUI stalled during native screen transition'
            if '--hold' in sys.argv:
                # Make this QA-only surface discoverable by desktop capture;
                # production Tool-window flags were exercised above.
                for child in pet.findChildren(bridge_module.QObject):
                    if child.metaObject().className() == 'QQmlTimer':
                        child.setProperty('running', False)
                pet.setFlags(Qt.Window | Qt.FramelessWindowHint | Qt.WindowStaysOnTopHint)
                pet.show()
                app.setQuitOnLastWindowClosed(True)
                QTimer.singleShot(90000, app.quit)
                app.exec()
        finally:
            bridge.shutdown()
            pet.hide()
            shiboken6.delete(engine)
            shiboken6.delete(bridge)


if __name__ == '__main__':
    run()
