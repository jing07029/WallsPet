"""Monitor selection and native pixel dimensions, using generated screen images."""
from io import BytesIO
import os

os.environ.setdefault("QT_QPA_PLATFORM", "offscreen")
import pytest
from PIL import Image
from PySide6.QtCore import QRect
from PySide6.QtGui import QColor, QGuiApplication, QImage, QPixmap
from PySide6.QtWidgets import QApplication

from wallspet.screen_capture import capture_pet_monitor, select_pet_screen
from wallspet.ai.screen import capture_screen_jpeg


class Screen:
    def __init__(self, geometry, dpr, pixels, color):
        self.rect, self.dpr, self.pixels, self.color = geometry, dpr, pixels, color
        self.grabs = []
    def geometry(self): return self.rect
    def devicePixelRatio(self): return self.dpr
    def grabWindow(self, *args):
        self.grabs.append(args)
        image = QImage(*self.pixels, QImage.Format_RGBA8888)
        image.fill(QColor(self.color))
        pixmap = QPixmap.fromImage(image)
        pixmap.setDevicePixelRatio(self.dpr)
        return pixmap


@pytest.fixture
def screens():
    return [Screen(QRect(0,0,1707,1024),1.5,(2560,1536),'red'),
            Screen(QRect(-2560,-232,2560,1440),1.,(2560,1440),'blue')]


@pytest.fixture
def app():
    return QApplication.instance() or QApplication([])


@pytest.mark.parametrize("x,y,index", [
    (600,300,0), (-1800,400,1), (-2500,-220,1),
    (-200,1050,1), (-100,300,0), (-130,300,1), (3000,300,0),
])
def test_monitor_is_selected_by_pet_center_and_nearest_valid_screen(screens,x,y,index):
    assert select_pet_screen(screens,x,y,220,185) is screens[index]


def test_no_screens_reports_failure():
    with pytest.raises(RuntimeError,match="显示器"):
        select_pet_screen([],0,0,100,100)


@pytest.mark.parametrize("index,position,size,pixel", [
    (0,(600,300),(1280,768),(255,0,0)),
    (1,(-1800,-150),(1280,720),(0,0,255)),
])
def test_capture_reads_only_selected_monitor_at_native_dpi(app,screens,monkeypatch,tmp_path,index,position,size,pixel):
    monkeypatch.setattr(QGuiApplication,"screens",staticmethod(lambda:screens))
    monkeypatch.setattr("wallspet.ai.screen.ImageGrab.grab",lambda **kw:pytest.fail("must not fall back to primary"))
    image = capture_pet_monitor(*position,160,185)
    assert image.size == screens[index].pixels
    data,path = capture_screen_jpeg(image=image,save_dir=tmp_path)
    assert path.read_bytes() == data
    with Image.open(BytesIO(data)) as encoded:
        assert encoded.size == size
        assert all(abs(a-b)<=2 for a,b in zip(encoded.getpixel((50,50)),pixel))
    assert screens[index].grabs == [(0,)]
    assert screens[1-index].grabs == []


def test_worker_cannot_directly_access_gui_capture(app):
    from concurrent.futures import ThreadPoolExecutor
    with ThreadPoolExecutor(max_workers=1) as pool:
        result=pool.submit(capture_pet_monitor,0,0,100,100)
        with pytest.raises(RuntimeError,match="主线程"):
            result.result()


def test_unavailable_selected_screen_does_not_capture_another(app,screens,monkeypatch):
    monkeypatch.setattr(QGuiApplication,"screens",staticmethod(lambda:screens))
    screens[1].grabWindow=lambda *args: QPixmap()
    with pytest.raises(RuntimeError,match="所在屏幕"):
        capture_pet_monitor(-1800,300,160,185)
    assert screens[0].grabs == []
