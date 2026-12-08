"""QtQuick application and system tray lifecycle for WallsPet."""
from __future__ import annotations

from pathlib import Path
import sys

from PySide6.QtCore import Q_ARG, QCoreApplication, QEvent, QMetaObject, QUrl
from PySide6.QtGui import QIcon
from PySide6.QtQml import QQmlApplicationEngine
from PySide6.QtQuick import QQuickWindow
from PySide6.QtQuickControls2 import QQuickStyle
from PySide6.QtWidgets import QApplication, QMenu, QSystemTrayIcon

from wallspet.bridge import PetBridge
from wallspet.rendering import configure_rendering
from wallspet.config import resolve_data_dir
from wallspet.single_instance import SingleInstance
from wallspet.runtime import resource_root


def run_app(argv=None) -> int:
    """Load the pet and console, retain the tray, and run the Qt event loop."""
    configure_rendering()
    QQuickWindow.setDefaultAlphaBuffer(True)
    QQuickStyle.setStyle("Basic")
    app = QApplication.instance()
    if app is None:
        app = QApplication(list(sys.argv if argv is None else argv))
    app.setApplicationName("WallsPet")
    app.setQuitOnLastWindowClosed(False)
    root = resource_root()
    icon_path = root / "assets" / "AppIcon.png"
    icon = QIcon(str(icon_path)) if icon_path.is_file() else QIcon()
    if not icon.isNull():
        app.setWindowIcon(icon)

    instance = SingleInstance(resolve_data_dir(), app)
    if not instance.acquire(activate="--startup" not in (sys.argv if argv is None else argv)):
        return 0
    try:
        return _run_windows(app, root, instance, icon)
    finally:
        instance.close()


def _run_windows(app, root, instance, icon) -> int:
    bridge = PetBridge()
    instance.activationRequested.connect(bridge.showPet)
    engine = QQmlApplicationEngine()
    engine.rootContext().setContextProperty("petBridge", bridge)
    tray = None
    stopped = False

    def shutdown():
        nonlocal stopped
        if not stopped:
            stopped = True
            bridge.shutdown()

    def quit_app():
        shutdown()
        app.quit()

    app.aboutToQuit.connect(shutdown)
    bridge.quitRequested.connect(quit_app)
    try:
        windows = []
        for name in ("PetWindow.qml", "QuotaPopupWindow.qml", "ConsoleWindow.qml"):
            before = len(engine.rootObjects())
            engine.load(QUrl.fromLocalFile(str(root / "wallspet" / "qml" / name)))
            if len(engine.rootObjects()) != before + 1:
                print(f"WallsPet: failed to load {name}", file=sys.stderr)
                return 1
            windows.append(engine.rootObjects()[-1])
        pet_window, quota_popup_window, console_window = windows
        bridge.registerPetWindowHandle(int(pet_window.winId()))

        def open_console(index=0):
            QMetaObject.invokeMethod(console_window, "openTab", Q_ARG("QVariant", int(index)))
            console_window.showNormal()
            console_window.raise_()
            console_window.requestActivate()

        bridge.consoleRequested.connect(open_console)
        menu = QMenu()
        for label, callback in (
            ("显示桌宠", bridge.showPet),
            ("查看双额度 (Gemini + GPT)", lambda: bridge.toggleQuotaPopup(344.0, 180.0)),
            ("打开控制台", lambda: open_console(0)),
            ("切换 Q版↔标准", bridge.toggleStyleMode),
            ("刷新双额度", lambda: bridge.refreshQuota("")),
            ("复位位置", bridge.resetPosition),
            ("退出", bridge.quitApp),
        ):
            action = menu.addAction(label)
            action.triggered.connect(lambda checked=False, fn=callback: fn())
        tray = QSystemTrayIcon(icon, app)
        tray.setToolTip("WallsPet · Gemini 娘")
        tray.setContextMenu(menu)
        tray.activated.connect(
            lambda reason: open_console(0)
            if reason == QSystemTrayIcon.ActivationReason.DoubleClick else None
        )
        bridge.trayNotifyRequested.connect(
            lambda title, message: tray.showMessage(
                title, message, QSystemTrayIcon.MessageIcon.Information, 5000
            )
        )
        tray.show()
        return app.exec()
    finally:
        if tray is not None:
            tray.hide()
        shutdown()
        # Destroy QML while its context object is still alive.
        for window in engine.rootObjects():
            window.hide()
        engine.deleteLater()
        QCoreApplication.sendPostedEvents(None, QEvent.Type.DeferredDelete)
        app.aboutToQuit.disconnect(shutdown)
