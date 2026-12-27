"""Turns the scans of the CSAFE handwriting set into clean pages with known text.

python -I csafe.py OUT_DIR MANIFEST PROCESSES w0001_s01_pLND_r01.png ...
The scans are white and without print already. This cuts empty paper away, with any dust on it, and notes where writing runs off the scan.
"""
import os, re, sys, time

os.environ["OPENBLAS_NUM_THREADS"] = "1"  # the pages are spread over processes instead
import numpy as np
from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import box, compose, paper_of, pen_level, pieces, run

# The three texts people copied, as in the readme of the set.
TEXT = {
    "LND": "Our London business is good, but Vienna and Berlin are quiet. Mr. D. Lloyd has gone to Switzerland and I hope for good news. "
           "He will be there for a week at 1496 Zermott Street and then goes to Turin and Rome and will join Colonel Parry and arrive at Athens, Greece, "
           "November 27 or December 2. Letters there should be addressed King James Blvd. 3580. We expect Charles E. Fuller Tuesday. "
           "Dr. L. McQuaid and Robert Unger, Esq., left on the 'Y. X.' Express tonight.",
    "WOZ": "Within a short time she was walking briskly toward the Emerald City, her silver shoes tinkling merrily on the hard, yellow roadbed. "
           "The sun shone bright and the birds sang sweet and Dorothy did not feel nearly as bad as you might think a little girl would "
           "who had been suddenly whisked away from her own country and set down in the midst of a strange land.",
    "PHR": "The early bird may get the worm, but the second mouse gets the cheese.",
}
MARGIN = 100  # paper left around the writing, in pixels


def one_page(job):
    """Cleans one scan. Returns its line for the manifest, or None, and a line for the log."""
    file, out = job
    t0 = time.process_time()
    who, text, again = re.search(r"w(\d+)_s01_p([A-Z]+)_r0(\d)\.png$", file).groups()
    name = f"w{who}-{text}-{again}.jpg"
    try:
        light = np.asarray(Image.open(file, formats=["PNG"]).convert("L"))
    except Exception as e:  # one broken scan must not end the run
        return None, f"{name} FAILED: {type(e).__name__} {e}"
    paper = paper_of(light)
    dark = np.maximum(paper, light) - light
    core = box(dark, 1)
    pen = pen_level(dark, core)
    names, size, top = pieces(dark > max(18, 0.15 * pen), core)
    # Dots are paler than strokes. Paler still are only folds and the rims of the paper.
    keep = (size >= 8) & (top >= 0.25 * pen)
    keep[0] = False
    letters = (keep & (size >= 150))[names]
    if not pen or not letters.any():
        return None, f"{name} FAILED: nothing written"
    rim, cut = [], []
    for axis, (first, last) in enumerate((("top", "bottom"), ("left", "right"))):
        # Rows or columns from outside to inside.
        for side, m in ((first, np.moveaxis(letters, axis, 0)), (last, np.moveaxis(letters, axis, 0)[::-1])):
            start = int(np.flatnonzero(m.any(1))[0])
            # Writing that was cut off ends on one straight line, on the rim of the scan or a little before it. There the picture has to end as well.
            # Letters of one line reach the same height by themselves, so above and below it takes more of them.
            ends = np.flatnonzero(m[start : start + 3].any(0))
            straight = 1 + int((np.diff(ends) > 25).sum()) >= (3 if axis else 8)
            if start < 3 or straight:
                cut.append(side)
            rim.append(start if start < 3 or straight else max(0, start - MARGIN))
    h, w = light.shape
    part = np.s_[rim[0] : h - rim[1], rim[2] : w - rim[3]]
    Image.fromarray(compose(light, paper, keep[names])[part]).save(f"{out}/{name}", quality=92, dpi=(300, 300))
    line = dict(file=f"csafe/{name}", writer=f"w{who}", source="csafe", set="tst" if int(who) % 10 == 0 else "trn", text=TEXT[text])
    if cut:
        line["cut"] = cut
    return line, f"{name} pen {pen} pieces {int(keep.sum())} width {w - rim[2] - rim[3]} height {h - rim[0] - rim[1]}{' cut ' + ' '.join(cut) if cut else ''} {time.process_time() - t0:.1f} s"


def main():
    _, out, manifest, processes, *files = sys.argv
    names = ["csafe/{}-{}-{}.jpg".format(*re.search(r"(w\d+)_s01_p([A-Z]+)_r0(\d)\.png$", f).groups()) for f in files]
    run(one_page, [(f, out) for f in files], names, manifest, int(processes))


if __name__ == "__main__":
    main()
