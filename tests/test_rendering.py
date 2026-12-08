"""Startup rendering choice must precede creation of native windows."""
import os

import pytest

from wallspet.rendering import configure_rendering


@pytest.mark.skipif(os.name != "nt", reason="Windows backend selection")
def test_windows_default_uses_opengl(monkeypatch):
    monkeypatch.delenv("QT_QUICK_BACKEND", raising=False)
    monkeypatch.delenv("QSG_RHI_BACKEND", raising=False)
    configure_rendering()
    assert os.environ["QSG_RHI_BACKEND"] == "opengl"


@pytest.mark.parametrize("backend", ["d3d11", "vulkan", "opengl"])
def test_explicit_backend_is_preserved(monkeypatch, backend):
    monkeypatch.delenv("QT_QUICK_BACKEND", raising=False)
    monkeypatch.setenv("QSG_RHI_BACKEND", backend)
    configure_rendering()
    assert os.environ["QSG_RHI_BACKEND"] == backend


def test_software_fallback_is_preserved(monkeypatch):
    monkeypatch.delenv("QSG_RHI_BACKEND", raising=False)
    monkeypatch.setenv("QT_QUICK_BACKEND", "software")
    configure_rendering()
    assert "QSG_RHI_BACKEND" not in os.environ
