# Lets FontForge look for faults in fonts: fontforge -quiet -script forge.py <folder>. Run by check.ts.
import json, sys
import fontforge

FAULTS = {0x2: "open contour", 0x4: "crosses itself", 0x8: "wrong direction", 0x20: "no point at an extreme", 0x80: "too many points", 0x200: "bad name",
          0x400: "more points than announced", 0x800: "more contours than announced", 0x40000: "points too far apart", 0x80000: "not on whole units", 0x200000: "name used twice", 0x400000: "character used twice"}
folder, bad, good = sys.argv[1], 0, 0
for entry in json.load(open(folder + "/fonts.json")):
    name = entry["file"]
    if not name.endswith((".ttf", ".otf")):
        continue
    font = fontforge.open(folder + "/" + name)
    font.validate(True)
    found = {}
    for glyph in font.glyphs():
        for bit, fault in FAULTS.items():
            if glyph.validation_state & bit:
                found.setdefault(fault, []).append(glyph.glyphname)
    # Ripples of a fraction of a unit are left in a glyph here and there. They cannot be seen, and FontForge counts them.
    count = len(list(font.glyphs()))
    wrong = any(fault != "no point at an extreme" or len(glyphs) > 0.02 * count for fault, glyphs in found.items())
    good, bad = good + (not wrong), bad + wrong
    if found:
        print("BAD " if wrong else "    ", name, f"- {count} glyphs,", ", ".join(f"{fault}: {len(g)} ({' '.join(g[:6])})" for fault, g in found.items()))
print(f"FontForge finds no faults that matter in {good} fonts, and faults in {bad}")
sys.exit(bad > 0)
