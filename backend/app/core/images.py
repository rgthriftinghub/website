"""Shrink product photos before they are stored.

Phone photos arrive at 3-8 MB and 4000+ px. The storefront never shows them
wider than about 1200 px, so they are resized and re-compressed once at upload
time. A 3 MB photo usually ends up at 200-400 KB with no visible difference.
"""
from __future__ import annotations

import io

from PIL import Image, ImageOps

MAX_SIDE = 1600
JPEG_QUALITY = 82
WEBP_QUALITY = 80

# Refuse absurd pixel counts (decompression bombs) before decoding.
Image.MAX_IMAGE_PIXELS = 60_000_000

_FORMATS = {".jpg": "JPEG", ".jpeg": "JPEG", ".png": "PNG", ".webp": "WEBP"}


def optimize_image(content: bytes, extension: str, *, png_to_webp: bool = False) -> tuple[bytes, str]:
    """Return a resized, compressed copy and the file extension to store it under.

    The format follows `extension`, except that PNG photos become WebP when
    `png_to_webp` is set (PNG barely compresses photos; WebP is ~10x smaller).
    The original bytes and extension are returned unchanged if the result would
    not be smaller. Raises ValueError if the bytes are not a readable image.
    """
    extension = extension.lower()
    fmt = _FORMATS.get(extension)
    if fmt is None:
        return content, extension
    out_ext = extension
    if fmt == "PNG" and png_to_webp:
        fmt, out_ext = "WEBP", ".webp"
    try:
        with Image.open(io.BytesIO(content)) as source:
            source.load()
            image = ImageOps.exif_transpose(source)
    except Exception as exc:  # noqa: BLE001 - any decode failure means a bad upload
        raise ValueError("not a readable image") from exc

    image.thumbnail((MAX_SIDE, MAX_SIDE), Image.LANCZOS)

    out = io.BytesIO()
    if fmt == "JPEG":
        if image.mode not in ("RGB", "L"):
            image = image.convert("RGB")
        image.save(out, "JPEG", quality=JPEG_QUALITY, optimize=True, progressive=True)
    elif fmt == "WEBP":
        image.save(out, "WEBP", quality=WEBP_QUALITY, method=4)
    else:
        image.save(out, "PNG", optimize=True)

    result = out.getvalue()
    if len(result) < len(content):
        return result, out_ext
    return content, extension
