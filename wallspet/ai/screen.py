"""Read-only screenshot encoding. This module never controls input devices."""

from __future__ import annotations

import base64
from datetime import datetime
from io import BytesIO
from pathlib import Path
from typing import Optional

from PIL import Image, ImageGrab


def capture_screen_jpeg(max_width: int = 1280, max_height: int = 800,
                        quality: int = 80, save_dir: Path | None = None,
                        *, image: Image.Image | None = None) -> tuple[bytes, Optional[Path]]:
    if max_width <= 0 or max_height <= 0 or not 1 <= quality <= 100:
        raise ValueError("截图尺寸必须为正，JPEG 质量范围为 1–100")
    try:
        image = (image if image is not None else ImageGrab.grab(all_screens=False)).convert("RGB")
        image.thumbnail((max_width, max_height), Image.Resampling.LANCZOS)
        output = BytesIO()
        image.save(output, format="JPEG", quality=quality)
        content = output.getvalue()
    except Exception as exc:
        raise RuntimeError("无法读取屏幕，请确认桌面会话可用并已授予截图权限。") from exc
    saved_path = None
    if save_dir is not None:
        folder = Path(save_dir)
        folder.mkdir(parents=True, exist_ok=True)
        saved_path = folder / f"screen-{datetime.now():%Y%m%d-%H%M%S-%f}.jpg"
        saved_path.write_bytes(content)
    return content, saved_path


def encode_image_base64(image_bytes: bytes, mime: str = "image/jpeg") -> tuple[str, str]:
    if mime not in {"image/jpeg", "image/png"}:
        raise ValueError("仅支持 PNG 和 JPEG 图像")
    return base64.b64encode(image_bytes).decode("ascii"), mime
