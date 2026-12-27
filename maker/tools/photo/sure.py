"""How sure the app can be of a letter: grows small decision trees on the clues of lib/photo/sure.ts and says how many mistakes would go unasked.

  python -I sure.py MEASURES.jsonl [--save lib/photo/sure-trees.ts]          (measures made by tools/photo/sure.ts)

Every person's letters are judged by trees grown on the other people only. The trees that are saved know everybody.
"""
import collections, sys, json
import numpy as np
from sklearn.ensemble import HistGradientBoostingClassifier

rows = [json.loads(l) for l in open(sys.argv[1], encoding="utf8")]
X = np.array([r["clues"] for r in rows], float)
right = np.array([r["right"] for r in rows], float)
writer = np.array([r["writer"] for r in rows])
doubt = np.array([r["doubt"] for r in rows])
photos = collections.defaultdict(list)
for i, r in enumerate(rows):
    photos[r["photo"]].append(i)
people = sorted(set(writer))
folds = [people[k::7] for k in range(7)]


def grow(x, y, trees, depth, pace, seed=0):
    return HistGradientBoostingClassifier(max_depth=depth, learning_rate=pace, max_iter=trees, min_samples_leaf=30, l2_regularization=5, early_stopping=False, random_state=seed).fit(x, y)


def held_out(*how):
    z = np.zeros(len(rows))
    for f in folds:
        test = np.isin(writer, f)
        z[test] = grow(X[~test], right[~test], *how).decision_function(X[test])
    return z


def outcome(rank, flag):
    """For each character the writing with the highest rank goes into the font. Returns: characters, wrong ones, missing ones, questions, wrong without a question."""
    n = np.zeros(5, int)
    for ids in photos.values():
        best = {}
        for i in ids:
            c = rows[i]["ch"]
            if c not in best or rank[i] > rank[best[c]]:
                best[c] = i
        for c in rows[ids[0]]["chars"]:
            i = best.get(c)
            n += [1, i is None or not right[i], i is None, i is not None and flag[i], i is not None and not flag[i] and not right[i]]
    return n


def tell(name, n):
    print(f"{name:34s} wrong {n[1]:3d} (missing {n[2]})  asks {n[3] / len(photos):5.2f} a photo  silent {n[4]}", flush=True)


flag = np.array([r["sure"] < 0.5 or "unsure" in r["flags"] or "cut-off" in r["flags"] for r in rows])
cut_off = np.array(["cut-off" in r["flags"] for r in rows])
sure = np.clip([r["sure"] for r in rows], 1e-4, 0.9999)
tell("today", outcome(np.log(sure / (1 - sure)) - 3 * doubt, flag))
HOW = (150, 4, 0.05)
for how in (HOW,):
    z = held_out(*how)
    p = 1 / (1 + np.exp(-z))
    print(f"\n{how[0]} trees, {how[1]} deep, pace {how[2]}: loss {-np.mean(right * np.log(p) + (1 - right) * np.log(1 - p)):.4f}")
    for limit in (0.85, 0.9, 0.92, 0.94, 0.95, 0.96, 0.97, 0.98):
        tell(f"  limit {limit}", outcome(z - 3 * doubt, (p < limit) | cut_off))
    for a, b in ((0, 0.5), (0.5, 0.8), (0.8, 0.9), (0.9, 0.95), (0.95, 0.98), (0.98, 0.99), (0.99, 1)):
        here = (p >= a) & (p < b)
        print(f"  called {a} to {b}: {here.sum()} letters, {100 * right[here].mean() if here.any() else 0:.1f} % right")

if "--save" in sys.argv:
    m, small = grow(X, right, *HOW), lambda v: float(f"{v:.5g}")
    trees = []
    for (t,) in m._predictors:
        n = t.nodes
        leaf = n["is_leaf"].astype(bool)
        trees.append([np.where(leaf, -1, n["feature_idx"]).tolist(), [0 if e else small(v) for e, v in zip(leaf, n["num_threshold"])], np.where(leaf, 0, n["left"]).tolist(), np.where(leaf, 0, n["right"]).tolist(), [small(v) if e else 0 for e, v in zip(leaf, n["value"])]])
    head = "/** Made by tools/photo/sure.py. For each tree: which clue a node asks about (-1 at a leaf), the limit, where to go below and above it, and what a leaf adds. */\n"
    with open(sys.argv[sys.argv.index("--save") + 1], "w") as f:
        f.write("/* eslint-disable */\n" + head + "export const TREES: { start: number; trees: number[][][] } = " + json.dumps({"start": small(float(np.ravel(m._baseline_prediction)[0])), "trees": trees}, separators=(",", ":")) + ";\n")
    print(sum(len(t[0]) for t in trees), "nodes")
