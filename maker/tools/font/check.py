# Opens test fonts with fontTools, shapes text with HarfBuzz and draws with FreeType.
# Run by check.ts. Needs fonttools, uharfbuzz, freetype-py, opencv and numpy.
import io, json, sys
import cv2, freetype, numpy as np, uharfbuzz as hb
from fontTools.ttLib import TTFont

folder, bad, good = sys.argv[1], 0, 0

def report(ok, font, what):
    global bad, good
    good, bad = good + ok, bad + (not ok)
    if not ok:
        print("BAD ", font, "-", what)

def shape(font, text, **features):
    buffer = hb.Buffer()
    buffer.add_str(text)
    buffer.guess_segment_properties()
    hb.shape(font, buffer, features)
    return [font.glyph_to_string(g.codepoint) for g in buffer.glyph_infos], [(p.x_advance, p.x_offset, p.y_offset) for p in buffer.glyph_positions]

def reopen(path):
    """Reads every table, checks the sums, writes the font again and compares."""
    font = TTFont(path, lazy=False, checkChecksums=2)
    for tag in font.keys():
        font[tag]
    saved = io.BytesIO()
    font.save(saved)
    again = TTFont(saved, lazy=False)
    return font, again.getGlyphOrder() == font.getGlyphOrder() and again.getBestCmap() == font.getBestCmap()

def turns(font, letters):
    """The same letter never shows the same writing twice in a row, however it is spread over words."""
    wrong = []
    for a in letters:
        for text in (a * 6, f"{a} {a} {a}", f"{a}, {a}. {a}!", f"{a}zq{a}zqz{a}", f"so {a}n{a}{a} on{a}"):
            glyphs, seen = shape(font, text)[0], None
            for g, ch in zip(glyphs, text):
                if ch == a:
                    if g == seen:
                        wrong.append(text)
                    seen = g
    return wrong

SCALE = 4
def coverage(rings, size, shift):
    """Ink as a picture, one pixel to a unit, with soft edges."""
    big = np.zeros((size[1] * SCALE, size[0] * SCALE), np.uint8)
    points = [np.round((np.array(r) * [1, -1] + shift) * SCALE * 256 - 128).astype(np.int32) for r in rings]
    cv2.fillPoly(big, points, 255, shift=8)
    return cv2.resize(big, size, interpolation=cv2.INTER_AREA).astype(float) / 255

def distance(face, glyph, rings):
    """How far the drawn glyph is from the ink, along the whole edge on average and at the worst place."""
    face.load_glyph(glyph, freetype.FT_LOAD_RENDER | freetype.FT_LOAD_NO_HINTING)
    bitmap, all_points = face.glyph.bitmap, np.concatenate([np.array(r) for r in rings])
    left, top = min(face.glyph.bitmap_left, int(all_points[:, 0].min())) - 8, max(face.glyph.bitmap_top, int(all_points[:, 1].max())) + 8
    size = (int(max(left + bitmap.width + 60, all_points[:, 0].max())) - left + 60, top - int(min(face.glyph.bitmap_top - bitmap.rows, all_points[:, 1].min())) + 16)
    drawn = np.zeros((size[1], size[0]))
    x, y = face.glyph.bitmap_left - left, top - face.glyph.bitmap_top
    drawn[y:y + bitmap.rows, x:x + bitmap.width] = np.array(bitmap.buffer, float).reshape(bitmap.rows, bitmap.pitch)[:, :bitmap.width] / 255
    ink = coverage(rings, size, [-left, top])
    length = sum(np.hypot(*(np.array(r) - np.roll(np.array(r), 1, 0)).T).sum() for r in rings)
    solid = (ink > 0.5).astype(np.uint8)
    edge = np.maximum(cv2.distanceTransform(solid, cv2.DIST_L2, 5), cv2.distanceTransform(1 - solid, cv2.DIST_L2, 5))
    wrong = (drawn > 0.5) != (ink > 0.5)
    return np.abs(drawn - ink).sum() / length, edge[wrong].max() if wrong.any() else 0

for entry in json.load(open(f"{folder}/fonts.json")):
    path, name, spec = f"{folder}/{entry['file']}", entry["file"], entry
    if name.endswith(".woff2"):  # unpacked by check.ts, as fontTools needs a further library for these
        continue
    font, same = reopen(path)
    report(same, name, f"opens and saves again in fontTools ({len(font.getGlyphOrder())} glyphs)")
    names = {n.nameID: n.toUnicode() for n in font["name"].names}
    report(len(names[1]) <= 31 and len(names[6]) <= 63 and names[6].isascii() and " " not in names[6], name, f"names: {names[1]} | {names[2]} | {names[4]} | {names[6]}" + (f" | {names[16]}, {names[17]}" if 16 in names else ""))
    if not entry["shapes"]:
        continue
    shaper = hb.Font(hb.Face(hb.Blob.from_file_path(path)))
    if spec["turning"]:
        wrong = turns(shaper, spec["turning"])
        report(not wrong, name, f"letters take turns ({len(spec['turning'])} letters, in rows, over spaces and punctuation)" + (f", but not in {wrong[:3]}" if wrong else ""))
    missing = [(l, r) for l, r, by in spec["kerning"] if shape(shaper, l + r, calt=False)[1][0][0] - shape(shaper, l + r, calt=False, kern=False)[1][0][0] != by]
    report(not missing, name, f"{len(spec['kerning'])} typed pairs move as asked" + (f", but not {missing[:5]}" if missing else ""))
    if not entry["inks"]:
        continue
    face = freetype.Face(path)
    face.set_char_size(1000 * 64)
    measured = {g: distance(face, index, rings) for g, index, rings in entry["inks"] if rings}
    mean, worst = np.array([m for m, _ in measured.values()]), np.array([w for _, w in measured.values()])
    drawn = f"FreeType draws the ink: {mean.mean():.2f} units off on average, worst glyph {max(measured, key=lambda g: measured[g][0])} {mean.max():.2f}; farthest point {np.median(worst):.1f} in the middle glyph, {worst.max():.1f} in {max(measured, key=lambda g: measured[g][1])}"
    report(mean.max() < 1.5, name, drawn)
    print("    ", name, "-", drawn)
print(f"{good} checks passed, {bad} failed: opening and saving in fontTools, names, letters taking turns and pairs moving in HarfBuzz, drawing in FreeType")
sys.exit(bad > 0)
