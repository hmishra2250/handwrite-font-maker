"""Makes photos of filled-in sheets with known answers, for testing the sheet reader.

  python -I make_photos.py PRINT_FOLDER OUT --count 12 --seed 1 [--set tst] [--sheet basic] [--page 1] [--kind KIND]

KIND is a pen (felt, gel, ball, pencil, marker), a printer (colour, laser, faint), something that makes it harder (small,
far, blurry, dim, shadow, tilted, curled, folded, cut, wild), neat, blank, large, scan or tablet, or several of these, such
as small+dim+ball. Everything it does not say is a mixture.

PRINT_FOLDER holds what tools/sheet/make.ts wrote. The real PDF is drawn at 600 dpi, as an ink-jet or as a black and
white laser printer would put it on paper; real people's pen strokes (UJI Pen Characters v2, Prat et al. 2008, CC BY 4.0)
go into the boxes, with some carelessness; then the page is bent, lit, photographed and saved as JPEG in software. A JSON
file next to each photo holds the true strokes in the sheet's own millimetres.
"""
import argparse, importlib.util, json, math, subprocess, unicodedata
from pathlib import Path
import cv2
import numpy as np

spec = importlib.util.spec_from_file_location("photos", Path(__file__).parent.parent / "photo" / "make_photos.py")
base = importlib.util.module_from_spec(spec)
spec.loader.exec_module(base)
smooth, arc, noise, INKS = base.smooth, base.arc, base.noise, base.INKS
PAPER = {"a4": (210, 297), "letter": (215.9, 279.4)}


def drawn(ch, rng, h):
    """Characters the dataset lacks, the way people draw them. x-height 1, y up; h is the height of tall letters."""
    L = lambda *p: np.array(p, float)
    c = h * .8
    accent = {"\u0300": [L([.2, 1.55], [.5, 1.25])], "\u0301": [L([.3, 1.25], [.6, 1.6])], "\u0302": [L([.12, 1.25], [.4, 1.55], [.68, 1.25])],
              "\u0303": [L([.05, 1.3], [.25, 1.45], [.5, 1.3], [.72, 1.45])], "\u0308": [L([.2, 1.4], [.21, 1.4]), L([.6, 1.4], [.61, 1.4])], "\u030a": [arc(.4, 1.45, .16, .16, 90, 440, 14)], "\u0327": [np.vstack([L([.45, 0]), arc(.42, -.22, .16, .14, 60, -150, 10)])]}
    shapes = {
        "&": [np.vstack([L([.95, .1]), L([.25, .72 * h]), arc(.45, .82 * h, .2, .16 * h, 190, -20, 12), L([.42, .5 * h]), arc(.36, .22 * h, .32, .22 * h, 95, 330, 16), L([.95, .55 * h])])],
        "#": [L([.3, 0], [.45, c]), L([.65, 0], [.8, c]), L([.08, .3 * c], [.98, .34 * c]), L([.12, .66 * c], [1.02, .7 * c])],
        "+": [L([.4, .12], [.4, .88]), L([0, .5], [.8, .5])], "=": [L([0, .68], [.75, .68]), L([0, .36], [.75, .36])], "/": [L([0, -.1], [.62, h])], "\\": [L([0, h], [.62, -.1])],
        "*": [L([.3, .55 * h], [.3, h]), L([.08, .66 * h], [.52, .9 * h]), L([.08, .9 * h], [.52, .66 * h])], "|": [L([0, h], [0, -.3])], "_": [L([0, -.12], [1.7, -.14])],
        "~": [L([0, .5], [.25, .68], [.6, .45], [.9, .62])], "^": [L([.0, .85 * h], [.3, 1.1 * h], [.6, .85 * h])], "`": [L([0, 1.05 * h], [.25, .85 * h])],
        "[": [L([.4, h], [0, h], [0, -.15], [.4, -.15])], "]": [L([0, h], [.4, h], [.4, -.15], [0, -.15])],
        "{": [L([.5, h], [.28, .95 * h], [.3, .6 * h], [.05, .42 * h], [.3, .25 * h], [.28, -.1], [.5, -.18])], "}": [L([0, h], [.22, .95 * h], [.2, .6 * h], [.45, .42 * h], [.2, .25 * h], [.22, -.1], [0, -.18])],
        "₹": [L([0, c], [.8, c]), L([0, .72 * c], [.8, .72 * c]), np.vstack([L([.1, c]), arc(.25, .72 * c, .35, .28 * c, 80, -80, 12), L([.05, .44 * c]), L([.7, 0])])],
        "«": [L([.3, .8], [0, .5], [.3, .2]), L([.7, .8], [.4, .5], [.7, .2])], "»": [L([0, .8], [.3, .5], [0, .2]), L([.4, .8], [.7, .5], [.4, .2])], "‹": [L([.3, .8], [0, .5], [.3, .2])], "›": [L([0, .8], [.3, .5], [0, .2])],
        "–": [L([0, .5], [1, .5])], "—": [L([0, .5], [1.8, .52])], "·": [L([0, .6], [.01, .6])], "…": [L([0, 0], [.01, 0]), L([.4, 0], [.41, 0]), L([.8, 0], [.81, 0])], "°": [arc(.2, h * .85, .2, .2, 90, 440, 14)],
        "£": [np.vstack([arc(.55, .72 * c, .28, .26 * c, 20, 200, 12), L([.32, .1]), L([.05, 0]), L([.8, 0])]), L([.08, .45 * c], [.6, .45 * c])], "ß": [np.vstack([L([0, 0]), L([0, 1.1]), arc(.3, 1.2, .3, .35, 180, -60, 12), L([.35, .85]), arc(.35, .42, .35, .42, 80, -110, 14)])],
        "ø": [arc(.4, .5, .4, .5, 90, 450, 24), L([.0, -.1], [.85, 1.1])], "Ø": [arc(.5, .5 * c, .5, .5 * c, 90, 450, 24), L([.0, -.1], [1.05, 1.1 * c])],
    }
    parts = unicodedata.normalize("NFD", ch)
    if ch in shapes:
        out = shapes[ch]
    elif len(parts) == 2 and parts[1] in accent:
        return parts[0], accent[parts[1]]
    else:
        return None, None
    made = []
    for s in out:
        s = smooth(s) if len(s) > 2 else np.column_stack([np.linspace(s[0, k], s[1, k], 16) for k in (0, 1)])
        t = np.linspace(0, 1, len(s))[:, None]
        made.append(s + rng.normal(0, .03, (1, 2)) + np.sin(t * math.pi * rng.uniform(.6, 1.6)) * rng.normal(0, .035, (1, 2)))
    return None, made


def strokes_for(ch, take, person, rng):
    chars = person["chars"]
    if ch in chars:
        return [smooth(t) for t in chars[ch][take % len(chars[ch])]]
    bottom, more = drawn(ch, rng, person["tall"])
    if bottom and bottom in chars:  # an accent on one of the person's own letters
        own = strokes_for(bottom, take, person, rng)
        if bottom in "ij":
            own = [t for t in own if t[:, 1].max() - t[:, 1].min() > .3] or own
        at = np.vstack(own)
        low = more[0][:, 1].min() < 0
        up = 0 if low else max(0, at[:, 1].max() - 1.05)
        return own + [smooth(np.repeat(t, 8, axis=0) if len(t) < 3 else t) + [(at[:, 0].min() + at[:, 0].max()) / 2 - .4, up] for t in more]
    return more


def fill_in(page, person, rng, kinds):
    """Strokes for every box in the sheet's millimetres, y down, with the carelessness people have. None for a box left empty."""
    wild = "wild" in kinds  # large letters that run into their neighbours
    xh = float(np.clip(np.exp(rng.normal(math.log(4.0), .15)), 2.7, 5.6)) if not wild else rng.uniform(5.2, 6.8)
    lift, seen, out = rng.normal(0, .3), {}, []
    skip = rng.uniform(0, .06) if rng.random() < .5 else 0
    for k, c in enumerate(page["cells"]):
        take = seen.get(c["ch"], 0)
        seen[c["ch"]] = take + 1
        s = None if rng.random() < skip else strokes_for(c["ch"], take, person, rng)
        if s is None:
            out.append(None)
            continue
        size, dx, dy, kind = xh * rng.normal(1, .05), rng.normal(0, .7), lift + rng.normal(0, .22), "plain"
        if "neat" not in kinds:
            r = rng.random()
            if r < .04:
                size, kind = size * rng.uniform(1.3, 1.6), "big"
            elif r < .07:
                size, kind = size * rng.uniform(.55, .7), "tiny"
            elif r < .11:
                dy, kind = dy + rng.choice([-1, 1]) * rng.uniform(1.0, 2.2), "off the line"
            elif r < .15:
                dx, kind = rng.choice([-1, 1]) * 9, "at the edge"
        a = rng.normal(0, .025)
        turn = size * np.array([[math.cos(a), -math.sin(a)], [math.sin(a), math.cos(a)]])
        s = [t @ turn.T for t in s]
        x0, x1 = min(t[:, 0].min() for t in s), max(t[:, 0].max() for t in s)
        # Nobody writes far into the next box: what does not fit is moved back until it pokes out by a little. Narrow
        # letters stay a little away from the side.
        room = max(0, min(c["w"] / 2 - (x1 - x0) / 2 + (1.5 if wild else .3), c["w"] / 2 - 1.5))
        dx = float(np.clip(dx * (3 if wild else 1), -room, room))
        cx, by = c["x"] + c["w"] / 2 + dx, c["y"] + ROW["base"] - dy
        out.append({"kind": kind, "strokes": [np.column_stack([t[:, 0] - (x0 + x1) / 2 + cx, by - t[:, 1]]) for t in s]})
    return out, xh


blanks = {}


def blank(folder, sheet, page, paper, printer):
    """The empty sheet on paper at 600 dpi, how much light it throws back. A laser printer makes greys from black dots."""
    key = (sheet, page, paper, printer)
    if key not in blanks:
        out = subprocess.run(["pdftoppm", "-r", "600", "-f", str(page), "-l", str(page), f"{folder}/{sheet}-{paper}.pdf"], capture_output=True, check=True).stdout
        img = cv2.imdecode(np.frombuffer(out, np.uint8), cv2.IMREAD_COLOR)
        if printer != "colour":
            g = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY).astype(np.float32) / 255
            if printer == "faint":  # an empty cartridge: pale tints do not come out at all
                g[(g > .8)] = 1
                g = np.where(g < 1, .25 + .75 * g, g)
            else:
                y, x = np.mgrid[0 : g.shape[0], 0 : g.shape[1]].astype(np.float32)
                u, v = (x + y) * math.pi / 5.64, (x - y) * math.pi / 5.64
                screen = .5 + .25 * (np.cos(u) + np.cos(v))
                g = np.where(g > .97, 1, (g > screen * .98 + .01).astype(np.float32))
            img = cv2.merge([(g * 255).astype(np.uint8)] * 3)
        blanks[key] = img
    return blanks[key]


def clutter(img, rng, corners, cam):
    """Things on the desk around the sheet: a mug seen from above, coins, a pen, another paper."""
    h, w = img.shape[:2]
    inside = lambda x, y, r: cv2.pointPolygonTest(corners.reshape(-1, 1, 2).astype(np.float32), (float(x), float(y)), True) > -r
    for _ in range(int(rng.integers(0, 5))):
        what = rng.choice(["mug", "coin", "paper", "pen"], p=[.25, .35, .2, .2])
        x, y = rng.uniform(0, w), rng.uniform(0, h)
        r = {"mug": 42, "coin": rng.uniform(9, 13), "paper": 60, "pen": 5}[what] * cam
        if inside(x, y, r * 1.1):
            continue
        p = (int(x), int(y))
        if what == "mug":
            cv2.circle(img, p, int(r), (.93, .95, .96), -1, cv2.LINE_AA)
            cv2.circle(img, p, int(r * .9), (.08, .13, .2), -1, cv2.LINE_AA)
            cv2.circle(img, (p[0] + int(r * .3), p[1] - int(r * .3)), int(r * .1), (.5, .55, .6), -1, cv2.LINE_AA)
        elif what == "coin":
            cv2.circle(img, p, int(r), (.45, .55, .62), -1, cv2.LINE_AA)
            cv2.circle(img, p, int(r * .86), (.3, .4, .46), max(1, int(cam * .5)), cv2.LINE_AA)
            cv2.circle(img, p, int(r * .35), (.25, .33, .4), -1, cv2.LINE_AA)
        elif what == "paper":
            box = cv2.boxPoints(((x, y), (r * 2, r * 1.4), rng.uniform(0, 90)))
            cv2.fillConvexPoly(img, box.astype(np.int32), (.86, .9, .91), cv2.LINE_AA)
        else:
            a = rng.uniform(0, 6.28)
            q = (int(x + 60 * cam * math.cos(a)), int(y + 60 * cam * math.sin(a)))
            if not inside(*q, r):
                cv2.line(img, p, q, (.12, .1, .1), max(2, int(5 * cam)), cv2.LINE_AA)


def scan(img, rng):
    """A flatbed scanner with a white lid, or a phone's scanning app, which cuts the page out and makes the paper white."""
    h, w = img.shape[:2]
    app = rng.random() < .5
    a, room = math.radians(rng.normal(0, .3 if app else .9)), 0 if app else int(rng.uniform(0, .05) * w)
    M = np.array([[math.cos(a), -math.sin(a), room + rng.normal(0, 4)], [math.sin(a), math.cos(a), room + rng.normal(0, 4)]], np.float32)
    img = cv2.warpAffine(img, M, (w + 2 * room, h + 2 * room), flags=cv2.INTER_LINEAR, borderValue=(.97, .97, .97))
    img = cv2.GaussianBlur(img, (0, 0), rng.uniform(.5, .9))
    if app:
        img = (img - .12) / .78
    if rng.random() < .4:  # in shades of grey
        img = np.repeat(img @ np.array([[.114], [.587], [.299]], np.float32), 3, axis=2)
    return (np.clip(img + rng.normal(0, .006, img.shape).astype(np.float32), 0, 1) * 255).astype(np.uint8)


def screenshot(img, rng):
    """A page exported from a note-taking app, or a picture of the screen with the app's own bars around it."""
    out = (np.clip(img, 0, 1) * 255).astype(np.uint8)
    if rng.random() < .5:
        return out
    h, w = out.shape[:2]
    top, side = int(.05 * h), int(rng.uniform(0, .15) * w)
    screen = np.full((h + 2 * top, w + 2 * side, 3), 40 if rng.random() < .5 else 235, np.uint8)
    screen[top : top + h, side : side + w] = out
    for k in range(9):  # round buttons in the bar
        cv2.circle(screen, (int((k + 1) * w / 10), top // 2), top // 4, (200, 120, 60), -1 if k % 2 else 3, cv2.LINE_AA)
    return screen


def photo(folder, info, sheet, number, person, seed, kinds):
    kinds, one_of = set(kinds.split("+")), lambda *names: next((n for n in names if n in kinds), None)
    rng = np.random.default_rng(seed)
    page = info["pages"][number - 1]
    paper = rng.choice(["a4", "letter"], p=[.7, .3])
    printer = one_of("laser", "faint", "colour") or rng.choice(["colour", "laser"], p=[.55, .45])
    tablet = "tablet" in kinds  # filled in with a stylus in the PDF itself: no paper and no camera
    if tablet:
        printer = "colour"
    real = paper if tablet or rng.random() > .1 else ("letter" if paper == "a4" else "a4")  # printed on the other paper by mistake
    pen = one_of("felt", "ball", "pencil", "marker", "gel") or rng.choice(["felt", "gel", "ball", "pencil", "marker"], p=[.27, .3, .28, .09, .06])
    if tablet:
        pen = "stylus"
    pw, ph = PAPER[real]
    dw, dh = PAPER[paper]
    grow = min(pw / dw, ph / dh) * (1 if tablet or rng.random() < .5 else rng.uniform(.93, 1))
    if real != paper:
        grow = min(pw / dw, ph / dh) * .96
    shift = np.array([(pw - dw * grow) / 2, (ph - dh * grow) / 2]) + (rng.normal(0, .7, 2) if grow < .999 else 0)
    corner = shift + grow * np.array([(dw - AREA["w"]) / 2, (dh - AREA["h"]) / 2])  # where the sheet's own millimetres start
    letters, xh = ([None] * len(page["cells"]), 0) if "blank" in kinds else fill_in(page, person, rng, kinds)

    # The camera first, so that the page is drawn no larger than the photo needs.
    long, short = {"small": (1600, 1200), "large": (4032, 3024)}.get(one_of("small", "large")) or [(4032, 3024), (3264, 2448), (2048, 1536), (1600, 1200)][rng.choice(4, p=[.4, .25, .15, .2])]
    ow, oh = (short, long) if rng.random() < .8 else (long, short)
    turned = rng.random() < (.12 if (ow < oh) else 1)  # the sheet lies sideways in the picture
    fw, fh = (ph, pw) if turned else (pw, ph)
    fill = rng.uniform(.78, 1.0) if "far" not in kinds else rng.uniform(.5, .65)
    cam = min(ow / fw, oh / fh) * fill  # photo pixels per millimetre of paper
    px = float(np.clip(cam * 1.3, 8, 15))
    if kinds & {"scan", "tablet"}:
        px = cam = float(rng.choice([150, 200, 300] if "scan" in kinds else [132, 150, 200, 264])) / 25.4
    H, W = int(ph * px), int(pw * px)

    print600 = blank(folder, sheet, number, paper, printer)
    k = 25.4 / 600 * grow * px
    M = np.array([[k, 0, shift[0] * px], [0, k, shift[1] * px]], np.float32)
    small = cv2.resize(print600, (int(print600.shape[1] * k), int(print600.shape[0] * k)), interpolation=cv2.INTER_AREA)
    k2 = small.shape[1] / print600.shape[1]
    printed = cv2.warpAffine(small, np.array([[k / k2, 0, M[0, 2]], [0, k / k2, M[1, 2]]], np.float32), (W, H), flags=cv2.INTER_LINEAR, borderValue=(255, 255, 255)).astype(np.float32) / 255
    if printer == "colour" and not tablet:
        printed = 1 - (1 - printed) * rng.uniform(.82, 1.0)

    # Pen strokes: how much of the paper the ink covers.
    r0 = {"felt": rng.uniform(.27, .45), "gel": rng.uniform(.22, .34), "ball": rng.uniform(.17, .27), "pencil": rng.uniform(.22, .34), "marker": rng.uniform(.5, .75), "stylus": rng.uniform(.25, .6)}[pen] / 2 * 1.35
    cover = np.zeros((H, W), np.uint8)
    for L in letters:
        if not L:
            continue
        for s in L["strokes"]:
            s = s * grow + corner
            d = np.r_[0, np.cumsum(np.hypot(*np.diff(s, axis=0).T))]
            if d[-1] < r0 * .3:
                pts, r = s[:1], np.array([r0 * 1.15])
            else:
                q = np.linspace(0, d[-1], max(2, int(d[-1] * px / 1.6)))
                pts = np.column_stack([np.interp(q, d, s[:, j]) for j in (0, 1)])
                r = r0 * (1 + (.04 if tablet else .12) * np.interp(q, np.linspace(0, d[-1], 9), rng.normal(0, 1, 9)))
            for (x, y), rr in zip(pts * px, r * px):
                cv2.circle(cover, (int(x * 16), int(y * 16)), max(8, int(rr * 16) - 8), 255, -1, cv2.LINE_AA, 4)  # OpenCV paints circles half a pixel too large
    c = cover.astype(np.float32) / 255
    if pen == "ball":
        c *= np.clip(.86 + .12 * noise(rng, H, W, 5) + .06 * noise(rng, H, W, 60), .35, 1)
    if pen == "pencil":
        c *= np.clip(.62 + .22 * noise(rng, H, W, 3) + .1 * noise(rng, H, W, 40), .1, 1)
    if pen in ("felt", "gel"):
        c *= np.clip(.94 + .04 * noise(rng, H, W, 24), .7, 1)
    colour = "grey" if pen == "pencil" else rng.choice(["black", "blue", "navy", "red"], p=[.55, .27, .15, .03])
    ink = np.array(INKS[colour], np.float32) / 255
    shade = np.array([rng.uniform(.93, .99), rng.uniform(.96, .995), .99], np.float32)
    img = printed if tablet else printed * shade * (1 + .008 * noise(rng, H, W, 3) + .008 * noise(rng, H, W, 30))[..., None]
    img *= 1 - c[..., None] * (1 - ink)
    del c, cover, printed
    truth = {
        "sheet": sheet, "page": number, "paper": paper, "printer": str(printer), "pen": str(pen), "ink": str(colour), "xh": round(xh, 2), "penWidth": round(2 * r0 / grow, 3), "pixelsPerMm": round(cam * grow, 2),
        "letters": [{"cell": i, "ch": page["cells"][i]["ch"], "kind": L["kind"], "strokes": [np.round(s, 2).tolist() for s in L["strokes"]]} if L else None for i, L in enumerate(letters)],
    }
    if kinds & {"scan", "tablet"}:
        out = (screenshot if tablet else scan)(img, rng)
        return out, {**truth, "size": [out.shape[1], out.shape[0]], "desk": "tablet" if tablet else "scan", "tilt": [0, 0, 0]}, 95 if tablet else int(rng.integers(70, 92))

    # Bent paper: a smooth shift of every point, sometimes a curled corner or a fold.
    amp, p1, p2 = (rng.uniform(0, 2.0) if "curled" not in kinds else 3.2), rng.uniform(0, 6), rng.uniform(0, 6)
    curl = np.array([rng.choice([0, pw]), rng.choice([0, ph])]), (rng.uniform(1, 5) if "curled" in kinds or rng.random() < .25 else 0)
    fold = (rng.uniform(.3, .7) * ph, rng.uniform(.01, .035)) if "folded" in kinds or rng.random() < .15 else (0, 0)

    def bend(x, y):
        near = np.exp(-((x - curl[0][0]) ** 2 + (y - curl[0][1]) ** 2) / (2 * 38.0**2)) * curl[1]
        u = x + amp * .3 * np.sin(y / 90 + p2) + near * np.sign(pw / 2 - curl[0][0]) * .7
        v = y + amp * np.sin(x / 70 + p1) * (.5 + .5 * y / ph) + near * np.sign(ph / 2 - curl[0][1]) - np.maximum(0, y - fold[0]) * fold[1]
        return u, v

    gx, gy = np.meshgrid(np.arange(W, dtype=np.float32) / px, np.arange(H, dtype=np.float32) / px)
    # Where each point of the bent page came from, found by going back a few times.
    sx, sy = gx.copy(), gy.copy()
    for _ in range(4):
        u, v = bend(sx, sy)
        sx, sy = sx + gx - u, sy + gy - v
    img = cv2.remap(img, (sx * px).astype(np.float32), (sy * px).astype(np.float32), cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT, borderValue=(.95, .97, .99))
    there = ((sx > 0) & (sx < pw) & (sy > 0) & (sy < ph)).astype(np.float32)
    del sx, sy, gx, gy, u, v

    # The camera: held at an angle, any way up.
    q = np.array([[0, 0], [pw, 0], [pw, ph], [0, ph]], np.float32)
    tilt = 1 if "tilted" not in kinds else 2.0
    ax, ay = rng.normal(0, .17 * tilt), rng.normal(0, .11 * tilt)
    az = rng.normal(0, .06 * tilt) + (rng.choice([math.pi / 2, -math.pi / 2]) if turned else (math.pi if rng.random() < .1 else 0))
    f = 1.35 * max(ow, oh)
    R = cv2.Rodrigues(np.array([ax, 0, 0]))[0] @ cv2.Rodrigues(np.array([0, ay, 0]))[0] @ cv2.Rodrigues(np.array([0, 0, az]))[0]
    P = np.column_stack([(q - [pw / 2, ph / 2]) * cam, np.zeros(4)]) @ R.T
    corners = P[:, :2] * f / (f + P[:, 2:])
    # Everybody tries to get the whole sheet in: move back until it fits.
    room = np.ptp(corners, axis=0) / [ow, oh]
    if room.max() > .99:
        corners *= .99 / room.max()
    slack = (np.array([ow, oh]) - np.ptp(corners, axis=0)) / 2
    corners = (corners - (corners.max(0) + corners.min(0)) / 2 + [ow / 2, oh / 2] + rng.uniform(-.8, .8, 2) * np.maximum(0, slack)).astype(np.float32)
    if "cut" in kinds:  # one corner of the sheet is outside the picture
        corners += np.array([ow, oh]) * rng.choice([-1, 1], 2) * .12
        corners = corners.astype(np.float32)
    T = cv2.getPerspectiveTransform(q, corners)
    A = T @ np.diag([1 / px, 1 / px, 1])
    shrink = cam / px
    if shrink < .6:
        img = cv2.GaussianBlur(img, (0, 0), .45 / shrink)
    shot = cv2.warpPerspective(img, A, (ow, oh), flags=cv2.INTER_LINEAR, borderValue=(0, 0, 0))
    mask = cv2.warpPerspective(there, A, (ow, oh), flags=cv2.INTER_LINEAR)
    del img, there
    desk_kind = rng.choice(["dark", "wood", "light", "cloth"], p=[.27, .33, .2, .2])
    tone = {"dark": (.16, .15, .15), "wood": (.27, .42, .6), "light": (.78, .82, .84), "cloth": (.5, .38, .3)}[desk_kind]
    desk = np.ones((oh, ow, 3), np.float32) * np.array(tone, np.float32)
    grain = cv2.GaussianBlur(noise(rng, oh, ow, 6), (0, 0), sigmaX=60 if desk_kind == "wood" else 2, sigmaY=2)
    desk *= (1 + (.35 if desk_kind == "wood" else .06) * grain / max(1e-6, grain.std()) * .35)[..., None]
    if desk_kind == "cloth":
        desk *= (1 + .12 * np.sign(np.sin(np.arange(ow) / 23)))[None, :, None].astype(np.float32)
    clutter(desk, rng, corners, cam)
    edge = cv2.GaussianBlur(mask, (0, 0), 14)
    img = shot * mask[..., None] + desk * (1 - .35 * edge)[..., None] * (1 - mask[..., None])
    del shot, desk, edge

    # Light: a lamp to one side, and the shadow of a hand or a phone, sometimes with a hard rim right across a corner mark.
    yy, xx = np.mgrid[0:oh, 0:ow].astype(np.float32)
    a = rng.uniform(0, 6.28)
    g = ((xx / ow - .5) * math.cos(a) + (yy / oh - .5) * math.sin(a)) * rng.uniform(0, .55 if "dim" not in kinds else .8)
    light = np.clip(1 - (g - g.min()) * .9, .25, 1)
    for n in range(2 if "shadow" in kinds else 1):
        if "shadow" not in kinds and rng.random() > .45:
            break
        m = np.zeros((oh // 8, ow // 8), np.uint8)
        c0 = corners[rng.integers(4)] / 8 + rng.normal(0, 14, 2) if "shadow" in kinds else rng.uniform([-.1, .2], [1.1, 1.1]) * [ow / 8, oh / 8]
        pts = np.array([c0 + rng.uniform(.25, .7) * ow / 8 * np.array([math.cos(t), math.sin(t)]) for t in np.linspace(0, 6, 7)], np.int32)
        if "shadow" in kinds:
            pts[0] = c0  # the rim runs through the mark
        cv2.fillPoly(m, [pts], 255)
        m = cv2.resize(cv2.GaussianBlur(m, (0, 0), rng.uniform(.8, 20)), (ow, oh)).astype(np.float32) / 255
        light = light * (1 - m * rng.uniform(.25, .55))
    r2 = ((xx - ow / 2) ** 2 + (yy - oh / 2) ** 2) / (ow**2 + oh**2) * 4
    light *= 1 - rng.uniform(0, .18) * r2
    cast = np.array([rng.uniform(.72, 1.0), rng.uniform(.9, 1.0), 1.0], np.float32)
    img = img * light[..., None] * cast * (rng.uniform(.82, 1.02) if "dim" not in kinds else .5)
    del xx, yy, r2, light

    # Lens, sensor and the phone's own processing.
    scale = max(ow, oh) / 4032
    blur = rng.uniform(.6, 1.8) * scale + .3 if "blurry" not in kinds else 3.4 * scale + .3
    img = cv2.GaussianBlur(img, (0, 0), blur)
    if rng.random() < .15:
        n = max(3, int(rng.uniform(3, 7) * scale))
        kern = np.zeros((n, n), np.float32)
        kern[n // 2] = 1 / n
        img = cv2.filter2D(img, -1, cv2.warpAffine(kern, cv2.getRotationMatrix2D((n / 2 - .5, n / 2 - .5), rng.uniform(0, 180), 1), (n, n)))
    img = np.clip(img, 0, 1)
    grainy = rng.uniform(.004, .014) if "dim" not in kinds else .022
    img += (rng.normal(0, 1, (oh, ow, 1)) * grainy + rng.normal(0, 1, (oh, ow, 3)) * grainy * .4).astype(np.float32)
    am = rng.uniform(0, .7)
    img = img + am * (img - cv2.GaussianBlur(img, (0, 0), 1.4 * scale + .4))
    out = (np.clip(img, 0, 1) * 255).astype(np.uint8)
    truth.update(size=[ow, oh], desk=str(desk_kind), blur=round(blur, 2), bend=round(float(amp + curl[1]), 1), tilt=[round(math.degrees(v)) for v in (ax, ay, az)])
    return out, truth, int(rng.integers(72, 94))


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("prints"), ap.add_argument("out"), ap.add_argument("--count", type=int, default=8), ap.add_argument("--seed", type=int, default=1)
    ap.add_argument("--set", default="trn"), ap.add_argument("--kind"), ap.add_argument("--sheet", default="basic"), ap.add_argument("--page", type=int, default=1)
    a = ap.parse_args()
    people = base.load()
    names = sorted(w for w, p in people.items() if p["set"] == a.set)
    info = json.load(open(f"{a.prints}/{a.sheet}.json"))
    AREA, ROW = info["area"], info["row"]
    Path(a.out).mkdir(parents=True, exist_ok=True)
    for i in range(a.count):
        w = names[(i * 7 + a.seed * 3) % len(names)]
        img, truth, q = photo(a.prints, info, a.sheet, a.page, people[w], a.seed * 1000 + i, a.kind or "")
        name = f"{a.kind or 'mix'}{'' if a.sheet == 'basic' else '-' + a.sheet + str(a.page)}-{a.seed}-{i:02d}"
        cv2.imwrite(f"{a.out}/{name}.jpg", img, [cv2.IMWRITE_JPEG_QUALITY, q])
        truth.update(writer=w, quality=q)
        json.dump(truth, open(f"{a.out}/{name}.json", "w"))
        print(name, w, truth["paper"], truth["printer"], truth["pen"], truth["ink"], truth["desk"], truth["pixelsPerMm"], "px/mm", truth["size"], "tilt", truth["tilt"], flush=True)
