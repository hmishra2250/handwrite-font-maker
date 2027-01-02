"""Takes single letters and digits, as they were really written with pen on paper, out of the clean Greater Poland pages.

  python -I letters.py POLAND.jsonl PICTURE_DIR OUT          writes OUT.jsonl (one line per letter) and OUT.bin (their pictures, one byte per point)

On pages a and b everybody wrote each character three times into one cell. Which letter it is follows from the cell alone, no reader has a say,
so the hard ones are not left out. A cell counts only when exactly as many separate things are in it as were asked for.
"""
import collections, json, os, sys
from multiprocessing import Pool
import numpy as np
from PIL import Image
from scipy import ndimage as nd

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import paper_of

SMALL, TAILS, TALL, MARKED = set("acemnorsuvwxz"), set("gpqy"), set("bdhkl"), set("ijóÓ")
WANTED = set("abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789óÓ")


def groups(parts):
    """Which parts are strokes of one letter: they lie beside or in one another, not one after the other."""
    group = list(range(len(parts)))
    for i, a in enumerate(parts):
        for j, b in enumerate(parts[:i]):
            over = lambda k: (min(a[k + 2], b[k + 2]) - max(a[k], b[k])) / max(1, min(a[k + 2] - a[k], b[k + 2] - b[k]))
            if over(0) >= 0.4 and over(1) >= 0.3 or over(0) > -0.1 and over(1) >= 0.6 and min(a[4], b[4]) < 0.5 * max(a[4], b[4]):
                group = [group[j] if g == group[i] else g for g in group]
    return [[p for p, g in zip(parts, group) if g == one] for one in dict.fromkeys(group)]


def page(job):
    """All letters of one page: character, box, ink of its own in a small picture."""
    line, pictures = job
    a = np.asarray(Image.open(f"{pictures}/{line['file']}").convert("L"))
    dark = np.maximum(paper_of(a), a).astype(np.float32) - a
    ink = dark > 30
    if not ink.any():
        return []
    level = np.percentile(dark[ink], 80)
    names, n = nd.label(ink, np.ones((3, 3)))
    size, centre = np.bincount(names.ravel(), minlength=n + 1), nd.center_of_mass(ink, names, np.arange(1, n + 1))
    parts = [(s[1].start, s[0].start, s[1].stop, s[0].stop, int(size[i]), i, *centre[i - 1]) for i, s in enumerate(nd.find_objects(names), 1)]
    out = []
    for row in line["rows"]:
        for cell in row["cells"]:
            text = cell["text"]
            if "seen" in cell or text[0] not in WANTED or len(set(text)) > 1 or len(text) not in (1, 3) or text == "III":
                continue
            here = [p for p in parts if p[4] >= 8 and cell["x0"] <= p[7] < cell["x1"] and row["y0"] - 55 <= p[6] <= row["y1"] + 25]
            if not here:
                continue
            tall, most = max(p[3] - p[1] for p in here), max(p[4] for p in here)
            big = [p for p in here if p[3] - p[1] >= 0.45 * tall or p[4] >= 0.4 * most]
            letters, small = groups(big), [p for p in here if p not in big]
            if len(letters) != len(text):
                continue
            box = lambda g: (min(p[0] for p in g), min(p[1] for p in g), max(p[2] for p in g), max(p[3] for p in g))
            boxes, spoiled, marks = [box(g) for g in letters], set(), collections.Counter()
            for p in small:
                gaps = [max(b[0] - p[7], p[7] - b[2], 0) + 0.5 * max(b[1] - p[3], p[1] - b[3], 0) for b in boxes]
                k = int(np.argmin(gaps))
                mark = text[0] in MARKED and p[6] < boxes[k][1] + 0.3 * (boxes[k][3] - boxes[k][1])
                if mark or gaps[k] < 5:
                    letters[k].append(p), marks.update([k] if mark else [])
                elif p[4] > 0.06 * sum(q[4] for q in letters[k]):
                    spoiled.add(k)
            for k, g in enumerate(letters):
                if k in spoiled or text[0] in MARKED and not marks[k] and len(g) < 2:
                    continue
                x0, y0, x1, y1 = box(g)
                bx = boxes[k]
                near = [abs(np.log((b[3] - b[1]) / (bx[3] - bx[1]))) for b in boxes]
                if np.median(near) > 0.35 or min(x1 - x0, y1 - y0) < 3 or max(x1 - x0, y1 - y0) > 400:
                    continue
                own = nd.grey_dilation(np.isin(names[y0 - 2 : y1 + 2, x0 - 2 : x1 + 2], [p[5] for p in g]), size=(3, 3))
                map_ = np.where(own, np.clip(dark[y0 - 2 : y1 + 2, x0 - 2 : x1 + 2] / level, 0, 1), 0)
                solid = map_ > 0.35
                rim = solid & ~nd.binary_erosion(solid)
                out.append(dict(writer=line["writer"], set=line["set"], ch=text[0], w=map_.shape[1], h=map_.shape[0], body=[bx[1] - y0 + 2, bx[3] - y0 + 2], pen=round(2 * float(solid.sum()) / max(1, int(rim.sum())), 2), picture=(255 * map_).round().astype(np.uint8).tobytes()))
    return out


def main():
    lines = [j for j in map(json.loads, open(sys.argv[1], encoding="utf8")) if j["file"][-5] in "ab"]
    people = collections.defaultdict(list)
    with Pool(4) as pool:
        for letters in pool.imap(page, [(j, sys.argv[2]) for j in lines]):
            for l in letters:
                people[l["writer"]].append(l)
    at, count = 0, collections.Counter()
    with open(sys.argv[3] + ".jsonl", "w", encoding="utf8") as index, open(sys.argv[3] + ".bin", "wb") as blob:
        for writer, all_ in sorted(people.items()):
            high = lambda chars: [l["body"][1] - l["body"][0] for l in all_ if l["ch"] in chars]
            small, tall, tails = high(SMALL), high(TALL), high(TAILS)
            if len(small) < 12 or len(tall) < 4:
                print("too few letters of", writer, len(small), len(tall))
                continue
            xh, up = float(np.median(small)), float(np.median(tall))
            down = float(np.median(tails)) - xh if tails else 0.7 * xh
            for l in all_:
                h, foot = l["body"][1] - l["body"][0], l["body"][1]
                # Where the line runs: letters stand on it, tails hang below. f, J and the like may do either, their height tells.
                if l["ch"] in TAILS or l["ch"] == "j":
                    foot -= down
                elif l["ch"] in "fJQzZ" and h > 1.35 * (xh if l["ch"] == "z" else up):
                    foot -= h - (xh if l["ch"] == "z" else up)
                picture = l.pop("picture")
                l.pop("body")
                print(json.dumps({**l, "xh": round(xh, 1), "base": round(foot, 1), "at": at}, ensure_ascii=False), file=index)
                blob.write(picture)
                at += len(picture)
                count[l["set"]] += 1
    print(len(people), "people, letters", dict(count), at // 1000, "KB")


if __name__ == "__main__":
    main()
