#!/usr/bin/env python3
"""Build the OG image's fonts (Plus Jakarta Sans, SIL Open Font License 1.1).

Not run by the build: its output is committed. The OG image (apps/web/app/opengraph-image.tsx)
is drawn by next/og, which needs TTF files (not the app's WOFF2) for every weight it uses:
400 for the subline, 800 for the headline and pill. The logo itself is the outlined SVG.

    python3 -m venv /tmp/ftenv && /tmp/ftenv/bin/pip install fonttools
    /tmp/ftenv/bin/python -I scripts/build-og-fonts.py <PlusJakartaSans[wght].ttf> <OFL.txt>

Both inputs come from github.com/google/fonts (ofl/plusjakartasans/). Plus Jakarta Sans has
no Reserved Font Name, so the variable font is instanced at 400 and 800 and subset to
printable ASCII (all the OG image writes).

Output (read at build time only, never served to browsers):
  apps/web/assets/brand/PlusJakartaSans-Regular.ttf
  apps/web/assets/brand/PlusJakartaSans-ExtraBold.ttf
  apps/web/assets/brand/OFL.txt
"""

import shutil
import sys
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "apps/web/assets/brand"
WEIGHTS = {"Regular": 400, "ExtraBold": 800}


def main() -> None:
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    source, licence = Path(sys.argv[1]), Path(sys.argv[2])
    OUT.mkdir(parents=True, exist_ok=True)
    for name, weight in WEIGHTS.items():
        font = instancer.instantiateVariableFont(TTFont(source), {"wght": weight})
        options = subset.Options()
        options.layout_features = ["kern", "liga"]
        options.name_IDs = ["*"]
        options.notdef_outline = True
        sub = subset.Subsetter(options)
        sub.populate(unicodes=range(0x20, 0x7F))
        sub.subset(font)
        path = OUT / f"PlusJakartaSans-{name}.ttf"
        font.save(path)
        print(f"{path.relative_to(ROOT)}: {path.stat().st_size} bytes")
    shutil.copyfile(licence, OUT / "OFL.txt")


if __name__ == "__main__":
    main()
