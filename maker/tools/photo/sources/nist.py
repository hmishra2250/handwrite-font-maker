"""Takes single letters and digits by about 3,600 people out of NIST Special Database 19, in the form that samples.ts --real reads.

  python -I nist.py by_write.zip by_class_md5.log OUT [--parts 6]     writes OUT-1.jsonl, OUT-1.bin and so on, each with other people

by_write.zip keeps the people apart but doesn't say which letter a picture shows. by_class_md5.log names the letter for the
fingerprint of every picture. Each picture has its letter in the middle, so where the line ran is lost: it follows from the letter,
as in letters.py. The people of hsf_4, high school students, are kept for testing, as NIST advises.
"""
import argparse, collections, hashlib, io, json, zipfile
from multiprocessing import Pool
import numpy as np
from PIL import Image
from scipy import ndimage as nd

SMALL, TAILS, TALL, MARKED = set("acemnorsuvwxz"), set("gpqy"), set("bdhkl"), set("ij")
ap = argparse.ArgumentParser()
ap.add_argument("zip"), ap.add_argument("names"), ap.add_argument("out"), ap.add_argument("--parts", type=int, default=6), ap.add_argument("--each", type=int, default=3)


def letter(raw, ch):
    """The ink of one letter without specks: picture, top and foot of its body, width of the pen."""
    ink = np.asarray(Image.open(io.BytesIO(raw)).convert("L")) < 128
    names, n = nd.label(ink, np.ones((3, 3)))
    if not n or n > 12:
        return None
    size, boxes = np.bincount(names.ravel(), minlength=n + 1), nd.find_objects(names)
    main = int(np.argmax(size[1:])) + 1
    m, keep = boxes[main - 1], [main]
    for i in range(1, n + 1):
        b = boxes[i - 1]
        gap = max(m[0].start - b[0].stop, b[0].start - m[0].stop, 0) + max(m[1].start - b[1].stop, b[1].start - m[1].stop, 0)
        dot = ch in MARKED and b[0].stop <= m[0].start + 2 and abs((b[1].start + b[1].stop) - (m[1].start + m[1].stop)) < 60
        if i != main and (dot or size[i] > 0.05 * size[main] and gap < 12):
            keep.append(i)
        elif i != main and size[i] > 0.12 * size[main]:
            return None
    own = np.isin(names, keep)
    big = [boxes[i - 1] for i in keep if size[i] >= 0.3 * size[main]]
    ys, xs = np.where(own)
    y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
    if max(y1 - y0, x1 - x0) < 6:
        return None
    rim = own & ~nd.binary_erosion(own)
    # Black and white only: a soft edge, as a camera would see it.
    soft = nd.gaussian_filter(np.pad(own[y0:y1, x0:x1], 2).astype(np.float32), 0.6)
    return soft, min(b[0].start for b in big) - y0 + 2, max(b[0].stop for b in big) - y0 + 2, 2 * own.sum() / max(1, rim.sum())


def person(job):
    """All letters of one person, with their size and where the line ran."""
    who, set_, files = job
    got = [(ch, letter(raw, ch)) for ch, raw in files]
    got = [(ch, *l) for ch, l in got if l]
    high = lambda chars: [foot - top for ch, _, top, foot, _ in got if ch in chars]
    small, tall, tails = high(SMALL), high(TALL), high(TAILS)
    if len(small) < 12 or len(tall) < 4 or np.median(small) < 10:
        return who, []
    xh, up = float(np.median(small)), float(np.median(tall))
    down, out = float(np.median(tails)) - xh if tails else 0.7 * xh, []
    for ch, soft, top, foot, pen in got:
        h = foot - top
        # Wrong by far for this letter: two letters in one picture, or half of one.
        if h > 3.2 * xh or ch in SMALL and not 0.5 < h / xh < 1.9:
            continue
        if ch in TAILS or ch == "j":
            foot -= max(0, min(down, h - 0.6 * xh))
        elif ch in "fJQzZ" and h > 1.35 * (xh if ch == "z" else up):
            foot -= h - (xh if ch == "z" else up)
        out.append((dict(writer=who, set=set_, ch=ch, w=soft.shape[1], h=soft.shape[0], pen=round(float(pen), 2), xh=round(xh, 1), base=round(float(foot), 1)), (255 * soft).astype(np.uint8).tobytes()))
    return who, out


o = ap.parse_args()
if __name__ == "__main__":
    letters = {}
    for line in open(o.names, encoding="ascii"):
        print_, path = line.split(None, 1)
        ch = chr(int(path.split("by_class/")[1].split("/")[0], 16))
        letters[print_] = ch if letters.get(print_, ch) == ch else None
    people, rnd = collections.defaultdict(lambda: collections.defaultdict(list)), np.random.default_rng(7)
    # The pictures are small, all of them together are half a gigabyte. Opening the archive takes seconds, so it is read once.
    with zipfile.ZipFile(o.zip) as z:
        for i in z.infolist():
            if i.filename.endswith(".png"):
                raw, p = z.read(i), i.filename.split("/")
                ch, all_ = letters.get(hashlib.md5(raw).hexdigest()), people[p[1], p[2]]
                if ch and len(all_[ch]) < 2 * o.each:
                    all_[ch].append(raw)
    jobs = [(who, "tst" if set_ == "hsf_4" else "trn", [(ch, all_[i]) for ch, all_ in sorted(l.items()) for i in rnd.permutation(len(all_))[: o.each]]) for (set_, who), l in sorted(people.items())]
    index = [open(f"{o.out}-{k + 1}.jsonl", "w", encoding="utf8") for k in range(o.parts)]
    blob, at, count, few = [open(f"{o.out}-{k + 1}.bin", "wb") for k in range(o.parts)], [0] * o.parts, collections.Counter(), 0
    with Pool(6) as pool:
        for n, (who, out) in enumerate(pool.imap(person, jobs, 8)):
            k = n % o.parts
            few += not out
            count.update(people=bool(out))
            for l, picture in out:
                print(json.dumps({**l, "at": at[k]}), file=index[k])
                blob[k].write(picture)
                at[k] += len(picture)
                count[l["set"]] += 1
    print(dict(count), "people with too few letters", few, "MB", sum(at) // 1000000)
