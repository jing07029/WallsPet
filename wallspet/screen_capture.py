"""Capture the full monitor containing the pet using Qt's logical coordinates."""
from __future__ import annotations

from PIL import Image
from PySide6.QtCore import QThread
from PySide6.QtGui import QGuiApplication, QImage

from wallspet.contracts import ScreenWorkArea
from wallspet.physics import active_work_area


def select_pet_screen(screens, x, y, width, height):
    """Select by the character's center, independently of transparent margins."""
    screens = list(screens)
    areas = []
    for index, screen in enumerate(screens):
        geometry = screen.geometry()
        areas.append(ScreenWorkArea(index, geometry.x(), geometry.y(),
                                    geometry.width(), geometry.height(), screen.devicePixelRatio()))
    area = active_work_area(x, y, width, height, areas)
    if area is None:
        raise RuntimeError("没有可用的显示器，无法截图")
    return screens[area.index]


def capture_pet_monitor(x, y, width, height):
    """Return native-resolution PIL pixels; this function runs on the GUI thread."""
    app = QGuiApplication.instance()
    if app is None or QThread.currentThread() != app.thread():
        raise RuntimeError("显示器截图必须在桌面主线程执行")
    screen = select_pet_screen(app.screens(), x, y, width, height)
    # Qt handles negative origins and mixed DPI. grabWindow(0) with no crop
    # captures this screen's full geometry, including the taskbar.
    pixmap = screen.grabWindow(0)
    if pixmap.isNull():
        raise RuntimeError("无法读取桌宠所在屏幕，请确认桌面会话和截图权限")
    image = pixmap.toImage().convertToFormat(QImage.Format_RGBA8888)
    return Image.frombytes("RGBA", (image.width(), image.height()), bytes(image.constBits()),
                           "raw", "RGBA", image.bytesPerLine(), 1)
