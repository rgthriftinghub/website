"""Write compressed copies of existing product photos into a separate folder.

Usage (on the server, from /var/www/backend):
    ./venv/bin/python scripts/optimize_existing_media.py SOURCE_DIR TARGET_DIR

SOURCE_DIR is only ever read. For each photo larger than 300 KB a resized copy
with the same file name is written to TARGET_DIR, but only when it is smaller.
nginx serves TARGET_DIR first and falls back to the original, so the originals
stay untouched and deleting TARGET_DIR undoes everything.
"""
from __future__ import annotations

import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.core.images import optimize_image  # noqa: E402

MIN_BYTES = 300 * 1024


def main(source: Path, target: Path) -> int:
    if source.resolve() == target.resolve():
        print("TARGET_DIR must differ from SOURCE_DIR.")
        return 2
    target.mkdir(parents=True, exist_ok=True)
    before = after = done = 0
    for path in sorted(source.iterdir()):
        if not path.is_file() or path.stat().st_size < MIN_BYTES:
            continue
        out = target / path.name
        if out.exists():
            continue
        original = path.read_bytes()
        try:
            smaller, _ = optimize_image(original, path.suffix)
        except ValueError:
            print(f"skip (unreadable): {path.name}")
            continue
        if len(smaller) >= len(original):
            continue
        tmp = out.with_suffix(out.suffix + ".tmp")
        tmp.write_bytes(smaller)
        os.chmod(tmp, 0o644)
        tmp.replace(out)
        before += len(original)
        after += len(smaller)
        done += 1
        print(f"{path.name}: {len(original) // 1024} KB -> {len(smaller) // 1024} KB")
    print(f"Optimized {done} photos: {before / 1048576:.1f} MB -> {after / 1048576:.1f} MB")
    return 0


if __name__ == "__main__":
    if len(sys.argv) != 3:
        print(__doc__)
        sys.exit(2)
    sys.exit(main(Path(sys.argv[1]), Path(sys.argv[2])))
