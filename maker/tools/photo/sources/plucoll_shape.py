"""How much does a cut-out letter look like the same letter elsewhere in the writing of the same person?"""
import numpy as np

STEP, WIDE, HIGH, LOW = 0.25, 14, 18, -1.75
# Of 100 letters, how many have 0, 1, 2 or 3 strokes down. All writers of small letters together, everyone counting the same.
FALLS = dict(a=(0, 16, 83, 1), b=(0, 47, 53, 0), c=(0, 98, 1, 0), d=(0, 4, 94, 1), e=(0, 100, 0, 0), f=(1, 97, 3, 0), g=(0, 21, 78, 1), h=(0, 10, 90, 0),
             i=(3, 95, 2, 0), j=(0, 96, 3, 0), k=(0, 6, 91, 3), l=(0, 100, 0, 0), m=(0, 3, 15, 82), n=(1, 15, 84, 0), o=(1, 93, 6, 0), p=(0, 2, 96, 2),
             q=(0, 6, 94, 1), r=(8, 80, 12, 0), s=(0, 98, 2, 0), t=(0, 95, 5, 0), u=(0, 9, 91, 0), v=(0, 95, 5, 0), w=(0, 35, 62, 2), x=(0, 23, 77, 0),
             y=(0, 12, 88, 0), z=(0, 85, 13, 1))
FALLS.update({ch: (0, 98, 2, 0) for ch in "CEFGIJLOSTVZ"} | {ch: (0, 2, 98, 0) for ch in "ABDHKNPQRUXY"} | {"M": (0, 0, 90, 10), "W": (0, 60, 40, 0)})


def seldom(share):
    """0 for a number of strokes down that is common, 1 when one letter in 300 has it."""
    return float(np.clip(0.5 * np.log10(0.3 / max(share, 1e-3)), 0, 1))


def share(ch, n, capitals=False):
    return FALLS[ch.upper() if capitals else ch][n] / 100 if n < 4 else 0.0


def blur_kernel(n):
    i = np.arange(n)
    k = np.exp(-0.5 * ((i[:, None] - i) / 1.0) ** 2)
    return (k / k.sum(1).max()).astype(np.float32)


BLUR_U, BLUR_Y = blur_kernel(WIDE + 2), blur_kernel(HIGH + 2)


def inner(cut, k, strokes):
    """Without most of the run-up to the first letter and of the tail after the last one, which can be of any length."""
    path, lead = cut.path, 0.4
    if k == 0:
        a0 = int(np.searchsorted(path, path[cut.S[0][0]] - lead))
        strokes = [(max(a, a0) if a < cut.S[0][0] <= b else a, b) for a, b in strokes]
    if k == cut.n - 1:
        b0 = int(np.searchsorted(path, path[cut.E[k][-1]] + lead))
        strokes = [(a, max(a, min(b, b0)) if a <= cut.E[k][-1] < b else b) for a, b in strokes]
    return strokes


def pictures(cut, many):
    """For each of these sets of strokes its ink by place and direction (4 of them), upright, centred, softened."""
    a, b, who = np.array([(p, q, k) for k, strokes in enumerate(many) for p, q in strokes] or [(0, 0, 0)]).T
    n, m, size = b - a, len(many), 4 * (HIGH + 2) * (WIDE + 2)
    u, y, path = cut.u, cut.high, cut.path
    big = path[b] - path[a] > 0.5  # dots and bars do not move the middle
    big |= np.bincount(who, big, m)[who] == 0
    i = np.repeat(a - np.cumsum(n) + n, n) + np.arange(n.sum())  # every step of the pen, from point i to i + 1
    big, who, ln = np.repeat(big, n), np.repeat(who, n), cut.ink[i]
    w = (ln + 1e-6) * big
    mid = np.bincount(who, w * (u[i] + u[i + 1]), m) / 2 / np.maximum(1e-9, np.bincount(who, w, m))
    turn = (np.arctan2(y[i + 1] - y[i], u[i + 1] - u[i]) / np.pi * 4) % 4
    t0 = np.floor(turn).astype(int)
    ft = turn - t0
    cells, weights = [], []
    for f in (0.25, 0.75):
        gu = np.clip((u[i] * (1 - f) + u[i + 1] * f - mid[who]) / STEP + WIDE / 2, 0, WIDE + 0.999)
        gy = np.clip((y[i] * (1 - f) + y[i + 1] * f - LOW) / STEP, 0, HIGH + 0.999)
        iu, iy = gu.astype(int), gy.astype(int)
        fu, fy = gu - iu, gy - iy
        for du, wu in ((0, 1 - fu), (1, fu)):
            for dy, wy in ((0, 1 - fy), (1, fy)):
                at = who * size + np.minimum(iy + dy, HIGH + 1) * (WIDE + 2) + np.minimum(iu + du, WIDE + 1)
                for dt, wt in ((0, 1 - ft), (1, ft)):
                    cells.append((t0 + dt) % 4 * (HIGH + 2) * (WIDE + 2) + at)
                    weights.append(ln / 2 * wu * wy * wt)
    out = np.bincount(np.concatenate(cells), np.concatenate(weights), m * size).reshape(m, 4, HIGH + 2, WIDE + 2).astype(np.float32)
    return np.sqrt(BLUR_Y @ out @ BLUR_U).reshape(m, -1)


class Shapes:
    """Letters of one writer. A letter is compared with those of other words, never with repeats of its own word."""

    def __init__(self, items, capitals=False):  # (letter, text of the word, picture, strokes down)
        self.of, self.falls, self.known, self.capitals = {}, {}, {}, capitals
        for ch, text, v, n in items:
            self.of.setdefault(ch, ([], []))
            self.of[ch][0].append(text)
            self.of[ch][1].append(v)
            self.falls.setdefault(ch, []).append(n)
        self.of = {ch: (np.array(t), np.stack(v)) for ch, (t, v) in self.of.items()}
        self.square = {ch: (v * v).sum(1) for ch, (_, v) in self.of.items()}
        self.usual = {}
        for ch, (t, v) in self.of.items():
            d = self.raw(ch, t, v)
            self.usual[ch] = float(np.median(d[d < 1e8])) if (d < 1e8).any() else 1.0

    def rare(self, ch, n):
        """How seldom has this writer's ch this number of strokes down? With few examples all writers have a say."""
        l = self.falls.get(ch)
        if not l:
            return 0.0
        if (ch, n) not in self.known:
            self.known[ch, n] = seldom((l.count(n) + 10 * share(ch, n, self.capitals)) / (len(l) + 10))
        return self.known[ch, n]

    def raw(self, ch, texts, v):
        """Mean distance to the nearest 8 % (3 to 30) of this writer's examples of ch."""
        if ch not in self.of:
            return np.full(len(v), 1e9)
        t, e = self.of[ch]
        d = np.sqrt(np.maximum(0, (v * v).sum(1)[:, None] + self.square[ch] - 2 * v @ e.T))
        d[np.asarray(texts)[:, None] == t] = 1e9
        m = int(np.clip(round(0.08 * len(t)), 3, 30))
        if len(t) <= m:
            return np.full(len(v), 1e9)
        return np.partition(d, m, 1)[:, :m].mean(1)

    def odd(self, ch, texts, v):
        """1 is usual for this letter of this writer, 1.5 is strange. Without examples nothing is known: 1."""
        d = self.raw(ch, texts, v)
        return np.where(d > 1e8, 1.0, d / self.usual.get(ch, 1.0))
