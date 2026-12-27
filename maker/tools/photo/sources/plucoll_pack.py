"""PluColl words, from the archive into a few arrays. Nothing is unpacked to disk.

python -I plucoll_pack.py Plucoll-hwr-lbl.tgz FOLDER

PluColl: L. Schomaker, Nijmegen University and Hewlett-Packard, 1994, https://zenodo.org/records/7894283, CC BY 4.0.
points: x, y, pen down, all words one after the other. words: "writer/set/number/word". at: where each word's points begin.
labels: letter, first point, number of points (points counted inside the word). lat: where each word's labels begin.
"""
import os
import re
import sys
import tarfile

import numpy as np

NAME = re.compile(r"^\./Plucoll-hwr-lbl/([a-z]+)/set(\d)/\1-set\2-(\d+)-(.+)\.(hwr|lbl)$")
LIMIT = 200_000  # bytes; the biggest true file is far smaller


def main(archive, out):
    files, odd = {}, []
    with tarfile.open(archive, "r:gz") as t:
        for m in t:
            if m.isdir():
                continue
            hit = NAME.match(m.name)
            if not m.isfile() or not hit or m.size > LIMIT:
                odd.append((m.name, m.size))
                continue
            writer, part, number, word, kind = hit.groups()
            files.setdefault((writer, int(part), int(number), word), {})[kind] = t.extractfile(m).read().decode("latin1")
    points, at, labels, lat, words, bad = [], [0], [], [0], [], {}
    for key in sorted(files):
        f = files[key]
        name = "/".join(map(str, key))
        if len(f) != 2:
            bad[name] = "half a pair"
            continue
        p = [line.split() for line in f["hwr"].split("\n") if line.strip()]
        l = [line.split() for line in f["lbl"].split("\n") if line.strip()]
        if not p or any(len(q) != 3 or not all(re.fullmatch(r"-?\d+", v) for v in q) for q in p):
            bad[name] = "points unreadable"
            continue
        if any(len(q) != 4 or len(q[0]) != 1 or not q[1].isdigit() or not q[2].isdigit() for q in l):
            bad[name] = "labels unreadable: " + repr([q for q in l if len(q) != 4 or len(q[0]) != 1][:2])
            continue
        points.append(np.array(p, np.int32))
        at.append(at[-1] + len(p))
        labels += [(ord(q[0]), int(q[1]), int(q[2])) for q in l]
        lat.append(lat[-1] + len(l))
        words.append(name)
    points = np.concatenate(points)
    os.makedirs(out, exist_ok=True)
    for name, v in dict(points=points, at=np.array(at, np.int32), labels=np.array(labels, np.int32), lat=np.array(lat, np.int32), words=np.array(words)).items():
        np.save(f"{out}/{name}.npy", v)
    print("words", len(words), "points", len(points), "labels", len(labels), "writers", len({w.split("/")[0] for w in words}))
    print("left out", len(bad), list(bad.items())[:20])
    print("other files", len(odd), odd[:10])
    print("pressure", dict(zip(*[v.tolist() for v in np.unique(points[:, 2], return_counts=True)])))


main(*sys.argv[1:3])
