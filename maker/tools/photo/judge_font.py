"""Scores a font file against what the person really wrote: python -I judge_font.py FONT TRUTH.json [--draw OUT.png]

TRUTH.json: {"xh": mm, "letters": [{"ch": "a", "pen": mm, "strokes": [[[x, y], ...], ...]}, ...]} in millimetres, y down.
A character is right when its glyph covers at least 86 % of the pen's path, no stroke less than 55 %, and at most 20 % of its
ink lies away from the path. It is the rule of the app's own test (tools/photo/owner.ts). Every tool may choose its own size,
place each letter where it likes and use any of the writings it was given: one size is fitted for the whole font, then a
position and its own size (0.45 to 2.2 times) for each letter. A dot may sit up to half an x-height away. So smoothing and evening out cost nothing, wrong or broken letters do.
"""
import argparse, json, sys
import cv2, numpy as np
from fontTools.ttLib import TTFont
from fontTools.pens.recordingPen import DecomposingRecordingPen
from fontTools.pens.basePen import decomposeQuadraticSegment

S = 24  # pixels per x-height
PAD = 40

def outline(font, ch):
    name = font.getBestCmap().get(ord(ch))
    if name is None: return None
    gs = font.getGlyphSet(); pen = DecomposingRecordingPen(gs); gs[name].draw(pen)
    loops, cur = [], []
    for op, a in pen.value:
        if op == "moveTo": cur = [a[0]]
        elif op == "lineTo": cur.append(a[0])
        elif op == "curveTo":
            p0, (p1, p2, p3) = np.array(cur[-1], float), map(np.array, a)
            t = np.linspace(0, 1, 13)[1:, None]
            cur += [tuple(p) for p in (1-t)**3*p0 + 3*(1-t)**2*t*p1 + 3*(1-t)*t*t*p2 + t**3*p3]
        elif op == "qCurveTo":
            if a[-1] is None:
                pts = list(a[:-1]); start = tuple((np.array(pts[-1]) + np.array(pts[0])) / 2); cur = [start]; a = pts + [start]
            for q1, q2 in decomposeQuadraticSegment(a):
                p0 = np.array(cur[-1], float); t = np.linspace(0, 1, 9)[1:, None]
                cur += [tuple(p) for p in (1-t)**2*p0 + 2*(1-t)*t*np.array(q1) + t*t*np.array(q2)]
        elif op in ("closePath", "endPath"):
            if len(cur) > 2: loops.append(np.array(cur, float))
            cur = []
    return loops or None

def inkOf(loops, k):
    """The glyph as pixels, non-zero winding, and where its lower left corner lies."""
    pts = np.vstack(loops) * k; lo, hi = pts.min(0), pts.max(0); w, h = np.ceil(hi - lo).astype(int) + 2 * PAD
    if max(w, h) > 1200: return None, None
    wind = np.zeros((h, w), np.int16)
    for l in loops:
        q = l * k - lo + PAD; m = np.zeros((h, w), np.uint8)
        cv2.fillPoly(m, [np.round(np.column_stack([q[:, 0], h - q[:, 1]]) * 16).astype(np.int32)], 1, cv2.LINE_8, 4)
        area = np.dot(q[:, 0], np.roll(q[:, 1], -1)) - np.dot(q[:, 1], np.roll(q[:, 0], -1))
        wind += m.astype(np.int16) * (1 if area > 0 else -1)
    return (wind != 0).astype(np.uint8), lo

def path(strokes, xh):
    """Points along the pen's path, evenly spaced, in pixels, y down, with the stroke each belongs to."""
    out, who = [], []
    for i, s in enumerate(strokes):
        s = np.array(s, float) / xh * S; d = np.r_[0, np.cumsum(np.hypot(*np.diff(s, axis=0).T))] if len(s) > 1 else np.array([0.0])
        q = np.linspace(0, d[-1], max(2, int(d[-1]) + 1))
        out.append(np.column_stack([np.interp(q, d, s[:, k]) for k in (0, 1)])); who += [i] * len(q)
    p = np.vstack(out); return p - p.min(0), np.array(who)

def fit(ink, pts, who, pen):
    """The best place for the path on the ink: share of the path covered, of the worst stroke, and of the ink away from it."""
    h, w = ink.shape; size = np.ceil(pts.max(0)).astype(int) + 1
    if size[1] > h or size[0] > w: return 0, 0, 1, None
    line = np.zeros((size[1], size[0]), np.float32); np.add.at(line, (pts[:, 1].astype(int), pts[:, 0].astype(int)), 1)
    near = cv2.dilate(ink, np.ones((3, 3), np.uint8)).astype(np.float32)
    score = cv2.matchTemplate(near, line, cv2.TM_CCORR) / len(pts)
    best = None
    # Tools set the dots of i, j, ! and ? closer or farther.
    dots = [i for i in set(who) if np.ptp(pts[who == i], axis=0).max() < .3 * S] if len(set(who)) > 1 else []
    loose = cv2.dilate(ink, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (S + 1, S + 1)))
    ys, xs = np.unravel_index(np.argsort(score, axis=None)[::-1][:400:20], score.shape)
    for y, x in zip(ys, xs):
        on = near[(pts[:, 1] + y).astype(int), (pts[:, 0] + x).astype(int)] > 0
        for i in dots: on[who == i] = loose[(pts[who == i, 1] + y).astype(int), (pts[who == i, 0] + x).astype(int)] > 0
        wide = np.zeros_like(ink); r = int(np.ceil(pen / 2 + 0.11 * S)); wide[(pts[:, 1] + y).astype(int), (pts[:, 0] + x).astype(int)] = 1
        wide = cv2.dilate(wide, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * r + 1, 2 * r + 1)))
        if dots:
            spot = np.zeros_like(ink)
            for i in dots: spot[(pts[who == i, 1] + y).astype(int), (pts[who == i, 0] + x).astype(int)] = 1
            wide |= cv2.dilate(spot, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (S + 2 * r + 1, S + 2 * r + 1)))
        got = (on.mean(), min(on[who == i].mean() for i in set(who)), float((ink & (1 - wide)).sum() / max(1, ink.sum())))
        if best is None or got[0] - got[2] > best[0] - best[2]: best = (*got, (x, y))
    return best

def judge(file, truth):
    font = TTFont(file); xh, pen = truth["xh"], truth["letters"][0]["pen"] / truth["xh"] * S; takes = {}
    for l in truth["letters"]: takes.setdefault(l["ch"], []).append(path(l["strokes"], xh))
    loops = {c: outline(font, c) for c in takes}
    tall = [(np.ptp(np.vstack(loops[c])[:, 1]), np.median([p[:, 1].max() for p, _ in takes[c]]) + pen) for c in takes if loops[c] and c.isalnum()]
    if not tall: return {}, None
    k0 = float(np.median([t / g for g, t in tall if g > 0])); res = {}
    for c, ways in takes.items():
        if not loops[c]: res[c] = dict(state="missing"); continue
        best = None
        gw, gh = np.ptp(np.vstack(loops[c]), axis=0) * k0
        for n, (p, who) in enumerate(ways):
            tw, th = p.max(0) + pen; own = (th / gh if th > tw else tw / gw) if min(gw, gh) > 0 else 1
            for k in sorted({round(float(np.clip(own * m, .45, 2.2)), 3) for m in (1, .95, 1.05, .9, 1.1)}, key=lambda v: abs(v - own)):
                ink, _ = inkOf(loops[c], k0 * k)
                if ink is None or not ink.any(): continue
                a, b, f, at = map(lambda v: v if v is None or isinstance(v, tuple) else float(v), fit(ink, p, who, pen)); v = (a >= .86 and b >= .55 and f <= .20, a - f)
                if best is None or v > best[0]: best = (v, a, b, f, n, k, at)
                if best[0][0]: break
            if best and best[0][0]: break
        res[c] = dict(state="empty") if best is None else dict(state="right" if best[0][0] else "wrong", path=round(best[1], 3), stroke=round(best[2], 3), foreign=round(best[3], 3), take=best[4], size=best[5])
    return res, k0

if __name__ == "__main__":
    ap = argparse.ArgumentParser(); ap.add_argument("font"); ap.add_argument("truth"); ap.add_argument("--json", action="store_true"); a = ap.parse_args()
    res, _ = judge(a.font, json.load(open(a.truth))); n = lambda s: [c for c in res if res[c]["state"] == s]
    print(json.dumps(res, ensure_ascii=False)) if a.json else print(a.font.split("/")[-1], "right", len(n("right")), "of", len(res), "| wrong", {c: (res[c]["path"], res[c]["stroke"], res[c]["foreign"]) for c in n("wrong")}, "| missing", "".join(n("missing") + n("empty")))
