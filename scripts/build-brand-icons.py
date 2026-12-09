#!/usr/bin/env python3
"""Build the app's icons from the brand source image (docs/brand/icon-1024.png).

Outputs (committed; re-run after changing the source):
  apps/web/app/icon.png          192x192  (Next.js <link rel="icon">; enough for any tab or home screen)
  apps/web/app/apple-icon.png    180x180  (Next.js <link rel="apple-touch-icon">), on white:
                                 iOS fills transparency with black
  apps/web/app/favicon.ico       16, 32, 48
  apps/web/assets/brand/og-icon.png  144x144 for the OG image (read at build time,
                                 not served from public/)

The wordmark (docs/brand/wordmark-*.png) is for the README only and is never
shipped to the browser.

Usage: python3 scripts/build-brand-icons.py
"""
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / "docs/brand/icon-1024.png"
APP = ROOT / "apps/web/app"
ASSETS = ROOT / "apps/web/assets/brand"


def resized(img: Image.Image, size: int) -> Image.Image:
    return img.resize((size, size), Image.Resampling.LANCZOS)


def main() -> None:
    src = Image.open(SOURCE).convert("RGBA")
    assert src.size == (1024, 1024), f"expected 1024x1024, got {src.size}"

    resized(src, 192).save(APP / "icon.png", optimize=True)

    apple = Image.new("RGBA", (180, 180), (255, 255, 255, 255))
    small = resized(src, 180)
    apple.alpha_composite(small)
    apple.convert("RGB").save(APP / "apple-icon.png", optimize=True)

    src.save(APP / "favicon.ico", sizes=[(16, 16), (32, 32), (48, 48)])

    ASSETS.mkdir(parents=True, exist_ok=True)
    resized(src, 144).save(ASSETS / "og-icon.png", optimize=True)

    for path in (APP / "icon.png", APP / "apple-icon.png", APP / "favicon.ico", ASSETS / "og-icon.png"):
        print(f"{path.relative_to(ROOT)}: {path.stat().st_size} bytes")


if __name__ == "__main__":
    main()
