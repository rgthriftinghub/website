"""Location of uploaded media files.

Uploads must never live inside a folder that a deployment replaces. On the
server they sit in a persistent folder (UPLOADS_DIR, or backend/uploads which
is a symlink to it), and deployments only swap backend/app.
"""
from pathlib import Path

from app.core.config import get_settings

settings = get_settings()

_DEFAULT_UPLOADS_DIR = Path(__file__).resolve().parents[2] / "uploads"

UPLOADS_DIR = Path(settings.uploads_dir).expanduser() if settings.uploads_dir else _DEFAULT_UPLOADS_DIR
PRODUCT_MEDIA_DIR = UPLOADS_DIR / "products"
