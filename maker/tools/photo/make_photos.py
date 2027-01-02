"""Makes phone photos of handwritten pages with known answers, for testing the photo reader.

  python -I make_photos.py OUT --count 12 --seed 1 [--set tst] [--kind plain|ruled|grid|...] [--text "..."]

Real pen strokes from the UJI Pen Characters v2 dataset (Prat et al. 2008, CC BY 4.0) are laid out as lines of text,
inked, put on paper, bent, lit, tilted, blurred and saved as JPEG. Next to each photo a JSON file says where every
letter is and what its true shape was.
"""
import argparse, json, math, os, re
from pathlib import Path
import cv2
import numpy as np

UJI = os.environ.get("UJI", str(Path(__file__).parents[2] / ".data/ujipenchars2.txt"))
LINES = [
    "the quick brown fox jumps over the lazy dog", "pack my box with five dozen liquor jugs",
    "A B C D E F G H I J K L M", "N O P Q R S T U V W X Y Z", "0 1 2 3 4 5 6 7 8 9",
    ". , ! ? ' \" - ( ) & @ # % + = / : ;",
]
SMALL, TALL = "acemnorsuvwxz", "bdfhkl"


def load():
    """writer -> {"set": trn|tst, "chars": {ch: [strokes of take 1, take 2]}}; y up, baseline 0, x-height about 1."""
    people, now, unit = {}, None, 100
    for line in open(UJI, encoding="utf8"):
        if line.startswith("WORD "):
            _, ch, sid = line.split()
            m = re.match(r"(trn|tst)_(UJI|UPV)_(W\d+)-0([12])", sid)
            unit = 152 if m[2] == "UPV" else 100
            now = []
            people.setdefault(m[3], {"set": m[1], "chars": {}})["chars"].setdefault(ch, []).append(now)
        elif "POINTS" in line:
            n = np.array(line.split("#")[1].split(), float).reshape(-1, 2) / unit
            now.append(np.column_stack([n[:, 0], 12.7 - n[:, 1]]))
    for p in people.values():
        low = lambda s: min(t[:, 1].min() for t in s)
        top = lambda s: max(t[:, 1].max() for t in s)
        some = [s for c in SMALL for s in p["chars"][c]]
        base = np.median([low(s) for s in some])
        xh = np.median([top(s) for s in some]) - base
        for ch, takes in p["chars"].items():
            p["chars"][ch] = [[(t - [0, base]) / xh for t in s] for s in takes]
        p["tall"] = float(np.median([top(s) for c in TALL for s in p["chars"][c]]))
    return people


def smooth(t, step=0.035):
    """Even spacing and no tablet jitter."""
    if len(t) < 3:
        return t
    d = np.r_[0, np.cumsum(np.hypot(*np.diff(t, axis=0).T))]
    keep = np.r_[True, np.diff(d) > 1e-6]
    t, d = t[keep], d[keep]
    if d[-1] < 0.05 or len(t) < 3:
        return t
    s = np.linspace(0, d[-1], max(4, int(d[-1] / step)))
    q = np.column_stack([np.interp(s, d, t[:, k]) for k in (0, 1)])
    k = np.array([1, 2, 3, 2, 1]) / 9
    pad = np.pad(q, ((2, 2), (0, 0)), mode="edge")
    r = np.column_stack([np.convolve(pad[:, i], k, "valid") for i in (0, 1)])
    r[0], r[-1] = q[0], q[-1]
    return r


def arc(cx, cy, rx, ry, a0, a1, n=24):
    a = np.radians(np.linspace(a0, a1, n))
    return np.column_stack([cx + rx * np.cos(a), cy + ry * np.sin(a)])


def extra(ch, rng, tall):
    """Characters the dataset lacks, drawn the way people draw them, with some wobble."""
    L = lambda *p: np.array(p, float)
    h = tall
    amp = [
        [np.vstack([L([.95, .1]), L([.25, .72 * h]), arc(.45, .82 * h, .2, .16 * h, 190, -20, 12), L([.42, .5 * h]), arc(.36, .22 * h, .32, .22 * h, 95, 330, 16), L([.95, .55 * h])])],
        [np.vstack([arc(.5, .74 * h, .3, .22 * h, 20, 250, 14), arc(.45, .27 * h, .42, .25 * h, 100, 340, 18)]), L([.5, h * 1.02], [.5, -.06 * h])],
    ]
    shapes = {
        "&": amp[rng.integers(len(amp))],
        "#": [L([.3, 0], [.45, h * .95]), L([.65, 0], [.8, h * .95]), L([.08, .33 * h], [.98, .36 * h]), L([.12, .63 * h], [1.02, .66 * h])],
        "+": [L([.4, .12], [.4, .88]), L([0, .5], [.8, .5])],
        "=": [L([0, .68], [.75, .68]), L([0, .36], [.75, .36])],
        "/": [L([0, -.1], [.62, h])],
        "*": [L([.3, .55 * h], [.3, h]), L([.08, .66 * h], [.52, .9 * h]), L([.08, .9 * h], [.52, .66 * h])],
    }[ch]
    out = []
    for s in shapes:
        s = smooth(s) if len(s) > 2 else np.column_stack([np.linspace(s[0, k], s[1, k], 16) for k in (0, 1)])
        t = np.linspace(0, 1, len(s))[:, None]
        out.append(s + rng.normal(0, .03, (1, 2)) + np.sin(t * math.pi * rng.uniform(.6, 1.6)) * rng.normal(0, .035, (1, 2)))
    return out


def layout(person, text, rng, xh, width, pitch, joined):
    """Letters placed on the page in millimetres, y down. Wraps at spaces when a line is too long."""
    letters, y, seen = [], 0.0, {}
    gap, word = rng.uniform(.10, .30), rng.uniform(.65, 1.1)
    for row in text:
        x, first = 0.0, True
        slope, wave, phase = rng.normal(0, .012), rng.uniform(0, .12), rng.uniform(0, 6)
        spaced = all(len(w) == 1 for w in row.split())
        for wd in row.split():
            made = []
            wx = 0.0
            for ch in wd:
                n = seen.get(ch, 0)
                seen[ch] = n + 1
                takes = person["chars"].get(ch)
                strokes = [smooth(t) for t in takes[n % len(takes)]] if takes else extra(ch, rng, person["tall"])
                a, k, sh = rng.normal(0, .025), rng.normal(1, .04), rng.normal(0, .03)
                m = k * np.array([[math.cos(a), -math.sin(a) + sh], [math.sin(a), math.cos(a)]])
                strokes = [t @ m.T for t in strokes]
                x0, x1 = min(t[:, 0].min() for t in strokes), max(t[:, 0].max() for t in strokes)
                strokes = [t + [wx - x0, rng.normal(0, .035)] for t in strokes]
                made.append((ch, strokes))
                wx += x1 - x0 + max(-.12, rng.normal(gap, .09)) * (.25 if joined and rng.random() < .5 else 1)
            if not first and (x + wx) * xh > width:
                y += pitch
                x, first = 0.0, True
            for ch, strokes in made:
                # A row of single characters is spaced out more, the way people write an alphabet.
                out = []
                for t in strokes:
                    px = (t[:, 0] + x) * xh
                    out.append(np.column_stack([px, y - t[:, 1] * xh + slope * px + wave * xh * np.sin(px / 38 + phase)]))
                letters.append({"ch": ch, "strokes": out})
            x += wx + rng.normal(word * (1.15 if spaced else 1), .1)
            first = False
        y += pitch
    return letters, y


def noise(rng, h, w, size, octaves=1):
    out = np.zeros((h, w), np.float32)
    for o in range(octaves):
        s = max(1, int(size / 2**o))
        out += cv2.resize(rng.normal(0, 1, (h // s + 2, w // s + 2)).astype(np.float32), (w, h), interpolation=cv2.INTER_CUBIC) / 2**o
    return out / max(1e-6, out.std())


INKS = {"black": (32, 30, 33), "blue": (120, 52, 24), "navy": (82, 40, 28), "grey": (92, 90, 90), "red": (44, 34, 176)}  # B, G, R


def photo(person, seed, kind=None, text=None):
    rng = np.random.default_rng(seed)
    more = np.random.default_rng(seed + 5000011)  # for the odd kinds, so that the usual ones stay as they are
    paper = "ruled" if kind == "pad" else kind if kind in ("plain", "ruled", "grid", "dots") else rng.choice(["plain", "ruled", "grid", "dots"], p=[.5, .32, .12, .06])
    pen = kind if kind in ("felt", "ball", "pencil", "marker") else rng.choice(["felt", "ball", "pencil", "marker"], p=[.5, .28, .12, .1])
    pw, ph = [(210, 297), (216, 279), (148, 210)][rng.choice(3, p=[.55, .3, .15])]
    if rng.random() < .3 and kind != "phone":
        pw, ph = ph, pw
    pitch_rule = float(rng.choice([7.1, 8.0, 8.7]))
    xh = rng.uniform(2.6, 5.2) if paper == "plain" else rng.uniform(2.4, 3.6)
    margin = rng.uniform(12, 26)
    lead = max(xh * rng.uniform(3.0, 4.4), 9.0)
    if paper == "ruled":
        lead = pitch_rule * math.ceil(xh * 2.5 / pitch_rule)
    if paper == "grid":
        lead = 5.0 * math.ceil(xh * 2.8 / 5)
    letters, used = layout(person, text or LINES, rng, xh, pw - margin * 1.6, lead, kind == "joined" or rng.random() < .25)
    if used > ph - 24:  # too much for the page: write smaller
        return photo(person, seed + 100003, kind, text) if xh < 2.7 else photo_small(person, seed, kind, text)
    top = rng.uniform(16, max(17, ph - used - 8)) if used < ph * .6 else 18
    if paper in ("ruled", "grid"):
        step = pitch_rule if paper == "ruled" else 5.0
        top = 16 + step * math.ceil((xh * 2) / step)
    # The camera is chosen first, so the page is drawn no larger than the photo needs.
    long, short = [(4032, 3024), (2880, 2160), (1600, 1200)][rng.choice(3, p=[.3, .5, .2])]
    ow, oh = (short, long) if ph > pw else (long, short)
    fill = rng.uniform(.72, 1.12) if kind != "close" else 1.2
    cam = min(ow / pw, oh / ph) * fill  # photo pixels per millimetre
    px = float(np.clip(cam * 1.25, 8, 16))  # page pixels per millimetre
    if kind in ("note", "night"):  # as large as the screen of a tablet
        px = 2600 / ph
    H, W = int(ph * px), int(pw * px)

    # Ink, as how much of the paper it covers.
    base_r = {"felt": rng.uniform(.27, .5), "ball": rng.uniform(.17, .27), "pencil": rng.uniform(.2, .32), "marker": rng.uniform(.6, .85)}[pen] / 2 * 1.35
    cover = np.zeros((H, W), np.uint8)
    for n, L in enumerate(letters):
        L["id"], L["pen"] = n, base_r * 2
        L["strokes"] = [s + [margin, top] for s in L["strokes"]]
        for s in L["strokes"]:
            d = np.r_[0, np.cumsum(np.hypot(*np.diff(s, axis=0).T))]
            if d[-1] < base_r * .3:
                pts, r = s[:1], np.array([base_r * 1.15])
            else:
                q = np.linspace(0, d[-1], max(2, int(d[-1] * px / 1.6)))
                pts = np.column_stack([np.interp(q, d, s[:, k]) for k in (0, 1)])
                r = base_r * (1 + .12 * np.interp(q, np.linspace(0, d[-1], 9), rng.normal(0, 1, 9)))
            for (x, y), rr in zip(pts * px, r * px):
                cv2.circle(cover, (int(x * 16), int(y * 16)), max(8, int(rr * 16)), 255, -1, cv2.LINE_AA, 4)
    c = cover.astype(np.float32) / 255
    if pen == "ball":
        c *= np.clip(.86 + .12 * noise(rng, H, W, 5) + .06 * noise(rng, H, W, 60), .35, 1)
    if pen == "pencil":
        c *= np.clip(.62 + .22 * noise(rng, H, W, 3) + .1 * noise(rng, H, W, 40), .1, 1)
    if pen == "felt":
        c *= np.clip(.94 + .04 * noise(rng, H, W, 24), .7, 1)
    ink = np.array(INKS["grey" if pen == "pencil" else rng.choice(["black", "blue", "navy", "red"], p=[.58, .24, .15, .03])], np.float32) / 255

    # Paper with its printed lines.
    shade = np.array([rng.uniform(.93, .99), rng.uniform(.96, .995), .99], np.float32)
    page = np.ones((H, W, 3), np.float32) * shade * (1 + .009 * noise(rng, H, W, 3) + .008 * noise(rng, H, W, 30))[..., None]
    if kind == "pad":  # a yellow legal pad
        page *= np.array([more.uniform(.5, .68), more.uniform(.9, .96), 1], np.float32)
    if kind == "card":  # pink, blue, green and brown paper
        page *= np.array([(.86, .74, .98), (.98, .88, .7), (.76, .93, .8), (.48, .66, .8)][more.integers(4)], np.float32)
    if kind == "pale":  # light gel pens: orange, pink, green, sky blue
        ink = np.array([(.2, .5, .95), (.7, .42, .93), (.4, .68, .3), (.92, .66, .3)][more.integers(4)], np.float32)
    rule = np.array([rng.uniform(.86, .95), rng.uniform(.72, .84), rng.uniform(.5, .72)], np.float32) if rng.random() < .7 else np.full(3, rng.uniform(.55, .78), np.float32)
    lines = np.zeros((H, W), np.uint8)
    t = max(2, int(rng.uniform(.16, .32) * px))
    if paper == "ruled":
        for y in np.arange(16, ph, pitch_rule):
            cv2.line(lines, (0, int(y * px)), (W, int(y * px)), 255, t, cv2.LINE_AA)
        if rng.random() < .5:
            m = np.zeros_like(lines)
            cv2.line(m, (int((margin - 4) * px), 0), (int((margin - 4) * px), H), 255, t, cv2.LINE_AA)
            page *= 1 - (m / 255.0)[..., None].astype(np.float32) * (1 - np.array([.62, .55, .92], np.float32))
    if paper == "grid":
        for y in np.arange(1, ph, 5.0):
            cv2.line(lines, (0, int(y * px)), (W, int(y * px)), 255, t, cv2.LINE_AA)
        for x in np.arange(1, pw, 5.0):
            cv2.line(lines, (int(x * px), 0), (int(x * px), H), 255, t, cv2.LINE_AA)
    if paper == "dots":
        for y in np.arange(1, ph, 5.0):
            for x in np.arange(1, pw, 5.0):
                cv2.circle(lines, (int(x * px), int(y * px)), int(.22 * px), 255, -1, cv2.LINE_AA)
    page *= 1 - (lines / 255.0)[..., None].astype(np.float32) * (1 - rule)
    page *= 1 - c[..., None] * (1 - ink)
    if kind == "fold":  # folded for the post: ridges with a lighter and a darker side
        for at, size, side in [(more.uniform(.28, .4), H, 0), (more.uniform(.6, .72), H, 0)] + ([(more.uniform(.45, .55), W, 1)] if more.random() < .5 else []):
            d = (np.arange(size, dtype=np.float32) - at * size) / px
            tone = 1 - more.uniform(.03, .1) * np.sign(d) * np.exp(-np.abs(d) / 14) - more.uniform(.12, .32) * np.exp(-(d / more.uniform(.25, .6)) ** 2)
            page *= tone[:, None, None] if side == 0 else tone[None, :, None]

    if kind in ("note", "night"):  # written on a tablet, light or dark, and saved as a picture
        paint, back = (ink, np.ones(3)) if kind == "note" else (np.full(3, .94), np.full(3, .11))
        out = ((back * (1 - c[..., None]) + paint * c[..., None]) * 255).astype(np.uint8)
        truth = [{"id": L["id"], "ch": L["ch"], "box": [round(float(v), 1) for v in (*(b.min(0) - r), *(np.ptp(b, 0) + 2 * r))], "pen": round(L["pen"], 3), "strokes": [np.round(t, 3).tolist() for t in L["strokes"]]} for L in letters for b, r in [(np.vstack(L["strokes"]) * px, L["pen"] / 2 * px)]]
        return out, {"size": [W, H], "paper": "screen", "pen": pen, "desk": "none", "xh": round(xh, 2), "xhPixels": round(xh * px, 1), "corners": [[0, 0], [W, 0], [W, H], [0, H]], "page": [pw, ph], "blur": 0, "letters": truth}, 92

    # Bent paper: a smooth shift of every point.
    amp, ph1, ph2 = rng.uniform(0, 2.2), rng.uniform(0, 6), rng.uniform(0, 6)
    bend = lambda x, y: (x + amp * .3 * np.sin(y / 90 + ph2), y + amp * np.sin(x / 70 + ph1) * (.5 + .5 * y / ph))
    gx, gy = np.meshgrid(np.arange(W, dtype=np.float32) / px, np.arange(H, dtype=np.float32) / px)
    fx, fy = bend(gx, gy)
    page = cv2.remap(page, ((2 * gx - fx) * px).astype(np.float32), ((2 * gy - fy) * px).astype(np.float32), cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
    del fx, fy, gx, gy

    # Camera: the page corners land somewhere in the picture.
    q = np.array([[0, 0], [pw, 0], [pw, ph], [0, ph]], np.float32)
    ax, ay, az = rng.normal(0, .16), rng.normal(0, .10), rng.normal(0, .045)
    f = 1.35 * max(ow, oh)
    R = cv2.Rodrigues(np.array([ax, 0, 0]))[0] @ cv2.Rodrigues(np.array([0, ay, 0]))[0] @ cv2.Rodrigues(np.array([0, 0, az]))[0]
    P = np.column_stack([(q - [pw / 2, ph / 2]) * cam, np.zeros(4)]) @ R.T
    corners = (P[:, :2] * f / (f + P[:, 2:]) + [ow / 2 + rng.normal(0, ow * .015), oh / 2 + rng.normal(0, oh * .015)]).astype(np.float32)
    M, q0 = cv2.getPerspectiveTransform(q, corners), corners
    A = M @ np.diag([1 / px, 1 / px, 1])
    # Shrink first when the photo has fewer pixels than the page, so nothing aliases.
    shrink = cam / px
    if shrink < .6:
        page = cv2.GaussianBlur(page, (0, 0), .45 / shrink)
    warped = cv2.warpPerspective(page, A, (ow, oh), flags=cv2.INTER_LINEAR, borderValue=(0, 0, 0))
    mask = cv2.warpPerspective(np.ones((H, W), np.float32), A, (ow, oh), flags=cv2.INTER_LINEAR)
    desk_kind = rng.choice(["dark", "wood", "light", "cloth"], p=[.3, .35, .15, .2])
    tone = {"dark": (.16, .15, .15), "wood": (.27, .42, .6), "light": (.72, .76, .78), "cloth": (.5, .38, .3)}[desk_kind]
    desk = np.ones((oh, ow, 3), np.float32) * np.array(tone, np.float32)
    grain = cv2.GaussianBlur(noise(rng, oh, ow, 6), (0, 0), sigmaX=60 if desk_kind == "wood" else 2, sigmaY=2)
    desk *= (1 + (.35 if desk_kind == "wood" else .06) * grain / max(1e-6, grain.std()) * .35)[..., None]
    if desk_kind == "cloth":
        desk *= (1 + .12 * np.sign(np.sin(np.arange(ow) / 23)))[None, :, None].astype(np.float32)
    edge = cv2.GaussianBlur(mask, (0, 0), 14)
    img = warped * mask[..., None] + desk * (1 - .35 * edge)[..., None] * (1 - mask[..., None])

    # Light.
    yy, xx = np.mgrid[0:oh, 0:ow].astype(np.float32)
    a = rng.uniform(0, 6.28)
    g = ((xx / ow - .5) * math.cos(a) + (yy / oh - .5) * math.sin(a)) * rng.uniform(0, .55)
    light = np.clip(1 - (g - g.min()) * .9, .3, 1)
    if kind == "shadow" or rng.random() < .4:
        m = np.zeros((oh // 8, ow // 8), np.uint8)
        c0 = rng.uniform([-.1, .2], [1.1, 1.1]) * [ow / 8, oh / 8]
        pts = np.array([c0 + rng.uniform(.25, .7) * ow / 8 * np.array([math.cos(t), math.sin(t)]) for t in np.linspace(0, 6, 7)], np.int32)
        cv2.fillPoly(m, [pts], 255)
        m = cv2.resize(cv2.GaussianBlur(m, (0, 0), rng.uniform(3, 26)), (ow, oh)).astype(np.float32) / 255
        light = light * (1 - m * rng.uniform(.2, .5))
    if kind == "hand":  # A deep shadow with a clear rim right across the sheet, as from a head, an arm or the phone itself.
        m, t, form = np.zeros((oh // 8, ow // 8), np.uint8), more.uniform(0, 6.28), more.choice(["side", "band", "phone"], p=[.4, .3, .3])
        c0, u = q0.mean(0) / 8 + more.uniform(-.3, .3, 2) * [ow / 8, oh / 8], np.array([math.cos(t), math.sin(t)])
        v, deep, wide = np.array([-u[1], u[0]]), {"side": 3, "band": more.uniform(.25, .6), "phone": more.uniform(.5, 1.1)}[form] * ow / 8, {"side": 3, "band": 3, "phone": more.uniform(.3, .6)}[form] * ow / 8
        cv2.fillPoly(m, [np.array([c0 - v * wide / 2, c0 + v * wide / 2, c0 + v * wide / 2 + u * deep, c0 - v * wide / 2 + u * deep], np.int32)], 255)
        m = cv2.resize(cv2.GaussianBlur(m, (0, 0), more.uniform(.8, 9)), (ow, oh)).astype(np.float32) / 255
        light = light * (1 - m * more.uniform(.38, .62))
    r2 = ((xx - ow / 2) ** 2 + (yy - oh / 2) ** 2) / (ow**2 + oh**2) * 4
    if kind == "thing":  # a pen on the page and a thumb at its rim
        lo, hi = q0.min(0), q0.max(0)
        a0, a1 = (cv2.perspectiveTransform(np.array([[v]], np.float32), M)[0, 0] for v in ([pw * more.uniform(.1, .3), min(ph - 8, top + used + more.uniform(6, 14))], [pw * more.uniform(.7, .9), min(ph - 4, top + used + more.uniform(10, 30))]))
        cv2.line(img, tuple(int(v) for v in a0), tuple(int(v) for v in a1), [(.12, .1, .1), (.6, .25, .1), (.15, .15, .7)][more.integers(3)], int(8 * cam), cv2.LINE_AA)
        thumb = cv2.perspectiveTransform(np.array([[[pw * more.choice([0, 1]), ph * more.uniform(.3, .9)]]], np.float32), M)[0, 0]
        cv2.ellipse(img, tuple(int(v) for v in thumb), (int(24 * cam), int(9 * cam)), more.uniform(-20, 20), 0, 360, (.5, .62, .86), -1, cv2.LINE_AA)
    light *= 1 - rng.uniform(0, .18) * r2
    cast = np.array([rng.uniform(.8, 1.0), rng.uniform(.93, 1.0), 1.0], np.float32)
    img = img * light[..., None] * cast * rng.uniform(.82, 1.02)
    if kind == "glare":  # the flash
        gx0, gy0, wide = *(q0.mean(0) + more.uniform(-.28, .28, 2) * [ow, oh]), more.uniform(.05, .11) * max(ow, oh)
        img = img + (more.uniform(.5, .95) * np.exp(-((xx - gx0) ** 2 + (yy - gy0) ** 2) / (2 * wide**2)))[..., None]
    del xx, yy, r2

    # Lens, sensor and the phone's own processing.
    scale = max(ow, oh) / 4032
    blur = rng.uniform(.6, 1.7) * scale + .25 if kind != "blurry" else 3.2 * scale
    img = cv2.GaussianBlur(img, (0, 0), blur)
    if rng.random() < .15:
        k = max(3, int(rng.uniform(3, 7) * scale))
        kern = np.zeros((k, k), np.float32)
        kern[k // 2] = 1 / k
        img = cv2.filter2D(img, -1, cv2.warpAffine(kern, cv2.getRotationMatrix2D((k / 2 - .5, k / 2 - .5), rng.uniform(0, 180), 1), (k, k)))
    img = np.clip(img, 0, 1)
    img += (rng.normal(0, 1, (oh, ow, 1)) * rng.uniform(.004, .014) + rng.normal(0, 1, (oh, ow, 3)) * .004).astype(np.float32)
    am = rng.uniform(0, .7)
    img = img + am * (img - cv2.GaussianBlur(img, (0, 0), 1.4 * scale + .4))
    out = (np.clip(img, 0, 1) * 255).astype(np.uint8)
    if kind == "chat":  # sent through a chat, which makes pictures small and coarse
        small = 1280 / max(ow, oh)
        out = cv2.resize(out, None, fx=small, fy=small, interpolation=cv2.INTER_AREA)
        M, cam, corners, (oh, ow) = np.diag([small, small, 1]) @ M, cam * small, corners * small, out.shape[:2]

    where = lambda s: cv2.perspectiveTransform(np.column_stack(bend(s[:, 0], s[:, 1])).astype(np.float32)[None], M)[0]
    truth = []
    for L in letters:
        at = np.vstack([where(s) for s in L["strokes"]])
        r = L["pen"] / 2 * cam
        x0, y0 = at.min(0) - r
        x1, y1 = at.max(0) + r
        truth.append({"id": L["id"], "ch": L["ch"], "box": [round(float(v), 1) for v in (x0, y0, x1 - x0, y1 - y0)], "pen": round(L["pen"], 3), "strokes": [np.round(t, 3).tolist() for t in L["strokes"]]})
    info = {"size": [ow, oh], "paper": paper, "pen": pen, "desk": str(desk_kind), "xh": round(xh, 2), "xhPixels": round(xh * cam, 1), "corners": np.round(corners, 1).tolist(), "page": [pw, ph], "blur": round(blur, 2), "letters": truth}
    return out, info, int(rng.integers(74, 94)) if kind != "chat" else 55


def photo_small(person, seed, kind, text):
    """The text did not fit. Try again with the same person and another page."""
    for k in range(1, 60):
        rng = np.random.default_rng(seed + 7919 * k)
        del rng
        try:
            return photo(person, seed + 7919 * k, kind, text)
        except RecursionError:
            continue
    raise SystemExit("could not fit the text on a page")


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("out"), ap.add_argument("--count", type=int, default=8), ap.add_argument("--seed", type=int, default=1)
    ap.add_argument("--set", default="tst"), ap.add_argument("--kind"), ap.add_argument("--text"), ap.add_argument("--name")
    a = ap.parse_args()
    people = load()
    names = sorted(w for w, p in people.items() if p["set"] == a.set)
    Path(a.out).mkdir(parents=True, exist_ok=True)
    for i in range(a.count):
        w = names[(i * 7 + a.seed * 3) % len(names)]
        img, info, q = photo(people[w], a.seed * 1000 + i, a.kind, a.text.split("|") if a.text else None)
        name = f"{a.name or a.kind or 'mix'}-{a.seed}-{i:02d}"
        cv2.imwrite(f"{a.out}/{name}.jpg", img, [cv2.IMWRITE_JPEG_QUALITY, q])
        info.update(writer=w, quality=q)
        json.dump(info, open(f"{a.out}/{name}.json", "w"))
        print(name, w, info["paper"], info["pen"], info["desk"], "x-height", info["xhPixels"], "px", info["size"], flush=True)
