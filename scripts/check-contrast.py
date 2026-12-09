#!/usr/bin/env python
# Usage: pnpm design:contrast  (or: python scripts/check-contrast.py apps/web/app/globals.css)
# Add a pair to PAIRS whenever a new foreground/background combination is used in the UI.
"""Parses globals.css :root/.dark tokens and checks every pair the UI uses."""
import re, sys
css = open(sys.argv[1], encoding="utf-8").read()
def block(sel):
    m = re.search(re.escape(sel) + r"\s*\{(.*?)\n\}", css, re.S)
    return dict(re.findall(r"--([\w-]+):\s*(#[0-9a-fA-F]{6})\s*;", m.group(1)))
def lum(h):
    r, g, b = [int(h[i:i+2], 16) / 255 for i in (1, 3, 5)]
    f = lambda c: c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b)
def cr(a, b):
    x, y = sorted([lum(a), lum(b)], reverse=True); return (x + 0.05) / (y + 0.05)
PAIRS = [  # (fg, bg, minimum, note)
    ("foreground", "background", 4.5, "body text"),
    ("card-foreground", "card", 4.5, "text on cards"),
    ("muted-foreground", "background", 4.5, "secondary text"),
    ("muted-foreground", "card", 4.5, "secondary text on card"),
    ("muted-foreground", "muted", 4.5, "text on muted"),
    ("primary", "card", 4.5, "links on card"),
    ("primary", "background", 4.5, "links on page"),
    ("primary-foreground", "primary", 4.5, "CTA text"),
    ("primary-foreground", "primary-hover", 4.5, "CTA text (hover)"),
    ("secondary-foreground", "secondary", 4.5, "secondary button"),
    ("accent-foreground", "accent", 4.5, "menu item focus"),
    ("success", "card", 4.5, "success text"),
    ("success-foreground", "success", 4.5, "success badge"),
    ("highlight-foreground", "highlight", 4.5, "credits badge"),
    ("destructive", "card", 4.5, "error text"),
    ("destructive", "popover", 4.5, "destructive menu item"),
    ("destructive-foreground", "destructive", 4.5, "delete button"),
    ("destructive-foreground", "destructive-hover", 4.5, "delete button (hover)"),
    ("input", "card", 3.0, "input border (non-text)"),
    ("ring", "background", 3.0, "focus ring (non-text)"),
    ("ring", "card", 3.0, "focus ring on card (non-text)"),
    ("highlight-foreground", "background", 4.5, "editor status: fix fields"),
    ("success", "background", 4.5, "editor status: saved"),
    ("brand-gradient-foreground", "brand-gradient-from", 4.5, "CTA banner text (gradient start)"),
    ("brand-gradient-foreground", "brand-gradient-to", 4.5, "CTA banner text (gradient end)"),
    ("brand-accent", "background", 4.5, "logo \"Uko\" on the page"),
    ("brand-accent", "accent", 4.5, "logo \"Uko\" on the hero and auth tint (worst case: full accent)"),
    ("brand-accent", "card", 4.5, "logo \"Uko\" in the header, footer and dialogs"),
    ("preview-mark-ring", "preview-mark", 3.0, "preview highlight / draft outline (non-text)"),
    ("highlight-foreground", "card", 3.0, "dashboard strength ring: Needs work (non-text)"),
    ("primary", "muted", 3.0, "dashboard strength ring: Good, over its track (non-text)"),
    ("success", "muted", 3.0, "dashboard strength ring: Strong, over its track (non-text)"),
]
bad = 0
for theme, sel in (("light", ":root"), ("dark", ".dark")):
    t = block(sel); print(f"--- {theme}")
    for fg, bg, need, note in PAIRS:
        r = cr(t[fg], t[bg]); ok = r >= need; bad += not ok
        print(f"{'OK ' if ok else 'BAD'} {r:5.2f}:1 (>= {need}) {fg} on {bg}  [{note}]")
# Resume templates: paper colors are template tokens (always white paper, also in the PDF).
import os
TEMPLATES = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "packages", "templates", "src")
PAPER_PAIRS = [("ink", 4.5, "body text"), ("muted", 4.5, "dates, details"), ("accent", 4.5, "section titles, links")]
palettes = 0
papers = []  # every palette, for the accent colours below
for root, _, files in os.walk(TEMPLATES):
    for name in files:
        # Paper colors may live in .ts or .tsx files; tests are skipped.
        if not name.endswith((".ts", ".tsx")) or ".test." in name:
            continue
        src = open(os.path.join(root, name), encoding="utf-8").read()
        # Matches `X_PAPER = {`, `X_PAPER = Object.freeze({` and the typed
        # `X_PAPER: TemplatePaper = Object.freeze<TemplatePaper>({` (palettes must be frozen).
        for m in re.finditer(r"(\w+_PAPER)\s*(?::\s*\w+\s*)?=\s*(?:Object\.freeze(?:<\w+>)?\(\s*)?\{(.*?)\}", src, re.S):
            palettes += 1
            paper = dict(re.findall(r"(\w+):\s*\"(#[0-9a-fA-F]{6})\"", m.group(2)))
            print(f"--- template {name} ({m.group(1)})")
            papers.append((m.group(1), paper))
            if "paper" not in paper:
                bad += 1
                print("BAD  missing 'paper' color")
                continue
            for key, need, note in PAPER_PAIRS:
                if key not in paper:
                    bad += 1
                    print(f"BAD  missing '{key}' color  [{note}]")
                    continue
                r = cr(paper[key], paper["paper"]); ok = r >= need; bad += not ok
                print(f"{'OK ' if ok else 'BAD'} {r:5.2f}:1 (>= {need}) resume-{key} on resume-paper  [{note}]")
                # Highlighted / draft text in the preview sits on the preview-mark color.
                mark = block(":root")["preview-mark"]
                r = cr(paper[key], mark); ok = r >= need; bad += not ok
                print(f"{'OK ' if ok else 'BAD'} {r:5.2f}:1 (>= {need}) resume-{key} on preview-mark  [{note}, highlighted]")
            ring = block(":root")["preview-mark-ring"]
            r = cr(ring, paper["paper"]); ok = r >= 3.0; bad += not ok
            print(f"{'OK ' if ok else 'BAD'} {r:5.2f}:1 (>= 3.0) preview-mark-ring on resume-paper  [highlight outline]")
            # Header band (Modern): name, headline and contact text on the band color.
            if "band" in paper or "bandInk" in paper:
                if "band" not in paper or "bandInk" not in paper:
                    bad += 1
                    print("BAD  'band' and 'bandInk' must be set together")
                else:
                    r = cr(paper["bandInk"], paper["band"]); ok = r >= 4.5; bad += not ok
                    print(f"{'OK ' if ok else 'BAD'} {r:5.2f}:1 (>= 4.5) resume-bandInk on resume-band  [header band text]")
# Style accents (packages/templates/src/style.ts, ACCENT_COLORS): they replace a
# template's accent (headings, rules, links) and Modern's band, on every paper.
style_src = open(os.path.join(TEMPLATES, "style.ts"), encoding="utf-8").read()
am = re.search(r"ACCENT_COLORS\b.*?=\s*Object\.freeze\(\{(.*?)\n\}\);", style_src, re.S)
accents = re.findall(r"(\w+):\s*Object\.freeze\(\{\s*label:\s*\"[^\"]*\",\s*color:\s*\"(#[0-9a-fA-F]{6})\"", am.group(1)) if am else []
if not accents:
    bad += 1
    print("BAD  no style accents found in style.ts (ACCENT_COLORS)")
mark = block(":root")["preview-mark"]
for accent_id, color in accents:
    print(f"--- style accent {accent_id} ({color})")
    for pname, paper in papers:
        if "paper" not in paper:
            continue
        r = cr(color, paper["paper"]); ok = r >= 4.5; bad += not ok
        print(f"{'OK ' if ok else 'BAD'} {r:5.2f}:1 (>= 4.5) accent on {pname} paper  [section titles, links]")
        r = cr(color, mark); ok = r >= 4.5; bad += not ok
        print(f"{'OK ' if ok else 'BAD'} {r:5.2f}:1 (>= 4.5) accent on preview-mark  [highlighted]")
        if "bandInk" in paper:
            r = cr(paper["bandInk"], color); ok = r >= 4.5; bad += not ok
            print(f"{'OK ' if ok else 'BAD'} {r:5.2f}:1 (>= 4.5) {pname} bandInk on accent band  [header band text]")
if palettes == 0:
    # Never pass silently: a regex that stops matching would otherwise skip every template.
    bad += 1
    print("BAD  no template paper palettes found (expected at least CLASSIC_PAPER)")
print("ALL PASS" if not bad else f"{bad} FAILING"); sys.exit(1 if bad else 0)
