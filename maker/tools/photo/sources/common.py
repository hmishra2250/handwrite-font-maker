"""What the scripts that clean scanned handwriting share: telling ink from paper, and running over many pages.

Python is started with -I, so a script that wants this file has to put its own folder on the path first.
"""
import json, os
from multiprocessing import get_context

import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage as nd


def box(a, r):
    """Mean over the square of 2r + 1 pixels around every pixel, in bytes. Of a mask: more than 0 wherever the mask is within r pixels, for r up to 10."""
    a = a * np.uint8(255) if a.dtype == bool else a
    return np.asarray(Image.fromarray(a).filter(ImageFilter.BoxBlur(r)))


def by_block(light, share):
    """For every block of 16 x 16 pixels the brightness that `share` of its pixels stay below."""
    k = 16
    h, w = light.shape
    pad = np.pad(light, ((0, -h % k), (0, -w % k)), mode="edge")[::2, ::2]
    small = pad.reshape(pad.shape[0] // 8, 8, -1, 8).swapaxes(1, 2).reshape(pad.shape[0] // 8, pad.shape[1] // 8, 64)
    n = int(share * 63)
    return np.partition(small, n, axis=2)[:, :, n].astype(np.float32)


def spread(blocks, shape):
    """Block values as a smooth picture of the given shape."""
    size = blocks.shape[1] * 16, blocks.shape[0] * 16
    return np.asarray(Image.fromarray(np.rint(blocks).clip(0, 255).astype(np.uint8)).resize(size, Image.Resampling.BILINEAR))[: shape[0], : shape[1]]


def paper_of(light):
    """Brightness of the bare paper everywhere."""
    return spread(nd.gaussian_filter(nd.median_filter(by_block(light, 0.75), 5), 1.5), light.shape)


def streaks(dark):
    """How dark the streaks are that a dirty scanner draws down the page, times five. Next to nothing on a clean scan."""
    # Of a tall strip one block wide, writing darkens a few blocks, a streak nearly all.
    level = nd.percentile_filter(by_block(dark, 0.85), 40, size=(41, 1))
    return spread(5 * nd.maximum_filter1d(level, 3, axis=1), dark.shape)


def pieces(mask, value=None):
    """Connected pieces of the mask, their sizes and the highest value in each."""
    names, n = nd.label(mask, np.ones((3, 3)))
    at = np.flatnonzero(mask)
    who, top = names.ravel()[at], np.zeros(n + 1, np.uint8)
    if value is not None:
        np.maximum.at(top, who, value.ravel()[at])
    return names, np.bincount(who, minlength=n + 1), top


def pen_level(dark, core):
    """How dark this pen writes, over all its pieces, large ones count more. 0 if nothing is written."""
    _, size, top = pieces(dark > 22, core)
    real = (size > 60) & (top > 70)
    if not real.any():
        return 0
    order = np.argsort(top[real])
    return int(top[real][order][np.searchsorted(np.cumsum(size[real][order]), size[real].sum() / 2)])


def compose(light, paper, mask):
    """The ink under the mask with its own soft rim, a few pixels further on the bare paper begins."""
    soft = box(box(mask, 3) > 0, 1)
    out, at = paper.copy(), np.nonzero(soft)
    out[at] = np.rint(paper[at] + soft[at] / 255 * (light[at].astype(np.float32) - paper[at])).clip(0, 255)
    return out


def run(work, jobs, names, manifest, processes):
    """Does all jobs whose page is not in the manifest yet. `work` returns the page's line for the manifest, or None, and a line for the log."""
    done = {json.loads(line)["file"] for line in open(manifest, encoding="utf8")} if os.path.exists(manifest) else set()
    todo = [job for job, name in zip(jobs, names) if name not in done]
    with open(manifest, "a", encoding="utf8") as m, get_context("fork").Pool(processes) as pool:
        for line, log in pool.imap(work, todo):
            print(log, flush=True)
            if line:
                print(json.dumps(line, ensure_ascii=False), file=m, flush=True)
