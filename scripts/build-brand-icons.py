#!/usr/bin/env python3
"""Build the app's raster icons from the official icon (apps/web/public/brand/icon.svg).

Outputs (committed; re-run after changing icon.svg):
  apps/web/app/icon.png          192x192  (Next.js <link rel="icon">; enough for any tab or home screen)
  apps/web/app/apple-icon.png    180x180  (Next.js <link rel="apple-touch-icon">), on white:
                                 iOS fills transparency with black
  apps/web/app/favicon.ico       16, 32, 48

The OG image draws the outlined full logo SVG itself (app/opengraph-image.tsx), so it needs
no raster icon. docs/brand/wordmark-light.png is for the README only and is never shipped.

    python3 -m venv /tmp/brandenv && /tmp/brandenv/bin/pip install cairosvg pillow
    /tmp/brandenv/bin/python -I scripts/build-brand-icons.py

(cairosvg needs the system Cairo library, present on most Linux desktops and via Homebrew.)
"""
from io import BytesIO
from pathlib import Path

import cairosvg
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / "apps/web/public/brand/icon.svg"
APP = ROOT / "apps/web/app"
MASTER = 1024  # render once, large, then downsample: crisper small sizes than rendering each


def main() -> None:
    png = cairosvg.svg2png(url=str(SOURCE), output_width=MASTER, output_height=MASTER)
    src = Image.open(BytesIO(png)).convert("RGBA")
    assert src.size == (MASTER, MASTER), f"expected {MASTER}x{MASTER}, got {src.size}"

    def resized(size: int) -> Image.Image:
        return src.resize((size, size), Image.Resampling.LANCZOS)

    resized(192).save(APP / "icon.png", optimize=True)

    apple = Image.new("RGBA", (180, 180), (255, 255, 255, 255))
    apple.alpha_composite(resized(180))
    apple.convert("RGB").save(APP / "apple-icon.png", optimize=True)

    src.save(APP / "favicon.ico", sizes=[(16, 16), (32, 32), (48, 48)])

    for path in (APP / "icon.png", APP / "apple-icon.png", APP / "favicon.ico"):
        print(f"{path.relative_to(ROOT)}: {path.stat().st_size} bytes")


if __name__ == "__main__":
    main()
