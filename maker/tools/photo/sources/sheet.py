"""Contact sheet: python -I sheet.py OUT.jpg COLUMNS WIDTH PICTURE ... shows every picture WIDTH pixels wide with its file name."""
import sys
from PIL import Image, ImageDraw

out, columns, width, files = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), sys.argv[4:]
tiles = []
for f in files:
    im = Image.open(f)
    im.draft("L", (width * 2, width * 2 * im.height // im.width))
    im = im.convert("L")
    tile = Image.new("L", (width, round(width * im.height / im.width) + 14), 225)
    tile.paste(im.resize((width, tile.height - 14), Image.Resampling.LANCZOS), (0, 14))
    ImageDraw.Draw(tile).text((4, 1), f.rsplit("/", 1)[-1], fill=0)
    tiles.append(tile)
rows = [tiles[i : i + columns] for i in range(0, len(tiles), columns)]
sheet = Image.new("L", (columns * (width + 6), sum(max(t.height for t in r) + 6 for r in rows)), 160)
y = 0
for r in rows:
    for i, t in enumerate(r):
        sheet.paste(t, (i * (width + 6), y))
    y += max(t.height for t in r) + 6
sheet.save(out, quality=85)
