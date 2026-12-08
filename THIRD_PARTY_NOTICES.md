# Third-party notices

WallsPet's Windows package includes dynamically linked Python / Qt components and Python libraries. Their licenses remain in effect; copies supplied by their distributions are included in `licenses/`, and exact bundled versions are listed in `BUILD-INFO.json`.

| Component | Upstream / license information |
| --- | --- |
| Python | https://www.python.org/ — Python Software Foundation license and included notices |
| PySide6 / shiboken6 / Qt | https://www.qt.io/qt-for-python — LGPLv3 / GPLv3 / commercial options; this distribution uses the LGPL-eligible Essentials modules, dynamically linked |
| Pillow | https://python-pillow.github.io/ — HPND / MIT-CMU style license in the distribution |
| HTTPX / HTTPCore | https://www.python-httpx.org/ — BSD-3-Clause |
| AnyIO / h11 / idna / sniffio / typing_extensions | See their included distribution license files |
| certifi | https://certifiio.readthedocs.io/ — Mozilla Public License 2.0 |

Qt / PySide source and license information are available at https://code.qt.io/pyside/ and https://code.qt.io/qt/. No changes are made to their source code. Qt is provided as separate libraries in `_internal`, rather than statically linked into WallsPet. Keep the matching libraries and license notices when redistributing.

Character art has separate **CC BY-NC-SA 4.0** terms. Its sources and creator attribution are documented in `ATTRIBUTION.md`; the Qt and Python library licenses do not replace the artwork license.

The unmodified corresponding sources for the bundled Qt 6.9.2 and PySide 6.9.2 libraries are available free of charge from the upstream release servers:

- Qt: https://download.qt.io/archive/qt/6.9/6.9.2/submodules/ (qtbase, qtdeclarative, qtsvg, qtimageformats)
- PySide / shiboken: https://download.qt.io/official_releases/QtForPython/pyside6/PySide6-6.9.2-src/
- Exact upstream license texts and third-party attribution: `licenses/upstream/Qt-PySide-6.9.2-NOTICES.txt` in the portable package.

You may replace the separately linked LGPL libraries with compatible modified versions, and reverse engineer this application for debugging those modifications, as permitted by LGPLv3. WallsPet imposes no additional restriction on those rights. Unused Qt Quick Timeline and Virtual Keyboard modules are excluded from this package.
