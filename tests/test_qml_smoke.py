"""Headless integration checks for the real bridge and all three QtQuick windows."""
from __future__ import annotations

import json
import os
os.environ.setdefault("QT_QPA_PLATFORM", "offscreen")

from pathlib import Path
import threading

import pytest
from PySide6.QtCore import Q_ARG, QMetaObject, QTimer, QUrl
from PySide6.QtQml import QQmlApplicationEngine
from PySide6.QtQuickControls2 import QQuickStyle
from PySide6.QtWidgets import QApplication
import shiboken6

from wallspet.bridge import PetBridge
from wallspet.config import ConfigStore, WindowSettings
from wallspet.contracts import (
    AgentSessionCard, ChatMessage, DualQuotaSnapshot, MonitorSnapshot,
    DockSide, QuotaBar, QuotaProviderSnapshot, ScreenWorkArea,
)
from wallspet.monitor.installer import HookInstaller


@pytest.fixture(scope="module")
def app():
    QQuickStyle.setStyle("Basic")
    application = QApplication.instance() or QApplication([])
    application.setQuitOnLastWindowClosed(False)
    return application


@pytest.fixture
def scene(app, tmp_path, monkeypatch):
    # Read hook state only inside this test's isolated home; never alter real hooks.
    monkeypatch.setattr("wallspet.bridge.HookInstaller", lambda: HookInstaller(tmp_path / "home"))
    workers_before = {t.ident for t in threading.enumerate() if t.name.startswith("wallspet")}
    bridge = PetBridge(data_dir=tmp_path, state_dir=tmp_path / "state", enable_timers=False)
    engine = QQmlApplicationEngine()
    warnings = []
    engine.warnings.connect(lambda messages: warnings.extend(m.toString() for m in messages))
    engine.rootContext().setContextProperty("petBridge", bridge)
    try:
        qml_dir = Path(__file__).resolve().parents[1] / "wallspet" / "qml"
        for name in ("PetWindow.qml", "QuotaPopupWindow.qml", "ConsoleWindow.qml"):
            path = qml_dir / name
            assert path.is_file(), f"Required QML window missing: {path}"
            engine.load(QUrl.fromLocalFile(str(path)))
        app.processEvents()
        assert not warnings, "\n".join(warnings)
        assert len(engine.rootObjects()) == 3
        yield bridge, engine, warnings
    finally:
        for window in engine.rootObjects():
            window.hide()
        bridge.shutdown()
        # Keep the bridge alive until every QML binding has been destroyed.
        shiboken6.delete(engine)
        app.processEvents()
        timers_stopped = not any(timer.isActive() for timer in bridge.findChildren(QTimer))
        shiboken6.delete(bridge)
        assert not warnings, "\n".join(warnings)
        assert timers_stopped
        assert {t.ident for t in threading.enumerate() if t.name.startswith("wallspet")} == workers_before


def open_tab(window, index):
    assert QMetaObject.invokeMethod(window, "openTab", Q_ARG("QVariant", index))
    assert window.property("activeTab") == max(0, min(5, index))


def test_three_windows_and_console_navigation(app, scene):
    bridge, engine, warnings = scene
    pet, popup, console = engine.rootObjects()
    assert pet.isVisible()
    assert not popup.isVisible()
    assert not console.isVisible()
    assert console.title() == "WallsPet · Gemini 娘控制台"
    assert (console.width(), console.height()) == (980, 680)
    assert (console.minimumWidth(), console.minimumHeight()) == (820, 560)
    console.show()
    for index in (0, 1, 2, 3, 4, 5, -1, 99):
        open_tab(console, index)
        app.processEvents()
    console.resize(820, 560)
    app.processEvents()
    console.close()
    app.processEvents()
    assert not console.isVisible()
    assert pet.isVisible()
    assert not warnings


def test_bridge_slots_end_to_end(app, scene):
    bridge, engine, warnings = scene
    console = engine.rootObjects()[2]
    bridge.patPet()
    assert bridge.bubbleVisible and bridge.bubbleText
    bridge.pokePet(1.0)
    assert bridge.bubbleVisible
    original_style = bridge.styleMode
    bridge.toggleStyleMode()
    assert bridge.styleMode != original_style
    bridge.toggleSleep()
    assert bridge.sleeping
    bridge.toggleSleep()
    assert not bridge.sleeping

    assert bridge.memory_store.git_enabled, bridge.memory_store.last_git_error
    previous_hashes = {entry["hash"] for entry in bridge.memoryGitLog}
    assert bridge.savePartnerMemory("# Partner\n\nSmoke test companion memory.\n")
    assert "Smoke test companion memory" in bridge.partnerMemory
    assert bridge.memoryGitLog[0]["hash"] not in previous_hashes
    assert bridge.memoryGitLog[0]["message"] == "Update partner profile"
    assert bridge.saveTopicMemory("smoke-topic", "Remember the starlight console")
    assert "topics/smoke-topic.md" in bridge.memoryFiles
    assert "starlight" in bridge.readMemoryFile("topics/smoke-topic.md")
    assert bridge.searchMemory("starlight")[0]["path"] == "topics/smoke-topic.md"

    assert bridge.addReminder("Stretch and drink water", 5.0, "", False)
    reminder = next(r for r in bridge.reminders if r["message"] == "Stretch and drink water")
    assert not reminder["daily"] and reminder["due_at"] > reminder["created_at"]
    assert bridge.cancelReminder(reminder["id"])
    assert not any(r["id"] == reminder["id"] for r in bridge.reminders)
    assert bridge.addReminder("Daily break", 0.0, "23:59", True)
    daily = next(r for r in bridge.reminders if r["daily"])
    assert daily["daily_hhmm"] == "23:59"
    assert bridge.cancelReminder(daily["id"])

    bridge.updateConfig({"ai": {"active_provider": "gpt", "user_name": "星星"},
                         "window": {"scale": 1.25, "roaming_enabled": False},
                         "quota": {"show_merged_hud": True}})
    assert bridge.activeAIProvider == "gpt"
    assert bridge.petScale == 1.25
    assert bridge.configDict["ai"]["user_name"] == "星星"
    assert not bridge.configDict["window"]["roaming_enabled"]
    assert bridge.config_store.load().ai.user_name == "星星"
    requested = []
    bridge.consoleRequested.connect(requested.append)
    bridge.consoleRequested.connect(lambda idx: open_tab(console, idx))
    bridge.openConsole(2)
    assert requested == [2]
    assert console.property("activeTab") == 2
    app.processEvents()
    assert not warnings


def test_populated_models_render_without_warnings(app, scene):
    bridge, engine, warnings = scene
    console = engine.rootObjects()[2]
    bridge.chat_engine.history.extend([
        ChatMessage("user", "看看今天的任务吧", 1700000000, "gemini", "gemini-2.5-flash"),
        ChatMessage("assistant", "一起完成喵 ✦", 1700000001, "gpt", "gpt-4o-mini"),
    ])
    bridge.chatChanged.emit()
    # Use real contract snapshots to exercise all quota tiers and session delegates.
    bars = [QuotaBar("gemini", label, pct, pct / 100, level, reset_text="30 分钟")
            for label, pct, level in (("Flash", 80, "ok"), ("Pro", 25, "mid"), ("Vision", 5, "low"))]
    bridge._on_quota_ready(DualQuotaSnapshot(
        gemini=QuotaProviderSnapshot("gemini", True, "live", bars=bars),
        gpt=QuotaProviderSnapshot("gpt", True, "stale", bars=[
            QuotaBar("gpt", "5小时", 75, 0.75, "ok"),
            QuotaBar("gpt", "本周", 20, 0.2, "mid"),
        ], note="缓存数据", error="离线测试"),
    ))
    bridge._monitor_snapshot = MonitorSnapshot(sessions=[
        AgentSessionCard("smoke-session", "gpt", "codex", "writing", "edit", "编写控制台", tool_count=3)
    ])
    bridge.monitorChanged.emit()
    assert bridge.addReminder("测试列表", 10.0, "", False)
    bridge.usage_ledger.record("gemini", "gemini-2.5-flash", 120, 80)
    bridge.usage_ledger.record("gpt", "gpt-4o-mini", 240, 160)
    bridge.refreshUsage()
    assert bridge.usageSummary["requests"] == 2
    assert set(bridge.usageSummary["by_provider"]) == {"gemini", "gpt"}
    console.show()
    for style in ("standard", "chibi"):
        bridge.updateConfig({"window": {"style_mode": style}})
        for index in range(6):
            open_tab(console, index)
            app.processEvents()
    assert not warnings


def test_application_entrypoint_and_tray(app, tmp_path, monkeypatch):
    from PySide6.QtCore import QObject, Signal
    from PySide6.QtWidgets import QSystemTrayIcon
    from wallspet import main

    monkeypatch.setattr("wallspet.bridge.HookInstaller", lambda: HookInstaller(tmp_path / "home"))
    bridge = PetBridge(data_dir=tmp_path, state_dir=tmp_path / "state", enable_timers=False)
    monkeypatch.setattr(main, "PetBridge", lambda: bridge)
    monkeypatch.setattr(main, "resolve_data_dir", lambda: tmp_path)
    shutdowns, quota_requests, failures, notifications, warnings = [], [], [], [], []
    original_shutdown = bridge.shutdown

    def shutdown():
        shutdowns.append(True)
        original_shutdown()

    monkeypatch.setattr(bridge, "shutdown", shutdown)
    monkeypatch.setattr(bridge, "refreshQuota", quota_requests.append)
    real_engine = QQmlApplicationEngine
    engines, trays = [], []

    def create_engine():
        engine = real_engine()
        engine.warnings.connect(lambda messages: warnings.extend(m.toString() for m in messages))
        engines.append(engine)
        return engine

    class Tray(QObject):
        activated = Signal(object)
        ActivationReason = QSystemTrayIcon.ActivationReason
        MessageIcon = QSystemTrayIcon.MessageIcon

        def __init__(self, icon, parent):
            super().__init__(parent)
            self.shown = False
            trays.append(self)

        def setToolTip(self, text):
            self.tooltip = text

        def setContextMenu(self, menu):
            self.menu = menu

        def show(self):
            self.shown = True

        def hide(self):
            self.shown = False

        def showMessage(self, title, message, *args):
            notifications.append((title, message))

    monkeypatch.setattr(main, "QQmlApplicationEngine", create_engine)
    monkeypatch.setattr(main, "QSystemTrayIcon", Tray)

    def exercise_running_app():
        try:
            assert not app.quitOnLastWindowClosed()
            assert len(engines[0].rootObjects()) == 3
            pet, popup, console = engines[0].rootObjects()
            assert bridge._pet_hwnd != 0
            tray = trays[0]
            assert tray.shown
            actions = tray.menu.actions()
            assert [a.text() for a in actions] == [
                "显示桌宠", "查看双额度 (Gemini + GPT)", "打开控制台", "切换 Q版↔标准", "刷新双额度", "复位位置", "退出"
            ]
            bridge.openConsole(2)
            assert console.isVisible() and console.property("activeTab") == 2
            console.close()
            assert not console.isVisible()
            actions[1].trigger()
            app.processEvents()
            assert popup.isVisible() and bridge.quotaPopupVisible
            bridge.hideQuotaPopup()
            app.processEvents()
            assert not popup.isVisible()
            assert quota_requests == [""]
            quota_requests.clear()
            actions[2].trigger()
            assert console.isVisible() and console.property("activeTab") == 0
            style = bridge.styleMode
            actions[3].trigger()
            assert bridge.styleMode != style
            actions[4].trigger()
            assert quota_requests == [""]
            bridge.trayNotifyRequested.emit("Reminder", "Take a break")
            assert notifications == [("Reminder", "Take a break")]
            assert pet.isVisible()
            actions[6].trigger()
        except BaseException as exc:
            failures.append(exc)
        finally:
            app.quit()

    QTimer.singleShot(0, exercise_running_app)
    assert main.run_app([]) == 0
    assert not failures, failures
    assert not warnings, "\n".join(warnings)
    assert shutdowns == [True]
    assert not trays[0].shown
    assert not any(timer.isActive() for timer in bridge.findChildren(QTimer))
    shiboken6.delete(bridge)


UNEQUAL_MONITOR_AREAS = [
    ScreenWorkArea(0, 0, 0, 1707, 1019, 1.5),
    ScreenWorkArea(1, -2560, -232, 2560, 1392, 1.0),
]


@pytest.fixture
def unequal_monitor_bridge(app, tmp_path, monkeypatch):
    monkeypatch.setattr("wallspet.bridge.HookInstaller", lambda: HookInstaller(tmp_path / "home"))
    bridge = PetBridge(data_dir=tmp_path, state_dir=tmp_path / "state", enable_timers=False)
    bridge._work_areas = list(UNEQUAL_MONITOR_AREAS)
    try:
        yield bridge
    finally:
        bridge.shutdown()
        shiboken6.delete(bridge)


def test_nameplate_removed_and_legacy_config_loads(tmp_path):
    assert not hasattr(PetBridge, "showNameplate")
    assert "show_nameplate" not in WindowSettings.__dataclass_fields__
    (tmp_path / "config.json").write_text(json.dumps({
        "window": {"show_nameplate": True, "pet_name": "Legacy companion", "scale": 1.25},
        "ai": {"user_name": "Legacy user"},
    }), encoding="utf-8")
    loaded = ConfigStore(tmp_path).load()
    assert loaded.window.pet_name == "Legacy companion"
    assert loaded.window.scale == 1.25
    assert loaded.ai.user_name == "Legacy user"
    assert "show_nameplate" not in loaded.to_dict()["window"]


@pytest.mark.parametrize("pet_x,pet_y,side,screen,direction", [
    pytest.param(1548, 834, DockSide.NONE, 0, "above", id="taskbar-bottom-right"),
    pytest.param(0, 0, DockSide.NONE, 0, "below", id="top-left"),
    pytest.param(-2560, 400, DockSide.LEFT, 1, "right", id="left-dock"),
    pytest.param(1548, 400, DockSide.RIGHT, 0, "left", id="right-dock"),
    pytest.param(-2550, 975, DockSide.NONE, 1, None, id="secondary-bottom-left"),
])
def test_quota_popup_stays_inside_active_monitor(
    unequal_monitor_bridge, pet_x, pet_y, side, screen, direction,
):
    bridge = unequal_monitor_bridge
    bridge.physics.x, bridge.physics.y = pet_x, pet_y
    bridge._docked_side = side
    width, height = 344, 180
    x, y = bridge.compute_quota_popup_pos(width, height)
    area = bridge._work_areas[screen]
    assert area.left < x < x + width < area.right
    assert area.top < y < y + height < area.bottom
    if direction == "above":
        assert y + height <= pet_y
    elif direction == "below":
        assert y >= pet_y + bridge.physics.height
    # Docked pets peek out from the edge; the popup clears their body center.
    elif direction == "right":
        assert x > pet_x + bridge.physics.width / 2
    elif direction == "left":
        assert x + width < pet_x + bridge.physics.width / 2


def test_quota_popup_slots_update_properties(app, scene, monkeypatch):
    bridge, engine, warnings = scene
    bridge._work_areas = list(UNEQUAL_MONITOR_AREAS)
    popup = engine.rootObjects()[1]
    refreshes, changes = [], []
    monkeypatch.setattr(bridge, "refreshQuota", refreshes.append)
    bridge.quotaPopupChanged.connect(lambda: changes.append(
        (bridge.quotaPopupVisible, bridge.quotaPopupX, bridge.quotaPopupY)
    ))
    bridge.physics.x, bridge.physics.y = 1548, 834
    assert not bridge.quotaPopupVisible
    bridge.toggleQuotaPopup(popup.width(), popup.height())
    app.processEvents()
    assert bridge.quotaPopupVisible and popup.isVisible()
    assert refreshes == [""]
    initial = (bridge.quotaPopupX, bridge.quotaPopupY)
    assert initial == bridge.compute_quota_popup_pos(popup.width(), popup.height())
    assert (popup.x(), popup.y()) == initial

    bridge.physics.x, bridge.physics.y = -2560, 400
    bridge._docked_side = DockSide.LEFT
    bridge.repositionQuotaPopup(popup.width(), popup.height())
    app.processEvents()
    moved = (bridge.quotaPopupX, bridge.quotaPopupY)
    assert moved != initial
    assert moved == bridge.compute_quota_popup_pos(popup.width(), popup.height())
    assert (popup.x(), popup.y()) == moved
    assert bridge.quotaPopupVisible
    count = len(changes)
    bridge.repositionQuotaPopup(popup.width(), popup.height())
    assert len(changes) == count

    bridge.hideQuotaPopup()
    app.processEvents()
    assert not bridge.quotaPopupVisible and not popup.isVisible()
    assert (bridge.quotaPopupX, bridge.quotaPopupY) == moved
    count = len(changes)
    bridge.hideQuotaPopup()
    assert len(changes) == count
    bridge.toggleQuotaPopup(popup.width(), popup.height())
    assert bridge.quotaPopupVisible
    bridge.toggleQuotaPopup(popup.width(), popup.height())
    app.processEvents()
    assert not bridge.quotaPopupVisible and not popup.isVisible()
    assert refreshes == ["", ""]
    assert changes and not warnings


def test_quota_popup_native_close_and_reopen(app, scene, monkeypatch):
    bridge, engine, warnings = scene
    popup = engine.rootObjects()[1]
    monkeypatch.setattr(bridge, "refreshQuota", lambda provider: None)
    for _ in range(3):
        bridge.showQuotaPopup(popup.width(), popup.height())
        app.processEvents()
        assert popup.isVisible() and bridge.quotaPopupVisible
        popup.close()
        app.processEvents()
        assert not popup.isVisible() and not bridge.quotaPopupVisible
    assert not warnings


def test_quota_popup_closes_after_early_focus_loss(app, scene, monkeypatch):
    from PySide6.QtTest import QTest

    bridge, engine, warnings = scene
    popup, console = engine.rootObjects()[1:]
    monkeypatch.setattr(bridge, "refreshQuota", lambda provider: None)
    bridge.showQuotaPopup(popup.width(), popup.height())
    app.processEvents()
    assert popup.isVisible()
    # Another window takes focus before the popup's opening guard expires.
    console.show()
    console.requestActivate()
    app.processEvents()
    assert not popup.isActive()
    QTest.qWait(320)
    assert not popup.isVisible() and not bridge.quotaPopupVisible
    assert not warnings


def test_body_double_click_opens_quota_popup(app, scene, monkeypatch):
    from PySide6.QtCore import QPoint, Qt
    from PySide6.QtTest import QTest

    bridge, engine, warnings = scene
    pet, popup, _ = engine.rootObjects()
    refreshes = []
    monkeypatch.setattr(bridge, "refreshQuota", refreshes.append)
    point = QPoint(round(bridge.marginSide + bridge.bodyWidth / 2 - pet.property("contentLeft")),
                   round(bridge.marginTop + bridge.bodyHeight / 2 - pet.property("contentTop")))
    QTest.mouseDClick(pet, Qt.LeftButton, pos=point)
    QTest.mouseRelease(pet, Qt.LeftButton, pos=point)
    app.processEvents()
    assert popup.isVisible() and bridge.quotaPopupVisible
    assert refreshes == [""]
    assert not pet.property("quickInputOpen")
    assert not bridge.physics.dragging
    assert not warnings


def test_drag_keeps_input_when_dpi_transition_drops_hover(app, scene):
    from PySide6.QtCore import Qt

    bridge, engine, warnings = scene
    pet = engine.rootObjects()[0]
    bridge.setInteractiveHit(False)
    app.processEvents()
    assert bridge.clickThroughActive
    assert pet.flags() & Qt.WindowTransparentForInput
    bridge.beginDrag(300, 300)
    for _ in range(3):
        # Window migration may generate a hover-leave event while grabbed.
        bridge.setInteractiveHit(False)
        app.processEvents()
        assert not bridge.clickThroughActive
        assert not (pet.flags() & Qt.WindowTransparentForInput)
    bridge.endDrag(300, 300)
    bridge.setInteractiveHit(False)
    app.processEvents()
    assert bridge.clickThroughActive
    assert pet.flags() & Qt.WindowTransparentForInput
    assert not warnings


def test_pet_opacity_is_rendered_inside_scene_not_native_window(app, scene):
    from PySide6.QtTest import QTest

    bridge, engine, warnings = scene
    pet = engine.rootObjects()[0]
    bridge.updateConfig({"window": {"opacity": 0.4}})
    app.processEvents()
    QTest.qWait(200)
    assert pet.opacity() == 1.0
    surface = pet.contentItem().childItems()[0]
    assert surface.opacity() == pytest.approx(0.4)
    bridge._yield_active = True
    bridge.visualChanged.emit()
    QTest.qWait(200)
    assert pet.opacity() == 1.0
    assert surface.opacity() == pytest.approx(0.25)
    assert not warnings


def test_drag_samples_cursor_even_when_qml_move_events_pause(app, scene, monkeypatch):
    from PySide6.QtCore import QPoint

    bridge, engine, warnings = scene
    x, y = bridge.physics.x, bridge.physics.y
    bridge.beginDrag(x + 10, y + 10)
    # Register a sentinel only after beginDrag has captured its pointer offset.
    bridge._pet_hwnd = 1
    monkeypatch.setattr("wallspet.bridge.QCursor.pos", lambda: QPoint(round(x + 110), round(y + 10)))
    monkeypatch.setattr(bridge, "_sync_win32_pointer_state", lambda: None)
    bridge._last_tick_mono -= .016
    bridge._on_frame_tick()
    assert bridge.physics.x > x
    assert bridge.physics.dragging
    bridge._pet_hwnd = 0
    assert not warnings


@pytest.mark.parametrize("factor", [2 / 3, 1.5])
def test_native_dpi_resize_does_not_shrink_pet_content(app, scene, factor):
    bridge, engine, warnings = scene
    pet = engine.rootObjects()[0]
    desired_width = round(pet.property("contentRight") - pet.property("contentLeft"))
    desired_height = round(pet.property("contentBottom") - pet.property("contentTop"))
    # Windows may deliver its DPI-suggested native resize after QML bindings
    # have evaluated, while none of their layout dependencies changed.
    pet.resize(round(desired_width * factor), round(desired_height * factor))
    for _ in range(4):
        app.processEvents()
    assert (pet.width(), pet.height()) == (desired_width, desired_height)
    assert not warnings


@pytest.mark.parametrize("text_scale,reply", [
    (1.0, "收到啦，今天也一起完成任务吧。"),
    (1.6, "这是持续增长的多行回复。" * 35),
])
def test_quick_input_and_reply_do_not_overlap(app, scene, text_scale, reply):
    from PySide6.QtCore import QObject, QRectF
    from PySide6.QtTest import QTest

    bridge, engine, warnings = scene
    pet = engine.rootObjects()[0]
    bubble = pet.findChild(QObject, "speechBubble")
    field = pet.findChild(QObject, "quickChatInput")
    assert bubble is not None and field is not None
    bridge._work_areas = list(UNEQUAL_MONITOR_AREAS)
    bridge._on_chat_delta(reply)
    pet.setProperty("quickInputOpen", True)
    QTest.qWait(220)
    checked = 0
    for style in ("chibi", "standard"):
        bridge.updateConfig({"window": {"style_mode": style, "text_scale": text_scale}})
        for area in bridge._work_areas:
            positions = [
                (area.left, area.top),
                (area.right-bridge.bodyWidth, area.top),
                (area.left, area.bottom-bridge.bodyHeight),
                (area.right-bridge.bodyWidth, area.bottom-bridge.bodyHeight),
                (area.left+area.width/2, area.top+area.height/2),
            ]
            for x, y in positions:
                bridge.physics.x, bridge.physics.y = x, y
                bridge.windowGeometryChanged.emit()
                for _ in range(4):
                    app.processEvents()
                assert bubble.isVisible() and field.isVisible()
                # Both items share the same layout parent. Include their dark
                # border halos so the rendered surfaces keep a visible gap.
                br = QRectF(bubble.x(), bubble.y(), bubble.width(), bubble.height()).adjusted(-3,-3,3,3)
                fr = QRectF(field.x(), field.y(), field.width(), field.height()).adjusted(-3,-3,3,3)
                assert not br.intersects(fr), (style, area.index, x, y, br, fr)
                for item in (bubble, field):
                    local = item.mapRectToScene(item.boundingRect())
                    global_rect = local.translated(pet.x(), pet.y())
                    assert global_rect.left() >= area.left-1
                    assert global_rect.right() <= area.right+1
                    assert global_rect.top() >= area.top-1
                    assert global_rect.bottom() <= area.bottom+1
                checked += 1
    assert checked == 20
    pet.setProperty("quickInputOpen", False)
    app.processEvents()
    assert bubble.isVisible() and bridge.bubbleText == reply
    assert not field.isVisible()
    assert not warnings


def test_startup_switch_applies_immediately_and_reports_failure(app, scene):
    from PySide6.QtCore import QObject, QPoint, Qt
    from PySide6.QtTest import QTest

    class Startup:
        supported = True
        enabled = False
        denied = False
        def is_enabled(self): return self.enabled
        def set_enabled(self, enabled):
            if self.denied: raise PermissionError("Startup permission denied")
            self.enabled = enabled

    bridge, engine, warnings = scene
    startup = Startup()
    bridge.startup_manager = startup
    bridge.refreshStartupStatus()
    console = engine.rootObjects()[2]
    console.show()
    open_tab(console, 5)
    app.processEvents()
    checkbox = console.findChild(QObject, "startupSwitch")
    assert checkbox is not None

    def click():
        pos = checkbox.mapToScene(checkbox.boundingRect().center())
        QTest.mouseClick(console, Qt.LeftButton, pos=QPoint(round(pos.x()), round(pos.y())))
        app.processEvents()

    click()
    assert startup.enabled and bridge.startupEnabled
    assert checkbox.property("checked")
    click()
    assert not startup.enabled and not bridge.startupEnabled
    assert not checkbox.property("checked")
    startup.denied = True
    click()
    assert not startup.enabled and not checkbox.property("checked")
    assert "permission denied" in bridge.startupError
    assert not warnings


@pytest.mark.parametrize("x,color", [(600, (255,0,0)), (-1800, (0,0,255))])
def test_manual_attachment_uses_current_pet_monitor(app, scene, monkeypatch, x, color):
    from io import BytesIO
    from PIL import Image

    bridge, engine, warnings = scene
    captures = []
    def grab(px, py, width, height):
        captures.append((px, py, width, height))
        return Image.new("RGB", (2560,1440), "red" if px >= 0 else "blue")
    monkeypatch.setattr("wallspet.bridge.capture_pet_monitor", grab)
    bridge.physics.x, bridge.physics.y = x, 300
    path = bridge.captureScreenshotForChat()
    assert path.startswith("file:")
    assert captures == [(x,300,bridge.physics.width,bridge.physics.height)]
    with Image.open(BytesIO(bridge._attached_screenshot_bytes)) as image:
        assert all(abs(a-b)<=2 for a,b in zip(image.getpixel((20,20)),color))
    bridge.clearAttachedScreenshot()
    assert bridge._attached_screenshot_bytes is None
    assert not warnings


def test_ai_screenshot_is_captured_on_gui_thread(app, scene, monkeypatch, tmp_path):
    from concurrent.futures import ThreadPoolExecutor
    from io import BytesIO
    import time
    from PIL import Image
    from PySide6.QtCore import QThread
    from PySide6.QtTest import QTest
    from wallspet.ai.tools import ToolExecutor

    bridge, engine, warnings = scene
    captures = []
    def grab(x, y, width, height):
        assert QThread.currentThread() == app.thread()
        captures.append((x,y))
        return Image.new("RGB", (160,100), "blue")
    monkeypatch.setattr("wallspet.bridge.capture_pet_monitor", grab)
    monkeypatch.setattr("wallspet.ai.tools.capture_screen_jpeg", lambda **kw: pytest.fail("must use pet capture provider"))
    bridge.physics.x, bridge.physics.y = -2000, -150
    executor = ToolExecutor(bridge.memory_store, bridge.reminder_store, bridge.config.ai,
                            screenshot_dir=tmp_path, screenshot_capture=bridge.chat_engine.screenshot_capture)
    with ThreadPoolExecutor(max_workers=1) as pool:
        result = pool.submit(executor.execute,"capture_screen",{"reason":"mock screen test"})
        deadline = time.monotonic()+3
        while not result.done() and time.monotonic()<deadline:
            QTest.qWait(10)
        assert json.loads(result.result(timeout=.1))["ok"]
    assert captures == [(-2000,-150)]
    images = executor.drain_images()
    with Image.open(BytesIO(images[0][0])) as image:
        assert image.getpixel((20,20))[2] >= 253
    assert images[0][1].is_file()
    assert not warnings


def test_manual_roam_under_low_quota_and_disabled_auto_roam(app, scene, monkeypatch):
    from wallspet.contracts import PetState
    bridge, engine, warnings = scene
    bridge.updateConfig({"window": {"roaming_enabled": False}})
    bridge._work_areas = [ScreenWorkArea(0,0,0,1000,700,1)]
    bridge.physics.x, bridge.physics.y = 200,700-bridge.bodyHeight
    bridge._quota_snapshot = DualQuotaSnapshot(any_low=True)
    bridge._override_state = None
    monkeypatch.setattr("wallspet.bridge.random.uniform", lambda lo,hi: 650.)
    bridge.triggerRoam()
    assert bridge._effective_state(bridge._last_activity_ts) == PetState.TIRED
    for _ in range(60):
        bridge._last_tick_mono -= 1/60
        bridge._on_frame_tick()
    assert bridge.walking
    assert bridge.physics.x > 240
    assert not bridge.config.window.roaming_enabled
    assert not warnings


@pytest.mark.parametrize("style", ["chibi", "standard"])
@pytest.mark.parametrize("direction", [-1, 1])
def test_walking_art_faces_actual_movement(app, scene, style, direction):
    from PySide6.QtCore import QObject

    bridge, engine, warnings = scene
    pet = engine.rootObjects()[0]
    bridge.updateConfig({"window": {"style_mode": style, "roaming_enabled": False}})
    bridge._work_areas = [ScreenWorkArea(0,0,0,1600,900,1)]
    bridge._quota_snapshot = DualQuotaSnapshot(any_low=True)
    bridge._override_state = None
    bridge.physics.x, bridge.physics.y = 800,900-bridge.bodyHeight
    bridge.physics.walk.set_target(800+direction*300)
    for _ in range(60):
        bridge._last_tick_mono -= 1/60
        bridge._on_frame_tick()
    app.processEvents()
    assert bridge.walking
    assert (bridge.physics.x-800)*direction > 40
    assert bridge.facingSign == direction
    scale = pet.findChild(QObject, "spriteScale")
    assert scale is not None
    # Both bundled walking rigs face LEFT in their original pixels. Moving
    # right must mirror them; moving left must preserve their orientation.
    assert scale.property("xScale") * (-direction) > 0
    assert not warnings
