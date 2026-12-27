"""Contact sheets of labelled strokes, to be looked at. Reads the JSON lines of PluColl or PenGPT.

python -I plucoll_sheet.py hands.jsonl OUT_ --mode words --count 160 --seed 1      whole words, every letter in its own colour
python -I plucoll_sheet.py hands.jsonl OUT_ --mode letters --count 300 --seed 1    single letters in colour, the rest of the word grey, with a number
OUT_1.png, OUT_2.png ... and OUT_.txt, which says what is where.
"""
import argparse
import json
import random

import numpy as np
from PIL import Image, ImageDraw, ImageFont

INK = [(214, 39, 40), (31, 119, 180), (44, 160, 44), (255, 127, 14), (148, 103, 189), (140, 86, 75), (227, 119, 194), (0, 160, 160)]


def type_face(size):
    for f in ("/System/Library/Fonts/Supplemental/Arial.ttf", "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"):
        try:
            return ImageFont.truetype(f, size)
        except OSError:
            pass
    return ImageFont.load_default()


def draw(d, strokes, put, colour, width):
    for s in strokes:
        q = [put(p) for p in s]
        if len(q) > 1:
            d.line(q, fill=colour, width=width, joint="curve")
        x, y = q[0]
        r = width / 2 if len(q) > 1 else width * 0.9
        d.ellipse([x - r, y - r, x + r, y + r], fill=colour)


def main():
    a = argparse.ArgumentParser()
    a.add_argument("file")
    a.add_argument("out")
    a.add_argument("--mode", default="words")
    a.add_argument("--count", type=int, default=160)
    a.add_argument("--seed", type=int, default=1)
    a.add_argument("--writers")
    a.add_argument("--letters", help="only these letters (letters mode)")
    a = a.parse_args()
    R = random.Random(a.seed)
    with open(a.file, encoding="utf8") as f:
        people = [json.loads(line) for line in f]
    if a.writers:
        people = [p for p in people if p["writer"] in a.writers.split(",")]
    picks = []
    if a.mode == "words":  # the same number from everybody
        while len(picks) < a.count:
            for p in R.sample(people, len(people)):
                picks.append((p["writer"], R.choice(p["words"]), None))
        picks = sorted(picks[:a.count], key=lambda q: q[0])
    else:  # every letter has the same chance
        every = [(p["writer"], w, k) for p in people for w in p["words"] for k, l in enumerate(w["letters"]) if not a.letters or l["ch"] in a.letters]
        picks = R.sample(every, min(a.count, len(every)))
    W, H, cols, rows = (500, 175, 3, 11) if a.mode == "words" else (250, 170, 6, 11)
    big, small = type_face(14), type_face(11)
    with open(a.out + ".txt", "w") as note:
        for page in range(0, len(picks), cols * rows):
            im = Image.new("RGB", (W * cols, H * rows), "white")
            d = ImageDraw.Draw(im)
            for n, (who, w, k) in enumerate(picks[page:page + cols * rows]):
                ox, oy = n % cols * W, n // cols * H
                pts = np.array([p for l in (w["letters"] if k is None else [w["letters"][k]]) for s in l["strokes"] for p in s])
                x0, x1, y0, y1 = pts[:, 0].min(), pts[:, 0].max(), min(-0.6, pts[:, 1].min()), max(1.6, pts[:, 1].max())
                if k is not None:
                    x0, x1 = x0 - 1.2, x1 + 1.2
                s = min((W - 24) / max(0.5, x1 - x0), (H - 42) / (y1 - y0), 42)
                gap = (W - s * (x1 - x0)) / 2 if k is not None else 12
                put = lambda p: (ox + gap + (p[0] - x0) * s, oy + 18 + (y1 - p[1]) * s)
                cell = Image.new("RGB", (W, H), "white")
                dc = ImageDraw.Draw(cell)
                move = lambda p: (put(p)[0] - ox, put(p)[1] - oy)
                for y in (0, 1):
                    dc.line([(0, move((0, y))[1]), (W, move((0, y))[1])], fill=(225, 232, 245))
                if k is None:
                    for j, l in enumerate(w["letters"]):
                        draw(dc, l["strokes"], move, INK[j % 8], 3)
                        q = np.array([p for t in l["strokes"] for p in t])
                        dc.text((move(q.mean(0))[0] - 4, H - 20), l["ch"], fill=INK[j % 8], font=big)
                else:
                    for j, l in enumerate(w["letters"]):
                        if j != k:
                            draw(dc, l["strokes"], move, (200, 200, 200), 2)
                    draw(dc, w["letters"][k]["strokes"], move, (200, 20, 20), 3)
                name = f"{page + n + 1}  {who}  {w['text']}" + ("" if k is None else f"  {w['letters'][k]['ch']}")
                dc.text((4, 2), name, fill=(0, 0, 0), font=small)
                dc.rectangle([0, 0, W - 1, H - 1], outline=(205, 205, 205))
                im.paste(cell, (ox, oy))
                print(name, file=note)
            im.save(f"{a.out}{page // (cols * rows) + 1}.png")


main()
