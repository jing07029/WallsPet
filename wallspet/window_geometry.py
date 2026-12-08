"""Keep the pet's native geometry consistent with its logical QML layout."""
from __future__ import annotations

from PySide6.QtCore import QEvent, QObject, QRect, QTimer


class PetWindowGeometry(QObject):
    """Apply each frame's complete rectangle after DPI/window-manager events.

    QWindow geometry can change without invalidating a QML size binding when
    Windows applies WM_DPICHANGED's suggested rectangle. Keep layout intent in
    a separate QML property, and restore it after Qt finishes processing events.
    """

    def __init__(self, window):
        super().__init__(window)
        self.window = window
        self._applying = False
        self._repaint = False
        self._timer = QTimer(self)
        self._timer.setSingleShot(True)
        self._timer.timeout.connect(self.sync)
        window.installEventFilter(self)
        window.screenChanged.connect(self._screen_changed)
        window.requestedGeometryChanged.connect(self.schedule)
        self.sync()

    def schedule(self):
        if not self._applying:
            self._timer.start(0)

    def _screen_changed(self, screen):
        self._repaint = True
        self.schedule()

    def eventFilter(self, watched, event):
        if watched is self.window and event.type() in (
            QEvent.Type.Resize, QEvent.Type.Move, QEvent.Type.Show,
            QEvent.Type.ScreenChangeInternal, QEvent.Type.DevicePixelRatioChange,
        ):
            if event.type() in (QEvent.Type.Show, QEvent.Type.ScreenChangeInternal,
                                QEvent.Type.DevicePixelRatioChange):
                self._repaint = True
            self.schedule()
        return False

    def sync(self):
        requested = self.window.property("requestedGeometry")
        if requested is None or not requested.isValid():
            return
        rect = QRect(round(requested.x()), round(requested.y()),
                     max(1, round(requested.width())), max(1, round(requested.height())))
        changed = self.window.geometry() != rect
        self._applying = True
        try:
            if changed:
                # Updating x, y, width, height separately can reuse a stale size
                # halfway through a monitor transition. Apply one logical rect.
                self.window.setGeometry(rect)
            if changed or self._repaint:
                self._repaint = False
                self.window.update()
        finally:
            self._applying = False

    def stop(self):
        self._timer.stop()
