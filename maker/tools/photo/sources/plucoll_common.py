"""PluColl words with their labels sorted out: which label belongs to which letter of the word."""
import itertools

import numpy as np

SMALL = "acemnorsuvwxz"
FAR = 1e9


def fit(entries, text):
    """Labels (letter, first, end) in order of writing, shared out over the letters of the word. Several labels with the same letter
    are alternatives for one letter, or a double letter: the word tells. Returns how badly it fits (0 is perfect) and the labels of each letter."""
    n, m = len(entries), len(text)
    best = [[(FAR, 0)] * (n + 1) for _ in range(m + 1)]
    best[0][0] = (0, 0)
    for k in range(1, m + 1):
        for j in range(k, n + 1):
            for i in range(j - 1, max(-1, j - 9), -1):
                if entries[i][0] != text[k - 1]:
                    break
                if best[k - 1][i][0] >= FAR:
                    continue
                cost, end = best[k - 1][i][0], entries[i][2]
                for _, a, b in entries[i + 1:j]:  # alternatives overlap
                    cost += 5 + a - end if a >= end - 1 else 0
                    end = max(end, b)
                if i:  # letters do not
                    cost += max(0, max(b for _, _, b in entries[max(0, i - 5):i]) - entries[i][1] - 2)
                if cost < best[k][j][0]:
                    best[k][j] = (cost, i)
    if best[m][n][0] >= FAR:
        return FAR, None
    out, j = [], n
    for k in range(m, 0, -1):
        i = best[k][j][1]
        out.append([(a, b) for _, a, b in entries[i:j]])
        j = i
    return best[m][n][0], out[::-1]


class Word:
    """p: points x, y, pen down. runs: first and last point of every piece the pen drew without lifting.
    groups: for each letter its labels (first point, end). why: the reason when the labels do not fit the text."""

    def __init__(self, name, p, labels, vocabulary):
        self.name, self.p = name, p.astype(float)
        self.writer, self.part, self.number, self.text = name.split("/")
        down = np.concatenate([[False], p[:, 2] > 0, [False]])
        self.runs = list(zip(np.flatnonzero(down[1:] & ~down[:-1]).tolist(), (np.flatnonzero(down[:-1] & ~down[1:]) - 1).tolist()))
        self.all = [(chr(c), a, a + n) for c, a, n in labels]
        entries = [e for e in self.all if e[0] not in "_~"]
        self.groups, self.why, self.cost = None, None, 0
        if not entries:
            self.why = "no labels"
        elif [e[1] for e in entries] != sorted(e[1] for e in entries):
            self.why = "labels out of order"
        else:
            self.cost, self.groups = fit(entries, self.text)
            if self.groups is None:
                # In the last set of one writer the label files belong to other words than the ink and the file names.
                spelled = "".join(c for c, _ in itertools.groupby(e[0] for e in entries))
                self.why = "labels of another word" if spelled != single(self.text) and any(single(v) == spelled for v in vocabulary) else "letters without label"


def single(text):
    return "".join(c for c, _ in itertools.groupby(text))


class Words:
    def __init__(self, folder):
        load = lambda name: np.load(f"{folder}/{name}.npy", mmap_mode="r", allow_pickle=False)
        self.points, self.at, self.labels, self.lat, self.names = load("points"), load("at"), load("labels"), load("lat"), load("words").tolist()
        self.vocabulary = sorted({w.split("/")[3] for w in self.names})
        self.index = {}
        for i, w in enumerate(self.names):
            self.index.setdefault(w.split("/")[0], []).append(i)

    def writers(self):
        return list(self.index)

    def word(self, i):
        return Word(self.names[i], np.array(self.points[self.at[i]:self.at[i + 1]]), self.labels[self.lat[i]:self.lat[i + 1]].tolist(), self.vocabulary)

    def of(self, writer):
        return (self.word(i) for i in self.index[writer])
