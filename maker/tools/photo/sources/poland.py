"""Turns the filled-in forms of the Greater Poland handwriting set into clean pages with known text.

python -I poland.py FORM_DIR OUT_DIR MANIFEST PROCESSES ID_101_a.jpg ...
FORM_DIR holds the blank form as t-1.png to t-5.png (300 dpi). Every scan becomes OUT_DIR/101-a.jpg and one line of JSON in MANIFEST; pages that are in there already are skipped.
Only what was written into the table stays: printed lines, labels, the date, everything beside the table and what shines through from the back are painted over.
"""
import os, re, sys, time

os.environ["OPENBLAS_NUM_THREADS"] = "1"  # the pages are spread over processes instead
import numpy as np
from PIL import Image, ImageOps
from scipy import ndimage as nd

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import box, compose, paper_of, pen_level, pieces, run, streaks

# Where the lines of the blank form run, in pixels at 300 dpi. Every table row is a low strip with the printed labels and a high one to write in.
NINE = [127.5, 481.5, 836.5, 1190.5, 1544.5, 1899.5, 2253.5, 2607.5, 2962.5, 3316.5]
FIVE = [277.5, 867.5, 1458.5, 2049.5, 2639.5, 3230.5]
FORM = {
    "a": (NINE, [1313.5, 1374.5, 1612.5, 1673.5, 1911.5, 1973.5, 2211.5], ["A a Ą ą B b C c D", "d E e Ę ę F f G g", "H h I i J j K k L"]),
    "b": (NINE, [208.5, 269.5, 507.5, 568.5, 806.5, 868.5, 1106.5, 1167.5, 1405.5, 1466.5, 1705.5, 1766.5, 2004.5, 2065.5, 2303.5],
          ["l Ł ł M m N n O o", "Ó ó P p Q q R r S", "s Ś ś T t U u V v", "W w X x Y y Z z Ż", "ż Ź ź 0 1 2 3 4 5", "6 7 8 9 I II III IV V", "VI VII VIII IX X XI XII"]),
    "c": ([127.5, 774.5, 1421.5, 2069.5, 2716.5, 3363.5], [212.5, 270.5, 627.5, 685.5, 1041.5, 1113.5, 1469.5, 1541.5, 1898.5],
          ["Agata aktorką Barbara Bach baobab", "Celina część Ćmielów ćma Dorota", "drożdże Europa element Filip falafel", "Grzegorz grzałka Henryk hiacynt Ignacy"]),
    "d": (FIVE, [178, 236.5, 592.5, 650.5, 1007.5, 1065.5, 1421.5, 1486.5, 1842.5, 1907.5, 2264.5],
          ["imieniny Jędrzej jajko Krzysztof koń", "kończy Lila lalka Łukasz łączył", "Marzena mimiki Natalia narzędziem Olga", "około Ów ósmy Paweł propozycja", "Quasimodo quo Robert rotor ryś"]),
    "e": (FIVE, [178, 243.5, 599.5, 664.5, 1020.5, 1085.5, 1441.5, 1506.5, 1862.5],
          ["Stefan sąsiad Tytus trytytkę tynf", "Urszula uciec Warszawa wachta wymaż", "wyczyśćcie Yorku yeti Zbigniew zespół", "zazdrość zbieg żużel Źdźbło źródło"]),
}
MARGIN = 100  # paper left around the table, in pixels
SURE = 0.85  # agreement of the labels: 0.9 and more where the table is found right, up to 0.78 one column off


def load(file):
    im = Image.open(file, formats=["JPEG"])
    im.draft("RGB", (im.width // 2, im.height // 2))  # scanned at 600 dpi, needed at 300
    im = ImageOps.exif_transpose(im.convert("RGB"))
    return im if im.width > im.height else im.transpose(Image.Transpose.ROTATE_90)


def channels(im):
    r, g, b = (np.asarray(c) for c in im.split())
    top, low = np.maximum(np.maximum(r, g), b), np.minimum(np.minimum(r, g), b)
    return 255 - top, top - low, np.asarray(im.convert("L"))  # how black, how colourful, how light


# Finding the table

def lean_and_shares(dark):
    """The lean at which the level lines of the table fall into single rows, and then the share of dark pixels in every row."""
    block = 16
    h, n = dark.shape[0], dark.shape[1] // block
    cols = dark[:, : n * block].reshape(h, n, block).mean(2, dtype=np.float32)
    middle = (np.arange(n) + 0.5) * block - dark.shape[1] / 2

    def shares(c, lean, step):
        rows = np.arange(c.shape[0])[:, None] + np.round(lean * middle / step).astype(int)
        return np.take_along_axis(c, rows.clip(0, c.shape[0] - 1), 0).mean(1)

    def best(c, leans, step):
        return max(leans, key=lambda m: np.square(np.diff(shares(c, m, step))).sum())

    rough = cols[: h // 4 * 4].reshape(h // 4, 4, n).mean(1)
    lean = best(rough, np.arange(-0.064, 0.0641, 0.004), 4)
    lean = best(cols, np.arange(lean - 0.004, lean + 0.0041, 0.0005), 1)
    return lean, shares(cols, lean, 1)


def places(shares, lines, first, last):
    """The likeliest scales and offsets at which all lines of the form fall on dark rows. The next best is often one row or column off."""
    p = nd.maximum_filter1d(shares, 5)
    p = np.minimum(p, 0.5) + 0.1 * p
    scale, off = np.arange(0.92, 1.0405, 0.001), np.arange(first, last, 2)
    at = np.round(scale[:, None, None] * np.array(lines) + off[None, :, None]).astype(int)
    hit = np.where((at >= 0) & (at < len(p)), p[at.clip(0, len(p) - 1)], 0).mean(2)
    middle, out = scale[:, None] * np.mean(lines) + off, []
    for _ in range(3):
        i, j = np.unravel_index(hit.argmax(), hit.shape)
        out.append((float(hit[i, j]), float(scale[i]), float(off[j])))
        hit[np.abs(middle - middle[i, j]) < 30] = 0
    return out


def terms(u, v, degree):
    u, v = (np.asarray(u) - 1720) / 1720, (np.asarray(v) - 1240) / 1240
    return np.stack([u**i * v**j for i in range(degree + 1) for j in range(degree + 1 - i)], -1)


def fit(points, seen, degree):
    """Smooth function through the seen places that does not follow single wrong ones."""
    a, use = terms(points[:, 0], points[:, 1], degree), np.ones(len(seen), bool)
    for _ in range(4):
        c = np.linalg.lstsq(a[use], seen[use], rcond=None)[0]
        off = np.abs(a @ c - seen)
        use = off < max(0.8, 3 * np.median(off[use]))
    return c, float(np.sqrt(np.mean(off[use] ** 2)))


def follow(black, page, x, y):
    """Follows the printed lines from a first guess. Returns smooth functions x(u, v) and y(u, v) from the form to the scan, and how far the lines are from them."""
    xs, ys, _ = FORM[page]
    for reach, degree in ((24, 2), (6, 3)):
        off = np.arange(-reach, reach + 1)
        found = []
        for level in (True, False):
            points, seen = [], []
            for line in ys if level else xs:
                stops = xs if level else ys
                for p, q in zip(stops, stops[1:]):
                    along = np.linspace(p + 12, q - 12, 48)
                    u, v = (along, np.full(48, line)) if level else (np.full(48, line), along)
                    X, Y = x(u, v), y(u, v)
                    at = [Y + off[:, None], np.broadcast_to(X, (len(off), 48))] if level else [np.broadcast_to(Y, (len(off), 48)), X + off[:, None]]
                    share = np.minimum(nd.map_coordinates(black, at, order=1, output=np.float32), 200).mean(1)
                    k = int(share.argmax())
                    if share[k] < 60:
                        continue
                    near = slice(max(0, k - 3), k + 4)
                    weight = np.maximum(share[near] - 0.3 * share[k], 0)
                    points.append(((p + q) / 2, line) if level else (line, (p + q) / 2))
                    seen.append(float((Y if level else X).mean() + (weight * off[near]).sum() / weight.sum()))
            if len(seen) < 12:
                return None
            found.append(fit(np.array(points), np.array(seen), degree))
        (cy, ey), (cx, ex) = found
        x = lambda u, v, c=cx, d=degree: terms(u, v, d) @ c
        y = lambda u, v, c=cy, d=degree: terms(u, v, d) @ c
    return x, y, max(ex, ey)


def cells(page):
    """Rows of the table as (top of the label, its bottom, bottom of the row, [(text, left, right)]). The date takes two columns and has no text."""
    xs, ys, texts = FORM[page]
    for top, low, end, text in zip(ys[::2], ys[1::2], ys[2::2], texts):
        row = [(t, l, r) for t, l, r in zip(text.split(), xs, xs[1:])]
        yield top, low, end, row + [(None, xs[7], xs[9])] if len(row) == 7 else row


def likeness(black, form, page, x, y):
    """How well the labels in the scan agree with those of the blank form, 0 to 1. Tells a table that was found one row or column off."""
    out = []
    for top, low, _, row in cells(page):
        for _, left, right in row:
            u, v = np.meshgrid(np.arange(left + 12, right - 11, 2), np.arange(top + 10, low - 9, 2))
            want = nd.map_coordinates(form, [v, u], order=1, output=np.float32)
            # The place of the paper moves by up to two pixels, so both are blurred.
            want, have = (nd.gaussian_filter(a, 1.5) for a in (want, nd.map_coordinates(black, [y(u, v), x(u, v)], order=1, output=np.float32)))
            want, have = want - want.mean(), have - have.mean()
            out.append((want * have).sum() / np.sqrt((want**2).sum() * (have**2).sum() + 1))
    return float(np.median(out))


def find_table(black, page, form):
    """The best of several guesses where the table is: maps from the form to the scan, how far off they are and how well the labels agree."""
    xs, ys, _ = FORM[page]
    h, w = black.shape
    dark = black > 110
    lean_h, across = lean_and_shares(dark)
    lean_v, down = lean_and_shares(dark.T)
    upright, best = places(across, ys, -1400 if page == "a" else -300, 300), None
    guesses = sorted(((hy + hx, sx, tx, sy, ty) for hy, sy, ty in upright for hx, sx, tx in places(down, xs, -300, 300)), reverse=True)
    for _, sx, tx, sy, ty in guesses:
        # Both leans are measured from the middle of the picture.
        x = lambda u, v: sx * u + tx + lean_v * (sy * v + ty - h / 2)
        y = lambda u, v: sy * v + ty + lean_h * (sx * u + tx - w / 2)
        got = follow(black, page, x, y)
        if got:
            alike = likeness(black, form, page, *got[:2])
            if not best or alike > best["alike"]:
                best = dict(x=got[0], y=got[1], off=got[2], alike=alike)
            if alike > SURE:
                break
    return best


def flatten(im, table, page):
    """The table lying straight with its margin, at the size it has on paper, and the places of its lines."""
    xs, ys, _ = FORM[page]
    u, v, e = (xs[0] + xs[-1]) / 2, (ys[0] + ys[-1]) / 2, 200
    x, y = table["x"], table["y"]
    dx = np.array([x(u + e, v) - x(u - e, v), x(u, v + e) - x(u, v - e)]) / (2 * e)
    dy = np.array([y(u + e, v) - y(u - e, v), y(u, v + e) - y(u, v - e)]) / (2 * e)
    s = float(np.sqrt(abs(dx[0] * dy[1] - dx[1] * dy[0])))
    size = round(s * (xs[-1] - xs[0])) + 2 * MARGIN, round(s * (ys[-1] - ys[0])) + 2 * MARGIN
    cuts = [np.unique(np.append(np.arange(0, n, 96), n)) for n in size]
    gx, gy = np.meshgrid((cuts[0] - 0.5 - MARGIN) / s + xs[0], (cuts[1] - 0.5 - MARGIN) / s + ys[0])
    X, Y = x(gx, gy) + 0.5, y(gx, gy) + 0.5
    mesh = [((int(cuts[0][i]), int(cuts[1][j]), int(cuts[0][i + 1]), int(cuts[1][j + 1])),
             (X[j, i], Y[j, i], X[j + 1, i], Y[j + 1, i], X[j + 1, i + 1], Y[j + 1, i + 1], X[j, i + 1], Y[j, i + 1]))
            for j in range(len(cuts[1]) - 1) for i in range(len(cuts[0]) - 1)]
    flat = im.transform(size, Image.Transform.MESH, mesh, Image.Resampling.BICUBIC, fillcolor=(255, 255, 255))
    return flat, s, [MARGIN + s * (a - xs[0]) for a in xs], [MARGIN + s * (a - ys[0]) for a in ys]


# Taking the print away

def band(black, at, reach=5, step=60):
    """First and last row that the printed line near row `at` darkens, for every column. The line wobbles a little."""
    top, n = int(round(at)) - reach, black.shape[1] // step
    piece = black[top : top + 2 * reach + 1, : n * step].reshape(-1, n, step)
    level = np.median(nd.maximum_filter1d(piece, 3, axis=0)[:, :, ::2], axis=2) > 40  # one row of rim on both sides
    first = np.where(level.any(0), level.argmax(0), reach - 2)
    last = np.where(level.any(0), 2 * reach - level[::-1].argmax(0), reach + 2)
    # Where the line steps up or down both steps are covered.
    first, last = nd.minimum_filter1d(first, 3), nd.maximum_filter1d(last, 3)
    wide = lambda v: np.pad(np.repeat(v, step), (0, black.shape[1] - n * step), mode="edge") + top
    return wide(first), wide(last)


def bridge(light, first, last, keep, reach=14):
    """Fills the rows between first and last of every column in place. A pen stroke goes on in the direction in which it leaves on the other side."""
    w = light.shape[1]
    x = np.arange(w)
    above, below = light[first - 1, x].astype(np.float32), light[last + 1, x].astype(np.float32)
    # Only near ink there is a direction to look for.
    least = nd.minimum_filter1d(np.minimum(above, below), 2 * reach + 1)
    busy = np.flatnonzero(least < np.median(np.minimum(above, below)) - 18)
    a, b = np.pad(above, 2 * reach, mode="edge"), np.pad(below, 2 * reach, mode="edge")
    d = np.arange(-reach, reach + 1, dtype=np.float32)[:, None]
    look, cost = busy[None] + 2 * reach, 2.5 * np.abs(d)
    for row in range(first.min(), last.max() + 1):
        f = ((row - first + 1) / (last - first + 2)).astype(np.float32)
        fill = (1 - f) * above + f * below
        if len(busy):
            g = f[busy]
            up, down = a[look - np.rint(d * g).astype(np.int32)], b[look + np.rint(d * (1 - g)).astype(np.int32)]
            k = (nd.uniform_filter1d(np.abs(up - down), 7, axis=1) + cost).argmin(0)[None]
            fill[busy] = (1 - g) * np.take_along_axis(up, k, 0)[0] + g * np.take_along_axis(down, k, 0)[0]
        use = ~keep[row] & (row >= first) & (row <= last)
        light[row, use] = np.rint(fill[use]).clip(0, 255)


def label_mask(form, page, scale, black):
    """Where the printed labels stand."""
    x0, y0 = FORM[page][0][0] - MARGIN / scale, FORM[page][1][0] - MARGIN / scale
    h, w = black.shape
    print_ = np.asarray(Image.fromarray(form).resize((w, h), Image.Resampling.BILINEAR, box=(x0, y0, x0 + w / scale, y0 + h / scale)))
    mask = np.zeros(black.shape, bool)
    for top, low, _, row in cells(page):
        for _, left, right in row:
            a, b = int((top - y0) * scale) + 8, int((low - y0) * scale) - 6
            c, d = int((left - x0) * scale) + 9, int((right - x0) * scale) - 7
            cols = np.flatnonzero(print_[a:b, c:d].max(0) > 40)
            c, d = max(c, c + cols[0] - 6), min(d, c + cols[-1] + 7)
            want = print_[a:b, c:d].astype(np.float32)
            zero, best = want - want.mean(), (-1, 0, 0, 0)
            for dy in range(-4, 5):
                for dx in range(-4, 5):
                    have = black[a + dy : b + dy, c + dx : d + dx].astype(np.float32)
                    have -= have.mean()
                    best = max(best, (float((zero * have).sum() / np.sqrt((have**2).sum() + 1)), -abs(dy) - abs(dx), dy, dx))
            dy, dx = best[2:]
            mask[a + dy : b + dy, c + dx : d + dx] |= want > 40
    return box(mask, 2) > 0


# Keeping the ink

def faint(rest, ink, dark, pen):
    """What of the rest are dots, accents and thin ends of strokes: the farther away from sure ink, the darker it has to be."""
    k = 4
    h, w = (n // k * k for n in ink.shape)
    far = k * nd.distance_transform_edt(~ink[:h, :w].reshape(h // k, k, w // k, k).any((1, 3)))
    names, size, top = pieces(rest, dark)
    y, x = np.nonzero(rest)
    gap = np.full(len(size), 999.0)
    np.minimum.at(gap, names[y, x], far[np.minimum(y // k, h // k - 1), np.minimum(x // k, w // k - 1)])
    good = (size >= 8) & (gap <= 60) & (top >= (0.25 + gap / 200) * pen)
    good[0] = False
    return good[names]


def ink_of(light, paper, colour, places, whole, date, labels):
    """Mask of the handwriting. Everything pale (shining through from the back, folds, scanner streaks) and everything that is not in the table is left out."""
    dark = np.maximum(paper, light) - light
    core, noise = box(dark, 1), streaks(dark)
    pen = pen_level(np.where(core > noise, dark, 0), core)
    if not pen:
        return np.zeros(light.shape, bool), 0, False
    tint = 10 * box(colour, 1).astype(np.uint16) > 3 * core.astype(np.uint16)
    # Streaks are fine dashes, so on average over a few pixels they are much paler than ink.
    body = (dark > max(22, 0.18 * pen)) & (core > np.minimum(noise, int(0.5 * pen)))

    def strong(mask):
        names, size, top = pieces(mask, core)
        good = (size >= 12) & (top >= 0.5 * pen)
        good[0] = False
        return good[names]

    coloured, plain = strong(body & tint), strong(body & ~tint)
    filled = [coloured[p].sum() > 60 for p in places]
    is_coloured = sum(filled) > 0.5 * len(places)
    # With a coloured pen, whatever is black or grey is print, dirt or streaks, except in a cell that was filled with another pen.
    any_colour = np.full(light.shape, not is_coloured)
    for p, seen in zip(places, filled):
        any_colour[p] |= not seen
    mask = coloured | plain & any_colour
    mask |= faint(body & (tint | any_colour) & ~mask, mask, dark, pen)
    names, size, _ = pieces(mask)
    count = lambda part: np.bincount(names[part].ravel(), minlength=len(size))
    keep = count(whole) > 0.5 * size
    if date:
        cell, above = date
        keep &= count(cell) + count(above) < 0.4 * size
    if not is_coloured:
        # Rests of labels: small pieces right beside one.
        keep &= (count(labels) == 0) | (size > 150)
    keep[0] = False
    mask = keep[names]
    if date:
        mask[cell] = False
    return mask, pen, is_coloured


def clean(im, table, page, form):
    """The cleaned page and its writing rows for the manifest."""
    flat, s, xs, ys = flatten(im, table, page)
    black, colour, light = channels(flat)
    paper = paper_of(light)
    # A coloured pen can be told from the print, also right beside a line.
    seen = (colour > 30) & (black < 100)
    labels = label_mask(form, page, s, black)
    light = np.where(labels & ~seen, paper, light)
    for y in ys:
        bridge(light, *band(black, y), seen)
    light, turned = light.T.copy(), black.T
    for x in xs:
        bridge(light, *band(turned, x), seen.T)
    light = light.T.copy()

    at_x, at_y = ({u: round(p) for u, p in zip(form_at, at)} for form_at, at in zip(FORM[page], (xs, ys)))
    rows = [(at_y[top], at_y[low], at_y[end], [(t, at_x[l], at_x[r]) for t, l, r in row]) for top, low, end, row in cells(page)]
    whole = np.s_[rows[0][0] - 4 : rows[-1][2] + 5, rows[0][3][0][1] - 4 : rows[0][3][-1][2] + 5]
    date = None
    if page == "b":
        top, low, end, (*_, (_, l, r)) = rows[-1]
        date = np.s_[low : end + 5, l : r + 5], np.s_[top:low, l : r + 5]
    places = [np.s_[low + 4 : end - 3, l + 4 : r - 3] for _, low, end, row in rows for t, l, r in row if t]
    mask, pen, coloured = ink_of(light, paper, colour, places, whole, date, box(labels, 1) > 0)
    out = compose(light, paper, mask)
    if date:
        out[date[0]] = paper[date[0]]
    return out, texts(np.maximum(paper, out) - out > 30, rows, page), f"scale {s:.3f} pen {pen}{' coloured' if coloured else ''}"


# What is written where

def things(ink, gap, marks=False):
    """The separate letters in a cell as (width, height, ink) when pieces up to `gap` pixels apart belong together, with `marks` also accents with the letter below."""
    names, n = nd.label(box(ink, gap // 2) > 0 if gap else ink, np.ones((3, 3)))
    size = np.bincount(names[ink], minlength=n + 1)
    boxes = [(s[1].start, s[0].start, s[1].stop, s[0].stop, size[i]) for i, s in enumerate(nd.find_objects(names), 1) if size[i] >= 20]
    if not boxes:
        return []
    tall, most = max(b[3] - b[1] for b in boxes), max(b[4] for b in boxes)
    boxes = [b for b in boxes if b[3] - b[1] >= 0.45 * tall or b[4] >= 0.4 * most]
    group = list(range(len(boxes)))
    for i, a in enumerate(boxes):
        for j, b in enumerate(boxes[:i]):
            over = lambda k: (min(a[k + 2], b[k + 2]) - max(a[k], b[k])) / min(a[k + 2] - a[k], b[k + 2] - b[k])
            # Strokes of one letter that do not touch lie beside each other, a mark is smaller than its letter.
            if over(0) >= 0.4 and (over(1) >= 0.3 or marks and min(a[4], b[4]) < 0.6 * max(a[4], b[4])):
                group = [group[j] if g == group[i] else g for g in group]
    out = []
    for one in set(group):
        x0, y0, x1, y1, ink = zip(*(b for b, g in zip(boxes, group) if g == one))
        out.append((max(x1) - min(x0), max(y1) - min(y0), int(sum(ink))))
    return out


def repeats(found, text, roman):
    """How often a letter or Roman numeral stands in its cell, going by the separate things there, and whether they really look like that."""
    bars = [f for f in found if roman and f[0] > 2 * f[1]]  # many people draw one above and below a numeral
    ink = [f[2] for f in found if f not in bars]
    strokes = len(text) if roman else 1
    n, left = divmod(len(ink), strokes)
    # The same letter takes about the same ink every time, a struck out one or two that touch take far more.
    return n, n > 0 and not left and not bars and (strokes > 1 or max(ink) < 1.8 * min(ink))


def texts(written, rows, page):
    """The writing rows for the manifest, `written` is true wherever the cleaned page is dark. The form asks for every letter and number three times and for every word once, but some people wrote all letters or numerals once.
    A cell gets `seen`, the number of separate things in it, where they do not look like its text: struck out tries, letters that touch, one too many or too few, bars at Roman numerals."""
    out, counted = [], []
    for i, (top, low, end, row) in enumerate(rows):
        line = []
        for t, l, r in row:
            # From the middle of the label row on, so that accents count and tails of the row above do not.
            ink = written[(top + low) // 2 : end, l:r]
            if not t or ink.sum() < 60:
                continue
            line.append(dict(text=t, x0=l, x1=r))
            if page in "ab":
                roman = page == "b" and (i == 6 or i == 5 and t in "I II III IV V".split())
                found = [things(ink, gap, marks) for marks in {False, t in "ĄąĘęŁłÓóŚśŻżŹźij"} for gap in (4, 0, 8, 12)]
                counted.append((line[-1], roman, found, [repeats(f, t, roman) for f in found]))
        out.append(dict(y0=low, y1=end, cells=line))
    for kind in (False, True):
        some = [c for c in counted if c[1] == kind]
        # Letters and numerals of a single stroke show best how often this person wrote them. Three joined letters are one wide thing.
        votes = [(tries[0][0], max(found[0], key=lambda f: f[1])) for cell, _, found, tries in some if len(cell["text"]) == 1 and found[0]]
        once = [w / h for n, (w, h, _) in votes if n == 1]
        usual = 1 if len(once) > sum(n == 3 for n, _ in votes) and np.median(once) < 1.3 else 3
        for cell, _, found, tries in some:
            cell["text"] = (" " if kind else "").join([cell["text"]] * usual)
            if (usual, True) not in tries:
                cell["seen"] = len(found[0])
    return out


def one_page(job):
    """Cleans one scan. Returns its line for the manifest, or None, and a line for the log."""
    file, out = job
    t0 = time.process_time()
    who, page = re.search(r"ID_(\d+)_([a-e])\.jpg$", file).groups()
    try:
        im, best = load(file), 0
        # A few scans lie upside down or were saved under the letter of another page.
        for page, turn in ((p, t) for p in sorted("abcde", key=lambda p: p != page) for t in (False, True)):
            upright = im.transpose(Image.Transpose.ROTATE_180) if turn else im
            table = find_table(channels(upright)[0], page, FORMS[page])
            best = max(best, table["alike"] if table else 0)
            if best > SURE:
                break
        else:
            return None, f"{os.path.basename(file)} FAILED: table not found, labels agree {best:.2f}"
        light, rows, about = clean(upright, table, page, FORMS[page])
    except Exception as e:  # one broken scan must not end the run
        return None, f"{os.path.basename(file)} FAILED: {type(e).__name__} {e}"
    name = f"{who}-{page}.jpg"
    Image.fromarray(light).save(f"{out}/{name}", quality=92, dpi=(300, 300))
    line = dict(file=f"poland/{name}", writer=f"pl{who}", source="poland", set="tst" if int(who) % 5 == 0 else "trn", rows=rows)
    return line, f"{name} lines off {table['off']:.2f} labels agree {table['alike']:.2f} {about} {time.process_time() - t0:.1f} s"


def main():
    global FORMS
    _, form, out, manifest, processes, *files = sys.argv
    FORMS = {p: 255 - np.asarray(Image.open(f"{form}/t-{i}.png").convert("L")) for i, p in enumerate("abcde", 1)}
    run(one_page, [(f, out) for f in files], [f"poland/{f[-9:-6]}-{f[-5]}.jpg" for f in files], manifest, int(processes))


if __name__ == "__main__":
    main()
