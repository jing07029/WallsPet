"""Select the Windows renderer before constructing any Qt Quick windows."""
from __future__ import annotations

import os


def configure_rendering() -> None:
    """Avoid D3D mixed-DPI transparent swapchain stalls; honor explicit overrides.

    OpenGL retains GPU acceleration. QT_QUICK_BACKEND=software is available as
    a compatibility fallback for machines with problematic graphics drivers.
    """
    if os.name == "nt" and not os.environ.get("QT_QUICK_BACKEND"):
        os.environ.setdefault("QSG_RHI_BACKEND", "opengl")
