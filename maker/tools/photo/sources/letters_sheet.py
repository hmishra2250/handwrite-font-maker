"""Contact sheet of the letters from letters.py: python -I letters_sheet.py LETTERS OUT.png [ROWS] [SEED]. One column for each character, each letter by another person; the red line is where the writing line should run."""
import collections, json, random, sys
import numpy as np
from PIL import Image, ImageDraw

name, out, rows, seed = sys.argv[1], sys.argv[2], int((sys.argv[3:] or [14])[0]), int((sys.argv[4:] or [1])[0])
blob, by = np.memmap(name + ".bin", np.uint8, "r"), collections.defaultdict(list)
for line in open(name + ".jsonl", encoding="utf8"):
    l = json.loads(line)
    by[l["ch"]].append(l)
random.seed(seed)
chars, W, H, X = sorted(by), 46, 62, 15
half = (len(chars) + 1) // 2
sheet = Image.new("RGB", (half * W, 2 * rows * H + 40), "white")
draw = ImageDraw.Draw(sheet)
for i, c in enumerate(chars):
    col, top = i % half, (i // half) * (rows * H + 20)
    draw.text((col * W + 4, top + 2), f"{c} {len(by[c])}", fill=(200, 0, 0))
    for r, l in enumerate(random.sample(by[c], min(rows, len(by[c])))):
        k = X / l["xh"]
        im = Image.fromarray(255 - np.array(blob[l["at"] : l["at"] + l["w"] * l["h"]]).reshape(l["h"], l["w"])).resize((max(1, round(l["w"] * k)), max(1, round(l["h"] * k))), Image.Resampling.LANCZOS)
        y = top + 20 + r * H + 38
        sheet.paste(im, (col * W + 3, round(y - l["base"] * k)))
        draw.line((col * W, y, col * W + W - 6, y), fill=(255, 120, 120))
sheet.save(out)
