"""Shares out all ink of a PluColl word over its letters. Lengths are in x-heights of the writer; "upright" means after taking the slant out.

The labels say roughly where each letter is. The ink between two letters is cut where a line straight down the page would separate them
with the least ink on the wrong side, in the middle of the stretch where that is so. Dots go to i and j, bars to t and f."""
import numpy as np

SMALL = "acemnorsuvwxz"
TOP_EXIT = "bovwr"  # letters that may leave at the top, where their last stroke up is their own and no connecting stroke
JUMP = 1.7  # a pen that moves this far between two readings was a fault of the tablet
FAR = 1e9
LABEL = 0.8  # the place that the labels name never costs more than this
THROUGH = 1.5  # what a cut through the middle of a stem costs more


class Cut:
    """letters: for each letter its strokes, as (first, last) point numbers. bad: why the word cannot be used."""

    def __init__(self, w, xh, slant, capitals=False):
        self.w, self.xh, self.capitals, self.bad = w, xh, capitals, None
        p = w.p
        self.x, self.y = p[:, 0] / xh, p[:, 1] / xh
        self.down = p[:, 2] > 0
        self.ink = np.hypot(np.diff(self.x), np.diff(self.y)) * (self.down[1:] & self.down[:-1])  # from point i to i + 1
        self.path = np.concatenate([[0], np.cumsum(self.ink)])
        self.u = self.x - np.tan(np.radians(slant)) * self.y  # upright x
        self.n = len(w.text)
        if self.ink.max(initial=0) > JUMP:
            self.bad = "tablet fault"
            return
        self.S = [sorted(a for a, _ in g) for g in w.groups]
        self.E = [sorted(min(b, len(p)) - 1 for _, b in g) for g in w.groups]
        self.level()
        self.homes()
        self.fall()
        if not self.bad:
            self.satellites()
        if not self.bad:
            self.places = [self.between(k) for k in range(self.n - 1)]
            self.choose([p[0][1] for p in self.places])

    def core(self, k):
        a, b = min(self.w.groups[k], key=lambda q: q[1] - q[0])
        return a, min(b, len(self.x)) - 1

    def level(self):
        """Baseline under every point: a line through the feet of the letters, held back against tilting."""
        feet = []
        for k, ch in enumerate(self.w.text):
            if ch in SMALL + "hklbdit" or self.capitals:
                a, b = self.core(k)
                i = np.arange(a, b + 1)
                i = i[self.down[i]]
                if len(i) > 3:
                    j = i[self.y[i].argmin()]
                    feet.append((self.x[j], self.y[j]))
        f = np.array(feet or [(0, self.y[self.down].min())])
        c, m = 0.0, np.median(f[:, 1])
        for _ in range(8):
            r = f[:, 1] - m - c * f[:, 0]
            k = np.minimum(1, 0.12 / np.maximum(1e-6, np.abs(r)))
            mx, my = (k * f[:, 0]).sum() / k.sum(), (k * f[:, 1]).sum() / k.sum()
            c = (k * (f[:, 0] - mx) * (f[:, 1] - my)).sum() / ((k * (f[:, 0] - mx) ** 2).sum() + 6)
            m = my - c * mx
        self.high = self.y - m - c * self.x  # height above the baseline

    def homes(self):
        """The run in which each letter has most of its ink."""
        self.home = []
        for k in range(self.n):
            a, b = self.core(k)
            got = [(self.path[min(r1, b)] - self.path[max(r0, a)], -i) for i, (r0, r1) in enumerate(self.w.runs) if min(r1, b) > max(r0, a)]
            if not got:
                self.bad = "label without ink"
                return
            self.home.append(-max(got)[1])

    def part(self, k):
        """First and last point of letter k in its home run, as labelled."""
        r0, r1 = self.w.runs[self.home[k]]
        return max(r0, self.S[k][0]), min(r1, self.E[k][-1])

    def box(self, r):
        i = slice(r[0], r[1] + 1)
        x, y, u = self.x[i], self.high[i], self.u[i]
        return dict(w=np.ptp(x), h=np.ptp(y), y=(y.min() + y.max()) / 2, u=(u.min() + u.max()) / 2, u0=u.min(), u1=u.max(), low=y.min(), high=y.max(), len=self.path[r[1]] - self.path[r[0]])

    def stem(self, k, y):
        """Upright x of the main downstroke of letter k near height y."""
        a, b = self.part(k)
        i = np.arange(a, b)
        d = np.maximum(0, self.y[i] - self.y[i + 1]) * np.exp(-((self.high[i] - y) / 0.5) ** 2) + 1e-9
        return float((self.u[i] * d).sum() / d.sum())

    def satellites(self):
        """Runs that are nobody's main part: dots, bars and second strokes. open: those that could belong to several letters."""
        text = self.w.text
        self.owner, self.open = {}, []  # run -> letter, or a list of (letter, first, last); (run, [(cost, letter)])
        dots, rest = [], []
        eyes = [] if self.capitals else [k for k, c in enumerate(text) if c in "ij"]
        posts = [] if self.capitals else [k for k, c in enumerate(text) if c in "tf"]
        tops = {k: self.high[slice(*self.part(k))].max() for k in eyes}
        for i, r in enumerate(self.w.runs):
            if i in self.home:
                continue
            b = self.box(r)
            said = [k for k in range(self.n) if min(r[1], self.E[k][-1]) - max(r[0], self.S[k][0]) >= 0.8 * (r[1] - r[0])]
            near = [(self.gap(r, k), k) for k in posts]
            hit = [k for d, k in near if d < 0.1]
            small, flat = max(b["w"], b["h"]) < 0.65, b["w"] > 0.2 and b["w"] > 0.8 * b["h"] and b["len"] < 1.6 * np.hypot(b["w"], b["h"]) and b["y"] > 0.3
            own = said[0] if len(said) == 1 else None
            eye = [(abs(b["u"] - self.stem(k, 0.8) - 0.15), k) for k in eyes]
            post = [(max(0, b["u0"] - s, s - b["u1"]), k) for k, s in ((k, self.stem(k, b["y"])) for k in posts)] if flat and b["y"] > 0.5 else []
            dash = not small and b["low"] > 1.2 and b["w"] < 1.6 and b["h"] < 1 and min(eye, default=(FAR,))[0] < 2.2 and min(self.gap(r, k) for k in range(self.n)) > 0.1
            if own is not None and text[own] not in "ijtf" and self.gap(r, own) < 0.1:
                self.owner[i] = own
            elif flat and hit:
                self.bar(i, r, b, hit, said)
            elif small and any(b["y"] > tops[k] and d < 2.35 for d, k in eye):
                dots.append((i, b, said))
            elif dash and own is None and min(post, default=(FAR,))[0] < 1:  # the dot of an i or the bar of a t
                self.open.append((i, sorted([w for w in eye if w[0] < 2.2] + [w for w in post if w[0] < 1])[:3]))
            elif dash:
                dots.append((i, b, said))
            elif own is None and min(post, default=(FAR,))[0] < 1:
                self.owner[i] = min(post)[1]
            else:
                rest.append((i, r, b, said))
        self.dot(dots, eyes)
        self.other(rest)
        self.owner.update({i: ways[0][1] for i, ways in self.open})  # for the time being

    def dot(self, dots, eyes):
        """From left to right, each dot to an i or j of its own if possible."""
        if not dots:
            return
        dots.sort(key=lambda d: d[1]["u"])
        at = [self.stem(k, 0.8) + 0.15 for k in eyes]
        best = {-1: (0, [])}
        for _, b, said in dots:
            new = {}
            for last, (cost, took) in best.items():
                for e in range(max(0, last), len(eyes)):
                    c = cost + abs(b["u"] - at[e]) + (1.2 if e == last else 0) - (0.4 if eyes[e] in said else 0)
                    if e not in new or c < new[e][0]:
                        new[e] = (c, took + [e])
            best = new
        took = min(best.values(), key=lambda v: v[0])[1]
        for (i, b, said), e in zip(dots, took):
            far, free = abs(b["u"] - at[e]), [abs(b["u"] - at[o]) for o in range(len(eyes)) if o not in took]
            if eyes[e] not in said and (far > 2.2 or min(free, default=FAR) < far + 0.35):
                self.bad = "dot without a sure owner"
            self.owner[i] = eyes[e]

    def gap(self, r, k):
        """Smallest distance between run r and letter k, 0 when they cross."""
        a, b = self.part(k)
        p, q = (np.stack([self.x[s:e + 1], self.y[s:e + 1]], 1) for s, e in ((r[0], r[1]), (a, b)))
        if len(p) > 1 and len(q) > 1:
            return 0.0 if crosses(p, q) else min(point_line(p, q), point_line(q, p))
        return float(np.hypot(*np.moveaxis(p[:, None] - q, -1, 0)).min())

    def bar(self, i, r, b, hit, said):
        if len(hit) == 1:
            self.owner[i] = hit[0]
        elif len(hit) == 2 and hit[1] - hit[0] == 1:  # one bar through a double t, or tf: half for each
            u = self.u[r[0]:r[1] + 1]
            cut = r[0] + int(np.abs(u - (self.stem(hit[0], b["y"]) + self.stem(hit[1], b["y"])) / 2).argmin())
            if cut in (r[0], r[1]):
                self.owner[i] = said[0] if said and said[0] in hit else hit[0]
            else:
                one, two = hit if u[0] < u[-1] else hit[::-1]
                self.owner[i] = [(one, r[0], cut), (two, cut, r[1])]
        elif len(said) == 1 and said[0] in hit:
            self.owner[i] = said[0]
        else:
            self.bad = "bar through several letters"

    def other(self, rest):
        """Second strokes. Without a label of its own a stroke belongs to a letter that it crosses or is close to."""
        for i, r, b, said in rest:
            if len(said) == 1:
                self.owner[i] = said[0]
                continue
            before = [k for k in range(self.n) if self.w.runs[self.home[k]][1] < r[0]]
            after = [k for k in range(self.n) if self.w.runs[self.home[k]][0] > r[1]]
            gaps = [(self.gap(r, k), k) for k in said or range(self.n)]
            ways = sorted((d - 0.5 if d == 0 else d if k in before[-1:] + after[:1] else d + 0.3, k) for d, k in gaps if d < 1)
            if not ways:
                self.bad = "ink without a sure owner"
            elif len(ways) < 2 or ways[1][0] > ways[0][0] + 0.7 or b["len"] < 0.2:
                self.owner[i] = ways[0][1]
            else:
                self.open.append((i, ways[:3]))

    def fall(self):
        """Every stroke down in the word, as (top, foot)."""
        falls = []
        for r0, r1 in self.w.runs:
            y = self.y[r0:r1 + 1].tolist()
            top = foot = 0
            for i in range(1, len(y)):
                if y[i] < y[foot]:
                    foot = i
                if y[i] - y[foot] > 0.13 or i == len(y) - 1:  # it goes up again
                    if y[top] - y[foot] > 0.3:
                        falls.append((r0 + top, r0 + foot))
                    top = foot = i
                elif y[i] > y[top]:
                    top = foot = i
                elif foot == top and y[i] == y[top]:
                    top = foot = i
        self.falls = np.array(falls, int).reshape(-1, 2)

    def downs(self, many):
        """How many strokes go down in the ink of each of these letters? One for an i, two for an n, three for an m."""
        a, b, who = np.array([(p, q, k) for k, strokes in enumerate(many) for p, q in strokes] or [(0, 0, 0)]).T
        hi, lo = np.maximum(a[:, None], self.falls[:, 0]), np.minimum(b[:, None], self.falls[:, 1])
        return np.bincount(who, ((hi < lo) & (self.y[hi] - self.y[lo] > 0.4)).sum(1), len(many)).astype(int).tolist()

    def through(self, p):
        """The stem, as (top, foot), when a cut at point p would go through its middle."""
        for top, foot in self.falls.tolist():
            if top < p < foot:
                drop = self.y[top] - self.y[foot]
                if drop > 0.45 and 0.2 < (self.y[top] - self.y[p]) / drop < 0.8 and abs(self.u[foot] - self.u[top]) < 0.45 * drop:
                    return top, foot
        return None

    def turn(self, i, end, way, up):
        """Follows the pen from point i, forward or back (way), to the last point before it stops rising (up) or falling for good."""
        best, sign = i, 1 if up else -1
        while i != end:
            i += way
            if not self.down[i]:
                break
            if sign * (self.y[i] - self.y[best]) > 0:
                best = i
            elif sign * (self.y[best] - self.y[i]) > 0.13:
                break
        return best

    def between(self, k):
        """Places where letter k may end and the next one begin, best first: (cost, point), the point negative when the pen was up there."""
        lo, hi = min(self.E[k] + self.S[k + 1]), max(self.E[k] + self.S[k + 1])
        a, b = self.core(k), self.core(k + 1)
        half = lambda q, f: q[0] + int(np.searchsorted(self.path[q[0]:q[1] + 1], self.path[q[0]] + f * (self.path[q[1]] - self.path[q[0]])))
        first, last = min(max(half(a, 0.25), self.S[k][0] + 1), lo), max(min(half(b, 0.75), self.E[k + 1][-1] - 1), hi)
        path, down = self.path, self.down
        # The connecting stroke runs from the last foot of this letter to the first top of the next.
        t0, t1 = lo, hi
        if down[hi]:
            t1 = self.turn(hi, last, 1, True)
        foot = self.turn(t1, first, -1, False) if down[t1] else t1
        if self.high[foot] < 0.4 and foot > lo:
            t0 = foot
        elif down[lo] and (self.w.text[k] not in TOP_EXIT or self.high[lo] < 0.4):
            t0 = self.turn(lo, first, -1, False)
        t0 = min(t0, t1)
        if not self.capitals and t0 == lo and down[lo] and self.high[lo] > 0.4:  # a connecting stroke that comes down from the top of this letter
            t0 = self.turn(lo, first, -1, True)
        top = self.y[t1]
        while not self.capitals and t1 < last and down[t1] and down[t1 + 1] and self.y[t1 + 1] > top - 0.1:  # round the top, up to where the next letter goes down
            t1 += 1
            top = max(top, self.y[t1])
        sat = np.zeros(len(self.x), bool)
        for i in self.owner:
            sat[self.w.runs[i][0]:self.w.runs[i][1] + 1] = True
        i = np.arange(self.S[k][-1], self.E[k + 1][0])
        i = i[(self.ink[i] > 0) & ~sat[i]]
        um, ln = (self.u[i] + self.u[i + 1]) / 2, self.ink[i]
        side = lambda t, X, free: (ln * ((i < t) & (um > X + free) | (i >= t) & (um < X - free))).sum(1)  # ink on the wrong side of a line at X
        t = np.arange(first, last + 1)
        t = t[down[t] & ~sat[t] & down[t - 1] & down[np.minimum(t + 1, len(down) - 1)]]
        spots = list(zip(side(t[:, None], self.u[t][:, None], 0.02).tolist(), t.tolist(), [False] * len(t)))
        lines = np.sort(um)[::4][:, None]
        t = first
        while t <= last:
            if not down[t]:  # between two strokes any line will do
                spots.append((side(t, lines, 0).min(initial=FAR if len(lines) else 0) - 0.35, t, True))
                while not down[t]:
                    t += 1
            t += 1
        if not spots:
            return [(FAR, lo)]
        spots.sort(key=lambda s: s[1])
        wrong = np.array([s[0] for s in spots])
        at = np.array([s[1] for s in spots])
        away = np.maximum(0, np.maximum(path[t0] - path[at], path[at] - path[t1]))
        cost, out = wrong + 0.6 * away, []
        left = np.ones(len(spots), bool)
        while left.any() and len(out) < 9:
            j = int(np.where(left, cost, FAR * 2).argmin())
            if out and cost[j] > out[0][0] + 3:
                break
            if spots[j][2]:
                out.append((float(cost[j]), -int(at[j])))
                left[j] = False
                continue
            # The free stretch around it, cut in its middle.
            inside = (at >= t0) & (at <= t1)
            same = lambda q, o: not spots[q][2] and at[q] == at[o] + (q - o) and wrong[q] <= wrong[j] + 0.06 and inside[q] == inside[j]
            a0 = b0 = j
            while a0 and same(a0 - 1, a0):
                a0 -= 1
            while b0 < len(spots) - 1 and same(b0 + 1, b0):
                b0 += 1
            mid = (path[at[a0]] + path[at[b0]]) / 2
            j = a0 + int(np.abs(path[at[a0:b0 + 1]] - mid).argmin())
            if left[j]:
                out.append((float(cost[j]), int(at[j])))
            left[a0:b0 + 1] = False
            left &= (np.abs(path[at] - path[at[j]]) > 0.35) | np.array([s[2] for s in spots])
        # In tight and slanting writing no straight line separates the letters. The place that the labels name is always worth a try.
        # Not in capitals: there the labels often miss the first stroke of an N or M.
        said = np.flatnonzero((at >= t0) & (at <= t1))
        if len(said) and not self.capitals:
            j = said[(wrong[said] + 0.4 * np.abs(path[at[said]] - (path[t0] + path[t1]) / 2)).argmin()]
            if wrong[j] > LABEL or not any(abs(path[abs(p)] - path[at[j]]) < 0.2 for _, p in out):
                out = [(c, p) for c, p in out if c <= LABEL or abs(path[abs(p)] - path[at[j]]) >= 0.2]
                out.append((float(min(wrong[j], LABEL)), int(-at[j] if spots[j][2] else at[j])))
        cheap = {}
        for c, p in out:  # not through a stem, but above or below it
            stem = self.through(p)
            for c, p in [(c + THROUGH, p), (c + 0.1, stem[0]), (c + 0.1, stem[1])] if stem else [(c, p)]:
                cheap[p] = min(c, cheap.get(p, FAR))
        return sorted(((c, p) for p, c in cheap.items()), key=lambda q: q[0])  # of equal ones the first stays first

    def strokes(self, k, left, right):
        """Letter k when its ink runs from point left to point right. Its dots and bars come along."""
        out = []
        for i, (r0, r1) in enumerate(self.w.runs):
            o = self.owner.get(i)
            if o is not None:
                out += [(a, b) for j, a, b in (o if isinstance(o, list) else [(o, r0, r1)]) if j == k]
            elif max(r0, left) < min(r1, right) or (r0 == r1 and left <= r0 <= right):
                out.append((max(r0, left), min(r1, right)))
        return out

    def choose(self, cuts):
        """Cuts the word at these points."""
        self.cuts = cuts
        ends = [0] + [abs(c) for c in cuts] + [len(self.x)]
        self.letters = [self.strokes(k, ends[k], ends[k + 1]) for k in range(self.n)]
        if any(b <= a for a, b in zip(ends[1:-1], ends[2:-1])):
            self.wrong = "cuts out of order"
        elif any(sum(self.path[b] - self.path[a] for a, b in s) < 0.25 for s in self.letters):
            self.wrong = "letter with hardly any ink"
        elif any(self.through(c) for c in cuts):
            self.wrong = "cut through a stem"
        else:
            self.wrong = None


def crosses(p, q):
    a, b, c, d = p[:-1, None], p[1:, None], q[None, :-1], q[None, 1:]
    side = lambda o, s, t: (s[..., 0] - o[..., 0]) * (t[..., 1] - o[..., 1]) - (s[..., 1] - o[..., 1]) * (t[..., 0] - o[..., 0])
    return bool(((side(a, b, c) * side(a, b, d) < 0) & (side(c, d, a) * side(c, d, b) < 0)).any())


def point_line(p, q):
    a, d = q[None, :-1], q[None, 1:] - q[None, :-1]
    t = np.clip(((p[:, None] - a) * d).sum(-1) / np.maximum(1e-9, (d * d).sum(-1)), 0, 1)
    return float(np.hypot(*np.moveaxis(p[:, None] - a - t[..., None] * d, -1, 0)).min())


def scale(words):
    """x-height and slant (degrees, to the right is positive) of one writer, from the labels alone."""
    high, turn = [], np.zeros(36)
    for w in words:
        x, y, z = w.p[:, 0], w.p[:, 1], w.p[:, 2] > 0
        dx, dy = np.diff(x), np.diff(y)
        k = z[1:] & z[:-1] & (dy < 0)
        np.add.at(turn, np.clip(((np.degrees(np.arctan2(-dx[k], -dy[k])) + 90) // 5).astype(int), 0, 35), np.hypot(dx[k], dy[k]))
        for ch, g in zip(w.text, w.groups):
            if ch in SMALL:
                a, b = min(g, key=lambda q: q[1] - q[0])
                i = np.arange(a, min(b, len(x)))
                i = i[z[i]]
                if len(i) > 4:
                    high.append(np.ptp(y[i]))
    soft = np.convolve(turn, [1, 2, 3, 2, 1], "same")
    j = int(soft.argmax())
    near = slice(max(0, j - 1), j + 2)
    return float(np.median(high)), float((soft[near] * (np.arange(36)[near] * 5 - 87.5)).sum() / soft[near].sum())
