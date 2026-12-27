"""The same training as train.py for a Mac's own GPU, using MLX. Slower, but needs no other machine.

  .venv/bin/python -I tools/photo/train_mac.py DATA_DIR OUT.bin [--steps 6000] [--heat PATH_OF_HEAT_TOOL]

Writes OUT.bin again every few minutes, so an unfinished run is already useful.
"""
import argparse, json, queue, subprocess, threading, time
from functools import partial
from pathlib import Path
import numpy as np
import mlx.core as mx
import mlx.nn as nn
import mlx.optimizers as optim

ap = argparse.ArgumentParser()
ap.add_argument("data", type=Path), ap.add_argument("out", type=Path)
ap.add_argument("--steps", type=int, default=6000), ap.add_argument("--rate", type=float, default=3.5e-3), ap.add_argument("--from_", type=Path, help="go on from a saved network"), ap.add_argument("--heat", type=Path, help="a program that prints the temperature: pause at 88 degrees, go on at 80"), ap.add_argument("--every", type=int, default=600)
o = ap.parse_args()
SIDE, CELLS, REC, BATCH = 32, 32 * 32, 32 * 32 + 5, 512
STEPS = [(24, 32, 1), (32, 64, 2), (64, 64, 1), (64, 128, 2), (128, 128, 1)]


# The rest of the computer needs its memory too.
mx.set_cache_limit(64 << 20)


class Examples:
    """Reads a block from a random place at every step into a pool, and picks from the pool: one read a step, still well mixed."""

    def __init__(self, pattern, pool=100_000):
        self.pattern, self.rng, self.files = pattern, np.random.default_rng(int(time.time())), []
        self.look()
        self.pool = np.concatenate([self.block(2000) for _ in range(min(pool, self.total) // 2000)])

    def look(self):
        self.files = [(open(f, "rb"), f.stat().st_size // REC) for f in sorted(o.data.glob(self.pattern))]
        self.sizes = np.array([n for _, n in self.files])
        self.total = int(self.sizes.sum())

    def block(self, n):
        f, size = self.files[self.rng.choice(len(self.files), p=self.sizes / self.total)]
        f.seek(int(self.rng.integers(0, size - n + 1)) * REC)
        return np.frombuffer(f.read(n * REC), np.uint8).reshape(-1, REC)

    def next(self, n):
        self.pool[self.rng.integers(0, len(self.pool), n)] = self.block(n)
        return self.pool[self.rng.integers(0, len(self.pool), n)]

    def ahead(self, n, size=12):
        """The same, made ready by a second thread, so that a slow disk does not hold up the learning."""
        ready = queue.Queue(size)

        def work():
            for k in range(1 << 60):
                if k % 400 == 399:
                    # More examples may have arrived since the start.
                    self.look()
                ready.put(self.next(n))

        threading.Thread(target=work, daemon=True).start()
        while True:
            yield ready.get()


train, test = Examples("trn-*.bin"), np.fromfile(sorted(o.data.glob("tst-*.bin"))[0], np.uint8)
test = test[: len(test) // REC * REC].reshape(-1, REC)
N = int(train.pool[:, CELLS].max()) + 1
NOT = N - 1
print("samples", train.total, "test", len(test), "answers", N, flush=True)


def unpack(r):
    p = r[:, :CELLS]
    x = mx.stack([p >> 4, p & 15], -1).astype(mx.float32).reshape(-1, SIDE, SIDE, 2) / 15
    m = r[:, CELLS + 1 :].astype(mx.float32) / 64 - mx.array([0, 0, 0, 2.0])
    return x, m


class Norm(nn.Module):
    """Batch normalising. The sums are matrix products, which this GPU does much faster than the library's way."""

    def __init__(self, n):
        super().__init__()
        self.weight, self.bias, self.running_mean, self.running_var, self.eps = mx.ones((n,)), mx.zeros((n,)), mx.zeros((n,)), mx.ones((n,)), 1e-5
        self.freeze(keys=["running_mean", "running_var"], recurse=False)

    def unfreeze(self, *a, **k):
        super().unfreeze(*a, **k)
        self.freeze(keys=["running_mean", "running_var"], recurse=False)

    def __call__(self, x):
        if self.training:
            y = x.reshape(-1, x.shape[-1])
            one = mx.ones((1, y.shape[0])) / y.shape[0]
            m = (one @ y)[0]
            v = (one @ (y * y))[0] - m * m
            self.running_mean = 0.95 * self.running_mean + 0.05 * mx.stop_gradient(m)
            self.running_var = 0.95 * self.running_var + 0.05 * mx.stop_gradient(v)
        else:
            m, v = self.running_mean, self.running_var
        return (x - m) * mx.rsqrt(v + self.eps) * self.weight + self.bias


class Net(nn.Module):
    """As in train.py. The 1x1 steps are matrix products, which this GPU does ten times faster than as convolutions."""

    def __init__(self, n):
        super().__init__()
        self.first, self.firstn = nn.Conv2d(2, 24, 3, 2, 1, bias=False), Norm(24)
        self.deep = [nn.Conv2d(a, a, 3, s, 1, groups=a, bias=False) for a, b, s in STEPS]
        self.deepn = [Norm(a) for a, b, s in STEPS]
        self.wide = [nn.Linear(a, b, bias=False) for a, b, s in STEPS]
        self.widen = [Norm(b) for a, b, s in STEPS]
        self.sum, self.sumn = nn.Conv2d(128, 128, 4, 1, 0, groups=128, bias=False), Norm(128)
        self.size = nn.Linear(4, 16)
        self.mix, self.mixn = nn.Linear(144, 128, bias=False), Norm(128)
        self.last = nn.Linear(128, n)

    def __call__(self, x, m):
        x = nn.relu(self.firstn(self.first(x)))
        for (a, b, s), d, dn, w, wn in zip(STEPS, self.deep, self.deepn, self.wide, self.widen):
            y = nn.relu(wn(w(nn.relu(dn(d(x))))))
            x = x + y if a == b and s == 1 else y
        x = self.sumn(self.sum(x)).reshape(x.shape[0], -1)
        return self.last(nn.relu(self.mixn(self.mix(mx.concatenate([x, nn.relu(self.size(m))], 1)))))


net = Net(N)
if o.from_:
    net.load_weights(str(o.from_))
steps = o.steps
warm = min(400, steps // 10)
opt = optim.AdamW(optim.join_schedules([optim.linear_schedule(1e-4, o.rate, warm), optim.cosine_decay(o.rate, steps - warm, 1e-5)], [warm]), weight_decay=0.02)
state = [net.state, opt.state, mx.random.state]
grad = nn.value_and_grad(net, lambda n, x, m, y: nn.losses.cross_entropy(n(x, m), y, label_smoothing=0.02, reduction="mean"))


@partial(mx.compile, inputs=state, outputs=state)
def step(r):
    x, m = unpack(r)
    # Hides the surroundings now and then, and is unsure of the size and place of the line.
    x = x * mx.stack([mx.ones((BATCH,)), (mx.random.uniform(shape=(BATCH,)) > 0.05).astype(mx.float32)], 1)[:, None, None, :]
    m = mx.concatenate([m[:, :3] * mx.exp(mx.random.normal((BATCH, 1)) * 0.08), m[:, 3:] + mx.random.normal((BATCH, 1)) * 0.06], 1)
    loss, g = grad(net, x, m, r[:, CELLS].astype(mx.int32))
    g, _ = optim.clip_grad_norm(g, 2.0)
    opt.update(net, g)
    return loss


def check():
    net.eval()
    z = np.concatenate([np.array(net(*unpack(mx.array(test[i : i + 512])))) for i in range(0, min(len(test), 16384), 512)])
    net.train()
    y, p = test[: len(z), CELLS], np.exp(z - z.max(1, keepdims=True))
    p, letter = p / p.sum(1, keepdims=True), test[: len(z), CELLS] != NOT
    best = np.argsort(-z[letter, :NOT], 1)[:, :3]
    return f"right letter {(best[:, 0] == y[letter]).mean():.3f}  in the best three {(best == y[letter, None]).any(1).mean():.3f}  whole letters kept {(p[letter, NOT] < 0.5).mean():.3f}  scraps refused {(p[~letter, NOT] > 0.5).mean():.3f}"


def write():
    """One file for the app: normalising folded into the weights, whole numbers with one scale per output channel."""
    blob, layers = bytearray(), []

    def put(kind, w, bias, **more):
        flat = w.reshape(w.shape[0], -1)
        scale = np.maximum(np.abs(flat).max(1), 1e-9) / 127
        while len(blob) % 4:
            blob.append(0)
        at = len(blob)
        blob.extend(scale.astype("<f4").tobytes()), blob.extend(bias.astype("<f4").tobytes()), blob.extend(np.clip(np.round(flat / scale[:, None]), -127, 127).astype(np.int8).tobytes())
        layers.append({"kind": kind, "out": int(w.shape[0]), "each": int(flat.shape[1]), "at": at, **more})

    def fold(layer, norm):
        w, f = np.array(layer.weight), np.array(norm.weight) / np.sqrt(np.array(norm.running_var) + norm.eps)
        return w * f.reshape(-1, *([1] * (w.ndim - 1))), np.array(norm.bias) - np.array(norm.running_mean) * f

    put("conv", *fold(net.first, net.firstn), side=3, step=2, pad=1)
    for (a, b, s), d, dn, w, wn in zip(STEPS, net.deep, net.deepn, net.wide, net.widen):
        put("deep", *fold(d, dn), side=3, step=s, pad=1)
        put("wide", *fold(w, wn), add=bool(a == b and s == 1))
    put("sum", *fold(net.sum, net.sumn), side=4)
    put("size", np.array(net.size.weight), np.array(net.size.bias))
    put("mix", *fold(net.mix, net.mixn))
    put("last", np.array(net.last.weight), np.array(net.last.bias))
    head = json.dumps({"answers": N, "plan": layers}, separators=(",", ":")).encode()
    head += b" " * (-(len(head) + 4) % 4)
    o.out.write_bytes(len(head).to_bytes(4, "little") + head + bytes(blob))
    net.save_weights(str(o.out.with_suffix(".safetensors")))
    r = test[:: max(1, len(test) // 64)][:64]
    net.eval()
    z = np.array(net(*unpack(mx.array(r))))
    net.train()
    o.out.with_suffix(".expected.json").write_text(json.dumps({"rows": r.tolist(), "answers": z.round(4).tolist()}))


t0, seen, warmest, rested, waiting, rows = time.time(), 0.0, 0, 0.0, [], train.ahead(BATCH)
heat = lambda: int(subprocess.run([str(o.heat)], capture_output=True, text=True).stdout or 0)
for k in range(1, steps + 1):
    if o.heat and k % 100 == 0:
        now, t = heat(), time.time()
        warmest = max(warmest, now)
        while now >= 88 or (time.time() - t > 1 and now > 80):
            time.sleep(2)
            now = heat()
        rested += max(0, time.time() - t - 0.05)
    loss = step(mx.array(next(rows)))
    # Several steps wait in line for the GPU at any time.
    mx.async_eval(state, loss)
    waiting.append(loss)
    if len(waiting) > 4:
        now_loss = waiting.pop(0).item()
        seen = now_loss if k < 8 else 0.98 * seen + 0.02 * now_loss
    if k in (20, 120):
        mark = time.time() if k == 20 else print(f"{BATCH * 100 / (time.time() - mark):.0f} pictures a second", flush=True)
    if k % o.every == 0 or k == steps:
        write()
        print(f"step {k}/{steps} loss {seen:.4f} {check()} {time.time() - t0:.0f}s, {train.total} samples, warmest {warmest}, rested {rested:.0f}s, memory {mx.get_peak_memory() / 1e6:.0f} MB", flush=True)
