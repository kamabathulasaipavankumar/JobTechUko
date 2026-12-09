#!/usr/bin/env python3
"""Build the resume template fonts from upstream files (SIL Open Font License 1.1).

Not run by the build: its output is committed. Re-run it only to add or update a font.

    python3 -m venv /tmp/ftenv && /tmp/ftenv/bin/pip install fonttools brotli
    /tmp/ftenv/bin/python -I scripts/build-resume-fonts.py <download-dir>

<download-dir> holds the upstream files from github.com/google/fonts (ofl/<family>/),
named as in SOURCES below, plus each family's licence as <Family>-OFL.txt.

Output, per font:
  packages/templates/fonts/<slug>/   TTF files embedded in the PDF, plus OFL.txt
  apps/web/public/resume-fonts/<slug>/  the same glyphs for the browser preview, plus OFL.txt

How each font is derived:
  * No Reserved Font Name (Arimo, Inter, Source Serif 4, Tinos): variable fonts are
    instanced at the weights we use, then everything is subset to Latin (+ ₹, €, ™ …).
    The browser gets WOFF2 files made from the SAME subset TTFs, so the preview and the
    PDF use identical glyphs and advances.
  * Reserved Font Name (Carlito, Lato): an OFL "Modified Version" may not use that name,
    so these ship unmodified: the upstream TTFs, byte for byte, to the PDF and the browser.
"""

import shutil
import sys
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

ROOT = Path(__file__).resolve().parent.parent
PDF_OUT = ROOT / "packages/templates/fonts"
WEB_OUT = ROOT / "apps/web/public/resume-fonts"

# Latin, Latin-1, Latin Extended-A, common punctuation and symbols, the rupee sign.
UNICODES = (
    list(range(0x20, 0x7F))
    + list(range(0xA0, 0x180))
    + [0x0131, 0x02BB, 0x02BC, 0x02C6, 0x02DA, 0x02DC]
    + list(range(0x2000, 0x2070))
    + [0x20AC, 0x20B9, 0x2122, 0x2190, 0x2191, 0x2192, 0x2193, 0x2212, 0x2215, 0xFEFF, 0xFFFD]
)

# slug -> (licence file, [(output file, source file, instance location or None)], modify?)
SOURCES = {
    "arimo": ("Arimo-OFL.txt", [
        ("Arimo-Regular", "Arimo-VF.ttf", {"wght": 400}),
        ("Arimo-Italic", "Arimo-Italic-VF.ttf", {"wght": 400}),
        ("Arimo-SemiBold", "Arimo-VF.ttf", {"wght": 600}),
        ("Arimo-Bold", "Arimo-VF.ttf", {"wght": 700}),
    ], True),
    "inter": ("Inter-OFL.txt", [
        ("Inter-Regular", "Inter-VF.ttf", {"wght": 400, "opsz": 14}),
        ("Inter-Italic", "Inter-Italic-VF.ttf", {"wght": 400, "opsz": 14}),
        ("Inter-SemiBold", "Inter-VF.ttf", {"wght": 600, "opsz": 14}),
        ("Inter-Bold", "Inter-VF.ttf", {"wght": 700, "opsz": 14}),
    ], True),
    "source-serif-4": ("SourceSerif4-OFL.txt", [
        ("SourceSerif4-Regular", "SourceSerif4-VF.ttf", {"wght": 400, "opsz": 10}),
        ("SourceSerif4-Italic", "SourceSerif4-Italic-VF.ttf", {"wght": 400, "opsz": 10}),
        ("SourceSerif4-SemiBold", "SourceSerif4-VF.ttf", {"wght": 600, "opsz": 10}),
        ("SourceSerif4-Bold", "SourceSerif4-VF.ttf", {"wght": 700, "opsz": 10}),
    ], True),
    # Static upstream fonts without a 600 weight: the renderers map 600 to Bold.
    "tinos": ("Tinos-OFL.txt", [
        ("Tinos-Regular", "Tinos-Regular.ttf", None),
        ("Tinos-Italic", "Tinos-Italic.ttf", None),
        ("Tinos-Bold", "Tinos-Bold.ttf", None),
    ], True),
    "carlito": ("Carlito-OFL.txt", [
        ("Carlito-Regular", "Carlito-Regular.ttf", None),
        ("Carlito-Italic", "Carlito-Italic.ttf", None),
        ("Carlito-Bold", "Carlito-Bold.ttf", None),
    ], False),
    "lato": ("Lato-OFL.txt", [
        ("Lato-Regular", "Lato-Regular.ttf", None),
        ("Lato-Italic", "Lato-Italic.ttf", None),
        ("Lato-SemiBold", "Lato-SemiBold.ttf", None),
        ("Lato-Bold", "Lato-Bold.ttf", None),
    ], False),
}


def build_one(src: Path, location, pdf_path: Path, web_dir: Path):
    font = TTFont(src)
    if location:
        font = instancer.instantiateVariableFont(font, location, updateFontNames=False)
    options = subset.Options()
    options.layout_features = ["*"]  # keep kerning, ligatures etc.: what both renderers apply
    options.name_IDs = ["*"]
    options.name_languages = ["*"]
    options.notdef_outline = True
    options.hinting = False
    sub = subset.Subsetter(options)
    sub.populate(unicodes=UNICODES)
    sub.subset(font)
    font.save(pdf_path)
    woff = TTFont(pdf_path)
    woff.flavor = "woff2"
    woff.save(web_dir / (pdf_path.stem + ".woff2"))


def main():
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    src_dir = Path(sys.argv[1])
    for slug, (licence, files, modify) in SOURCES.items():
        pdf_dir = PDF_OUT / slug
        web_dir = WEB_OUT / slug
        for d in (pdf_dir, web_dir):
            shutil.rmtree(d, ignore_errors=True)
            d.mkdir(parents=True)
            shutil.copyfile(src_dir / licence, d / "OFL.txt")
        for name, source, location in files:
            if modify:
                build_one(src_dir / source, location, pdf_dir / f"{name}.ttf", web_dir)
            else:
                shutil.copyfile(src_dir / source, pdf_dir / f"{name}.ttf")
                shutil.copyfile(src_dir / source, web_dir / f"{name}.ttf")
        print(slug, "ok")


if __name__ == "__main__":
    main()
