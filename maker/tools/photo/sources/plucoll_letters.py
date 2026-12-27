"""PluColl words as letters with their own strokes, one JSON line per writer.

python -I plucoll_letters.py WORDS OUT.jsonl [--keep FOLDER] [--from FOLDER] [--writers a,b] [--limit 2.3] [--jobs 2]

Each letter is compared with the same letter in other words of the same writer. Where one looks strange other places to cut are tried,
and a word in which a letter still looks strange is left out.
"""
import argparse
import collections
import itertools
import json
import os
import pickle
import sys
from multiprocessing import Pool

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np

from plucoll_common import Words
from plucoll_cut import SMALL, Cut, scale
from plucoll_shape import Shapes, inner, pictures, seldom, share

CAPITALS = {"koen"}  # writes every word in capitals
# For testing only: the ten people the cutting network has not seen either, kept by name so that a new run cannot change them.
TEST = {"angelien", "annemiek", "hannie", "johan", "joost", "katrien", "mark", "martijn", "miep", "piet"}
CAPITAL = 1.45  # height of a capital in x-heights, the median of the UJI writers
NEAR = 0.02  # points closer together than this say nothing
GAIN = 0.15  # a cut is moved for this much, not for less


def look(c):
    s = [inner(c, k, s) for k, s in enumerate(c.letters)]
    c.pics, c.falls_of, c.seen = pictures(c, s), c.downs(s), c.cuts


def judge(shapes, cuts):
    """odd: how unlike the writer's other letters each letter is, from its picture and from its number of strokes down."""
    by = collections.defaultdict(list)
    for c in cuts:
        c.odd = np.ones(c.n)
        c.rare = np.array([shapes.rare(ch, n) for ch, n in zip(c.w.text, c.falls_of)])
        for k, ch in enumerate(c.w.text):
            by[ch].append((c, k))
    for ch, l in by.items():
        for (c, k), v in zip(l, shapes.odd(ch, [c.w.text for c, _ in l], np.stack([c.pics[k] for c, k in l]))):
            c.odd[k] = v


def settle(shapes, c):
    """Ink that could belong to several letters goes to the one that becomes most usual by it. Not when that is a close thing."""
    if len(c.open) > 4:
        c.bad = "ink without a sure owner"
        return
    runs, ways = [i for i, _ in c.open], list(itertools.product(*[w for _, w in c.open]))
    touched = sorted({k for _, w in c.open for _, k in w})
    ends = [0] + [abs(p) for p in c.cuts] + [len(c.x)]
    many, slot, cost = [], {}, []
    for way in ways:
        c.owner.update({i: k for i, (_, k) in zip(runs, way)})
        for k in touched:
            key = k, tuple(i for i, (_, q) in zip(runs, way) if q == k)
            if key not in slot:
                slot[key] = len(many)
                many.append((c.w.text[k], inner(c, k, c.strokes(k, ends[k], ends[k + 1]))))
    pics, downs = pictures(c, [m for _, m in many]), c.downs([m for _, m in many])
    strange = [shapes.odd(ch, [c.w.text], pics[i:i + 1])[0] + shapes.rare(ch, downs[i]) for i, (ch, _) in enumerate(many)]
    for way in ways:
        cost.append(sum(strange[slot[k, tuple(i for i, (_, q) in zip(runs, way) if q == k)]] for k in touched) + 0.5 * sum(p for p, _ in way))
    order = np.argsort(cost)
    c.owner.update({i: k for i, (_, k) in zip(runs, ways[order[0]])})
    if len(order) > 1 and cost[order[1]] - cost[order[0]] < 0.25:
        c.bad = "ink without a sure owner"
    c.open = []
    c.choose(c.cuts)


def again(shapes, c):
    """Tries the other places to cut at near letters that look strange, and takes those that give the most usual letters.
    Before the writer's letters are known (no shapes) only the number of strokes down counts, against that of all writers."""
    text, n = c.w.text, c.n
    if shapes:
        strange = np.ones(n, bool) if c.wrong else c.odd + c.rare > 1.25
    else:
        poor = np.array([False] + [l[0][0] > 0.3 for l in c.places] + [False])
        strange = np.array([seldom(share(ch, d, c.capitals)) > 0.15 for ch, d in zip(text, c.downs(c.letters))]) | poor[1:] | poor[:-1] | bool(c.wrong)
    if not strange.any():
        return None
    near = [strange[max(0, k - 1):k + 3].any() for k in range(n - 1)]
    places = [[(0.0, 0)]]
    for k, l in enumerate(c.places):
        places.append([p for p in l if p[0] < l[0][0] + 2.5 or p[1] == c.cuts[k]] if near[k] else [p for p in l if p[1] == c.cuts[k]])
    places.append([(0.0, len(c.x))])
    many, slot = [], {}
    for k, ch in enumerate(text):
        for i, (_, a) in enumerate(places[k]):
            for j, (_, b) in enumerate(places[k + 1]):
                if abs(a) < abs(b):
                    s = c.strokes(k, abs(a), abs(b))
                    if sum(c.path[q] - c.path[p] for p, q in s) >= 0.25:
                        slot[k, i, j] = len(many)
                        many.append((ch, inner(c, k, s)))
    if not many:
        return None
    downs = c.downs([s for _, s in many])
    strange = np.array([shapes.rare(ch, d) if shapes else seldom(share(ch, d, c.capitals)) for (ch, _), d in zip(many, downs)])
    if shapes:
        pics = pictures(c, [s for _, s in many])
        for ch in set(text):
            at = [i for i, m in enumerate(many) if m[0] == ch]
            if at:
                strange[at] += shapes.odd(ch, [text] * len(at), pics[at])
    price = lambda k, i, j: strange[slot[k, i, j]] + 0.5 * places[k + 1][j][0]
    best = [(0.0, [])]
    for k in range(n):
        new = []
        for j in range(len(places[k + 1])):
            ways = [(best[i][0] + price(k, i, j), best[i][1] + [j]) for i in range(len(places[k])) if (k, i, j) in slot and best[i]]
            new.append(min(ways, key=lambda w: w[0]) if ways else None)
        best = new
    if best[0] is None:
        return None
    now = [0] + [[p for _, p in l].index(t) for l, t in zip(places[1:], c.cuts)] + [0]
    if all((k, now[k], now[k + 1]) in slot for k in range(n)) and best[0][0] > sum(price(k, now[k], now[k + 1]) for k in range(n)) - GAIN:
        return None
    return [places[k + 1][j][1] for k, j in enumerate(best[0][1][:-1])]


def one(job):
    file, writer = job
    words = [w for w in Words(file).of(writer)]
    count = collections.Counter(w.why for w in words if w.why)
    words = [w for w in words if w.groups]
    xh, slant = scale(words)
    cuts = [Cut(w, xh, slant, writer in CAPITALS) for w in words]
    moved = 0
    for c in cuts:
        if not c.bad:
            c.choose(again(None, c) or c.cuts)
    for turn in range(3):
        good = [c for c in cuts if not c.bad and not c.wrong and not c.open]
        for c in good:
            if getattr(c, "seen", None) != c.cuts:
                look(c)
        shapes = Shapes([(ch, c.w.text, v, n) for c in good for ch, v, n in zip(c.w.text, c.pics, c.falls_of)], writer in CAPITALS)
        judge(shapes, good)
        if turn == 2:
            break
        for c in cuts:
            if not c.bad and c.open and not c.wrong:
                settle(shapes, c)
            elif not c.bad and not c.open and (c.wrong or (c.odd + c.rare).max() > 1.25):
                new = again(shapes, c)
                if new and new != c.cuts:
                    moved += 1
                    c.choose(new)
    return writer, xh, slant, cuts, shapes.usual, count, moved


def line(points):
    """Height and slope of a line through these points that few outliers cannot move, held back against tilting."""
    p = np.array(points)
    c, m = 0.0, np.median(p[:, 1])
    for _ in range(10):
        r = p[:, 1] - m - c * p[:, 0]
        k = np.minimum(1, 0.1 / np.maximum(1e-6, np.abs(r)))
        mx, my = (k * p[:, 0]).sum() / k.sum(), (k * p[:, 1]).sum() / k.sum()
        c = (k * (p[:, 0] - mx) * (p[:, 1] - my)).sum() / ((k * (p[:, 0] - mx) ** 2).sum() + 5)
        m = my - c * mx
    return m, c


def measure(c):
    """Baseline (height, slope) and the heights of the small letters above it. In capitals all letters count."""
    feet, tops = [], []
    dots = {r for i, r in enumerate(c.w.runs) if i in c.owner}
    for ch, strokes in zip(c.w.text, c.letters):
        i = np.concatenate([np.arange(a, b + 1) for a, b in strokes if c.capitals or (a, b) not in dots] or [np.arange(0)])
        if not len(i):
            continue
        lo, hi = i[c.y[i].argmin()], i[c.y[i].argmax()]
        if ch not in "fgjpqy" or (c.capitals and ch not in "jqy"):
            feet.append((c.x[lo], c.y[lo]))
        if ch in SMALL or c.capitals:
            tops.append((c.x[hi], c.y[hi]))
    if not feet:
        return None
    m, t = line(feet)
    return m, t, [y - m - t * x for x, y in tops]


def thin(p):
    """Without the points where the pen hardly moved. The ends stay."""
    keep = [0]
    for i in range(1, len(p) - 1):
        if np.hypot(*(p[i] - p[keep[-1]])) >= NEAR and np.hypot(*(p[i] - p[-1])) >= NEAR:
            keep.append(i)
    return p[keep + [len(p) - 1]] if len(p) > 1 and (p[0] != p[-1]).any() | (len(keep) > 1) else p[:1]


def finish(cuts, limit):
    """The good words of a writer in x-heights, and why the others are left out."""
    out, sizes, kept = [], collections.defaultdict(list), []
    for c in cuts:
        c.left = c.bad or c.wrong or ("ink without a sure owner" if c.open else None)
        if c.left:
            continue
        c.lines = measure(c)
        if c.lines and len(c.lines[2]) >= 3:
            sizes[c.w.part].append(np.median(c.lines[2]))
        kept.append(c)
    usual = {part: float(np.median(v)) for part, v in sizes.items()}
    every = float(np.median([v for l in sizes.values() for v in l]))
    for c in kept:
        ref = usual.get(c.w.part, every)
        if not c.lines:
            c.left = "no baseline"
            continue
        m, t, tops = c.lines
        high = float(np.median(tops)) if len(tops) >= 3 else ref
        if max(high / ref, ref / high) > 1.4 or abs(t) > 0.25:
            c.left = "wild heights"
            continue
        if (c.odd + c.rare).max() > limit:
            c.left = "letter unlike the others of this writer"
            continue
        if c.capitals:
            high /= CAPITAL
        a = np.arctan(t)
        x, y = c.x, c.y - m
        X, Y = (x * np.cos(a) + y * np.sin(a)) / high, (y * np.cos(a) - x * np.sin(a)) / high
        rows = [[thin(np.stack([X[p:q + 1], Y[p:q + 1]], 1)) for p, q in strokes] for strokes in c.letters]
        left = min(r[:, 0].min() for l in rows for r in l)
        text = c.w.text.upper() if c.capitals else c.w.text
        out.append({"text": text, "letters": [{"ch": ch, "strokes": [(np.round(r - [left, 0], 3) + 0.0).tolist() for r in l]} for ch, l in zip(text, rows)]})
    return out, collections.Counter(c.left for c in cuts if c.left)


def main():
    a = argparse.ArgumentParser()
    a.add_argument("words", help="folder made by plucoll_pack.py")
    a.add_argument("out")
    a.add_argument("--keep", help="folder for the cuts, to look at or to finish again with --from")
    a.add_argument("--from", dest="kept", help="folder with cuts from an earlier run")
    a.add_argument("--writers")
    a.add_argument("--limit", type=float, default=2.3, help="how strange a letter may look; above 2.4 about every fourth word is cut wrongly")
    a.add_argument("--jobs", type=int, default=2)
    a = a.parse_args()
    writers = a.writers.split(",") if a.writers else Words(a.words).writers()
    if a.keep:
        os.makedirs(a.keep, exist_ok=True)
    if a.kept:
        results = (pickle.load(open(f"{a.kept}/{w}.pickle", "rb")) for w in writers)
        pool = None
    else:
        pool = Pool(a.jobs)
        results = pool.imap(one, [(a.words, w) for w in writers])
    people, total = [], collections.Counter()
    for writer, xh, slant, cuts, usual, count, moved in results:
        words, why = finish(cuts, a.limit)
        if a.keep:
            for c in cuts:
                c.pics = None
            with open(f"{a.keep}/{writer}.pickle", "wb") as f:
                pickle.dump((writer, xh, slant, cuts, usual, count, moved), f)
        why.update(count)
        joined = np.mean([t > 0 for c in cuts if not c.left for t in c.cuts])
        people.append((writer, words))
        total.update(why)
        total["words"] += len(words)
        total["letters"] += sum(len(w["text"]) for w in words)
        print(f"{writer:10s} words {len(words):4d} letters {sum(len(w['text']) for w in words):5d} joined {joined:.2f} moved {moved:3d} left out {sum(why.values()):4d} {dict(why.most_common())}", flush=True)
    with open(a.out, "w", encoding="utf8") as f:
        for writer, words in sorted(people):
            f.write(json.dumps({"writer": "pc-" + writer, "source": "plucoll", "set": "tst" if writer in TEST else "trn", "words": words}, separators=(",", ":")) + "\n")
    print("all", dict(total.most_common()))


if __name__ == "__main__":
    main()
