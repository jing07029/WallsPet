# Build with: python -m PyInstaller packaging/WallsPet.spec
from pathlib import Path

ROOT = Path(SPECPATH).parent
a = Analysis(
    [str(ROOT / "launch.pyw")],
    pathex=[str(ROOT)],
    binaries=[],
    datas=[(str(ROOT / "assets"), "assets"),
           (str(ROOT / "wallspet" / "qml"), "wallspet/qml")],
    hiddenimports=["PySide6.QtQuickControls2"],
    hookspath=[],
    hooksconfig={},
    runtime_hooks=[],
    excludes=["PyQt5", "PyQt6", "PySide2", "tkinter", "numpy", "scipy", "pandas",
              "matplotlib", "IPython", "notebook", "torch", "tensorflow"],
    noarchive=False,
    optimize=1,
)
# The generic QML hook collects unused optional modules as well. Omit
# GPL-only Timeline / VirtualKeyboard: WallsPet does not import either.
def included(entry):
    path = entry[0].replace("\\", "/").lower()
    return not ("quicktimeline" in path or "/qtquick/timeline/" in path
                or "/qtquick/virtualkeyboard/" in path)

a.binaries = [entry for entry in a.binaries if included(entry)]
a.datas = [entry for entry in a.datas if included(entry)]
pyz = PYZ(a.pure)
exe = EXE(
    pyz, a.scripts, [],
    exclude_binaries=True,
    name="WallsPet",
    debug=False,
    bootloader_ignore_signals=False,
    strip=False,
    upx=False,
    console=False,
    icon=str(ROOT / "assets" / "AppIcon.ico"),
    version=str(ROOT / "packaging" / "version_info.txt"),
)
coll = COLLECT(exe, a.binaries, a.datas, strip=False, upx=False, name="WallsPet")
