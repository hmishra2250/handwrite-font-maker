"""Trains the letter reader on the pictures made by samples.ts and writes the small file the app loads. Needs PyTorch.

  python train.py DATA_DIR OUT.bin [--rounds 12] [--teacher big.pt]     the small network for the app
  python train.py DATA_DIR big.pt --big [--rounds 8]                    a large one, only used to teach the small one

The files are called trn-SOURCE-NUMBER.bin and tst-SOURCE-NUMBER.bin (older ones have no source and count as "uji").
--mix uji=4,ink=2 says how much of each round comes from each source; small sources are repeated for that. The score is
given for each source on its own, because a reader can be good at one kind of handwriting and lost with another.

With --watch DIR/NAME it also writes what the live page (watch.html, see watch.sh) shows: loss, precision and recall on
examples it learns from and on writers it never saw, four times a round, and after every round some pictures it got right
and wrong.

The app's network is about 80,000 numbers, stored as whole numbers from -127 to 127. It looks at one small picture of a
few pieces of writing, with the ink around them, and says how likely each character is, or "not one whole letter".
"""
import argparse, base64, copy, json, subprocess, time
from pathlib import Path
import numpy as np
import torch
import torch.nn as nn
import torch.nn.functional as F

ap = argparse.ArgumentParser()
ap.add_argument("data", type=Path), ap.add_argument("out", type=Path)
ap.add_argument("--rounds", type=int, default=12), ap.add_argument("--batch", type=int, default=1024), ap.add_argument("--rate", type=float, default=6e-3)
ap.add_argument("--big", action="store_true"), ap.add_argument("--teacher", type=Path), ap.add_argument("--wide", type=float, default=1.0)
ap.add_argument("--watch", type=Path), ap.add_argument("--title", default="")
ap.add_argument("--mix", default="", help="shares of the sources, such as uji=4,plucoll=2,ink=2"), ap.add_argument("--round", type=float, default=0, help="million examples in a round, when --mix is given")
ap.add_argument("--go-on", type=int, default=0, help="go on after this round with the large network that is in OUT, for a run that was stopped")
ap.add_argument("--cool", type=int, default=0, help="aim to stay below this many degrees: rest more the warmer the processor or the GPU gets, and stop until it has cooled when it gets there")
o = ap.parse_args()
SIDE, REC, dev = 32, 32 * 32 + 6, torch.device("cuda")
# How many pictures are looked at at once when checking. The examples themselves fill most of the memory, and a large network needs much for each.
LOOK = 1024 if o.big or o.teacher else 4096
torch.backends.cudnn.benchmark = True


sensors = [z / "temp" for z in Path("/sys/class/thermal").glob("thermal_zone*") if (z / "type").read_text().strip() in ("x86_pkg_temp", "TCPU")]
warmest, rested = 0, 0.0


gpu_heat, gpu_seen = 0, 0.0


def heat():
    """Degrees of the hottest of processor and GPU. Asking the GPU is slow, so only every five seconds."""
    global gpu_heat, gpu_seen
    if time.time() - gpu_seen > 5:
        gpu_heat, gpu_seen = int(subprocess.run(["nvidia-smi", "--query-gpu=temperature.gpu", "--format=csv,noheader"], capture_output=True, text=True).stdout or 0), time.time()
    return max([int(z.read_text()) // 1000 for z in sensors] + [gpu_heat])


def breathe():
    """Waits for the GPU without keeping the processor busy, rests a moment, and longer when the machine is warm."""
    global warmest, rested
    if not o.cool:
        return
    done = torch.cuda.Event(blocking=True)
    done.record(), done.synchronize()
    t, now = time.time(), heat()
    warmest = max(warmest, now)
    if now >= o.cool:
        while heat() > o.cool - 2:
            time.sleep(1.5)
    elif now > o.cool - 4:
        # A little slower with every degree: the machine settles just below the limit instead of stopping and starting.
        time.sleep(0.06 * (now - o.cool + 4) ** 2)
    rested += time.time() - t
    report(now)


def save(name, what):
    """Whole or not at all, so that nobody ever reads half a file."""
    part = o.watch / (name + ".part")
    part.write_text(json.dumps(what, separators=(",", ":"))), part.replace(o.watch / name)


told = 0.0


def report(degrees):
    """Where the training stands, every few seconds."""
    global told
    if not o.watch or time.time() - told < 5:
        return
    told = time.time()
    with open(o.watch / "heat.jsonl", "a") as f:
        f.write(json.dumps({"at": round(told), "c": degrees}) + "\n")
    save("now.json", {"at": round(told), "round": round(done / each, 3), "rounds": o.rounds, "seconds": round(told - t0), "rested": round(rested), "c": degrees, "warmest": warmest, "loss": round(seen, 4), "ended": False})


def source(f):
    parts = f.stem.split("-")
    return parts[1] if len(parts) > 2 else "uji"


def load(kind):
    """All examples of one kind on the GPU, and for each source where its examples are."""
    files = sorted(o.data.glob(kind + "-*.bin"), key=lambda f: (source(f), f.name))
    n = [f.stat().st_size // REC for f in files]
    out, where = torch.empty((sum(n), REC), dtype=torch.uint8, device=dev), {}
    at = 0
    for f, k in zip(files, n):
        out[at : at + k] = torch.from_numpy(np.fromfile(f, np.uint8, k * REC).reshape(k, REC)).to(dev)
        where[source(f)] = (where.get(source(f), (at,))[0], at + k)
        at += k
    return out, where


class Shelf:
    """The examples to learn from. They stay on the disk, because those of a thousand people do not fit on the GPU; each round takes out what it needs."""

    def __init__(self, kind):
        self.files, self.part, at = [], {}, 0
        for f in sorted(o.data.glob(kind + "-*.bin"), key=lambda f: (source(f), f.name)):
            m = np.memmap(f, np.uint8, "r").reshape(-1, REC)
            self.files.append((at, m))
            self.part[source(f)] = (self.part.get(source(f), (at,))[0], at + len(m))
            at += len(m)
        self.starts, self.n = np.array([a for a, _ in self.files]), at

    def __len__(self):
        return self.n

    def take(self, rows):
        """Some rows by their numbers, on the GPU, in the same order."""
        i = rows.cpu().numpy()
        order = np.argsort(i)
        out, near = np.empty((len(i), REC), np.uint8), np.searchsorted(self.starts, i[order], "right") - 1
        for k in np.unique(near):
            mine = order[near == k]
            out[mine] = self.files[k][1][i[mine] - self.files[k][0]]
        return torch.from_numpy(out).to(dev)


train, (test, kept) = Shelf("trn"), load("tst")
part, N = train.part, len(json.loads(Path(__file__).with_name("classes.json").read_text())) + 1
NOT = N - 1
mix = {k: float(v) for k, v in (m.split("=") for m in o.mix.split(",") if m)}
size = int(o.round * 1e6) or len(train)
print("samples", len(train), "test", len(test), "answers", N, flush=True)
print("sources", {k: b - a for k, (a, b) in part.items()}, "for testing", {k: b - a for k, (a, b) in kept.items()}, "in a round", {k: round(size * v / sum(mix.values())) for k, v in mix.items()} or size, flush=True)


def deal():
    """The examples of one round in random order. Every source gets its share: a small one comes round several times, a large one only in part."""
    if not mix:
        return torch.randperm(len(train), device=dev)
    out = []
    for name, share in mix.items():
        a, b = part[name]
        want = round(size * share / sum(mix.values()))
        out.append(torch.cat([torch.randperm(b - a, device=dev) for _ in range(-(-want // (b - a)))])[:want] + a)
    out = torch.cat(out)
    return out[torch.randperm(len(out), device=dev)]


def unpack(r):
    p = r[:, : SIDE * SIDE]
    x = torch.stack([(p >> 4).float() / 15, (p & 15).float() / 15], 1).view(-1, 2, SIDE, SIDE)
    m = r[:, SIDE * SIDE + 1 : SIDE * SIDE + 5].float() / 64
    m[:, 3] -= 2
    return x, m, r[:, SIDE * SIDE].long(), r[:, SIDE * SIDE + 5].float() / 255


def vary(x, m):
    """Turns, leans, stretches, bends and shifts every picture a little, makes the pen thicker or thinner, hides a spot or the surroundings now and then."""
    n, U = len(x), lambda a: (torch.rand(len(x), device=dev) * 2 - 1) * a
    turn, lean, sx, sy = U(0.1), U(0.14), 1 + U(0.12), 1 + U(0.12)
    a = torch.stack([torch.stack([sx * torch.cos(turn), -torch.sin(turn) + lean, U(0.06)], 1), torch.stack([torch.sin(turn), sy * torch.cos(turn), U(0.06)], 1)], 1)
    # Bending: a few random pushes, spread smoothly over the picture. A third of the pictures stay straight.
    push = F.interpolate(torch.randn(n, 2, 4, 4, device=dev) * 0.055, size=(SIDE, SIDE), mode="bicubic", align_corners=True) * (torch.rand(n, 1, 1, 1, device=dev) > 0.33)
    x = F.grid_sample(x, F.affine_grid(a, x.shape, align_corners=False) + push.permute(0, 2, 3, 1), align_corners=False)
    pen = U(1).view(n, 1, 1, 1) * 0.7
    x = torch.where(pen > 0, x + pen * (F.max_pool2d(x, 3, 1, 1) - x), x - pen * (-F.max_pool2d(-x, 3, 1, 1) - x)) * (pen.abs() > 0.2) + x * (pen.abs() <= 0.2)
    # One picture in six loses a spot of up to a third of its width: letters must not hang on a single detail.
    at, half, r = torch.rand(n, 2, 1, device=dev) * SIDE, torch.rand(n, 2, 1, device=dev) * SIDE / 6, torch.arange(SIDE, device=dev)[None, None]
    spot = (r - at).abs() < half
    x = x * ~(spot[:, 0, :, None] & spot[:, 1, None, :] & (torch.rand(n, 1, 1, device=dev) < 0.16))[:, None]
    x[:, 1] *= (torch.rand(n, 1, 1, device=dev) > 0.06).float()
    k = torch.exp(torch.randn(n, 1, device=dev) * 0.08)
    return x, torch.cat([m[:, :3] * k, m[:, 3:] + torch.randn(n, 1, device=dev) * 0.06], 1)


class Small(nn.Module):
    """Steps of (3x3 per channel, then 1x1 across channels), each followed by normalising and cutting off below zero."""

    def __init__(self, n, k=1.0):
        super().__init__()
        c = [int(round(v * k / 8) * 8) for v in (24, 32, 64, 64, 128, 128)]
        self.steps = [(c[0], c[1], 1), (c[1], c[2], 2), (c[2], c[3], 1), (c[3], c[4], 2), (c[4], c[5], 1)]
        conv = lambda a, b, f, s=1, p=0, g=1: nn.Sequential(nn.Conv2d(a, b, f, s, p, groups=g, bias=False), nn.BatchNorm2d(b))
        self.first = conv(2, c[0], 3, 2, 1)
        self.deep = nn.ModuleList(conv(a, a, 3, s, 1, a) for a, b, s in self.steps)
        self.wide = nn.ModuleList(conv(a, b, 1) for a, b, s in self.steps)
        self.sum = conv(c[5], c[5], 4, 1, 0, c[5])
        self.size = nn.Linear(4, 16)
        self.mix = nn.Sequential(nn.Linear(c[5] + 16, 128, bias=False), nn.BatchNorm1d(128))
        self.drop, self.last = nn.Dropout(0.1), nn.Linear(128, n)

    def forward(self, x, m):
        x = F.relu(self.first(x))
        for (a, b, s), d, w in zip(self.steps, self.deep, self.wide):
            y = F.relu(w(F.relu(d(x))))
            x = x + y if a == b and s == 1 else y
        x = torch.cat([self.sum(x).flatten(1), F.relu(self.size(m))], 1)
        return self.last(self.drop(F.relu(self.mix(x))))


class Big(nn.Module):
    """A plain residual network, about 3 million numbers. Most of its work is done on small pictures, which keeps the machine cool."""

    def __init__(self, n):
        super().__init__()
        def block(a, b, s):
            return nn.ModuleDict({"go": nn.Sequential(nn.Conv2d(a, b, 3, s, 1, bias=False), nn.BatchNorm2d(b), nn.ReLU(), nn.Conv2d(b, b, 3, 1, 1, bias=False), nn.BatchNorm2d(b)),
                                  "skip": nn.Sequential(nn.Conv2d(a, b, 1, s, bias=False), nn.BatchNorm2d(b)) if a != b or s != 1 else nn.Identity()})
        self.first = nn.Sequential(nn.Conv2d(2, 32, 3, 1, 1, bias=False), nn.BatchNorm2d(32), nn.ReLU())
        self.blocks = nn.ModuleList([block(32, 64, 2), block(64, 64, 1), block(64, 128, 2), block(128, 128, 1), block(128, 256, 2), block(256, 256, 1)])
        self.size = nn.Sequential(nn.Linear(4, 32), nn.ReLU())
        self.last = nn.Sequential(nn.Linear(256 * 4 + 32, 256, bias=False), nn.BatchNorm1d(256), nn.ReLU(), nn.Dropout(0.3), nn.Linear(256, n))

    def forward(self, x, m):
        x = self.first(x)
        for b in self.blocks:
            x = F.relu(b["go"](x) + b["skip"](x))
        return self.last(torch.cat([F.adaptive_avg_pool2d(x, 2).flatten(1), self.size(m)], 1))


net = (Big(N) if o.big else Small(N, o.wide)).to(dev).to(memory_format=torch.channels_last)
print("numbers", sum(p.numel() for p in net.parameters()), flush=True)
teacher = None
if o.teacher:
    teacher = Big(N).to(dev).to(memory_format=torch.channels_last)
    teacher.load_state_dict(torch.load(o.teacher, map_location=dev))
    teacher.eval()
# What gets used is a running average of the network. Early on it looks back only a few steps, later about a thousand.
calm = copy.deepcopy(net)
pairs = [(a, b) for a, b in zip(calm.state_dict().values(), net.state_dict().values()) if a.dtype.is_floating_point]


@torch.no_grad()
def follow(step):
    torch._foreach_lerp_([a for a, _ in pairs], [b for _, b in pairs], 1 - min(0.999, (1 + step) / (10 + step)))


steps = o.rounds * (size // o.batch)
opt = torch.optim.AdamW(net.parameters(), lr=o.rate, weight_decay=0.02, fused=True)
plan = torch.optim.lr_scheduler.OneCycleLR(opt, max_lr=o.rate, total_steps=steps, pct_start=0.08, final_div_factor=300)


@torch.no_grad()
def check(model):
    model.eval()
    z = torch.cat([model(*unpack(test[i : i + LOOK])[:2]).float() for i in range(0, len(test), LOOK)])
    y, good = test[:, SIDE * SIDE].long(), test[:, SIDE * SIDE + 5]
    each = {k: round(float((z[a:b, :NOT].argmax(1) == y[a:b])[good[a:b] > 240].float().mean()), 4) for k, (a, b) in kept.items()}
    letter, nearly, scrap = good > 240, (good > 90) & (good <= 240), y == NOT
    p, right = z.softmax(1), lambda k: (z[k, :NOT].argmax(1) == y[k]).float().mean()
    return (f"right letter {right(letter):.3f}  in the best three {(z[letter, :NOT].topk(3).indices == y[letter, None]).any(1).float().mean():.3f}  not quite whole ones {right(nearly):.3f}  "
            f"whole letters kept {(p[letter, NOT] < 0.5).float().mean():.3f}  scraps refused {(p[scrap, NOT] > 0.5).float().mean():.3f}"
            + (f"  by source {each}" if len(each) > 1 else "")), sum(each.values()) / len(each), each


def pick(rows, seed=7):
    """The same examples every time, so that the curves can be compared. Every source has its share in them."""
    some = torch.randperm(len(rows), generator=torch.Generator().manual_seed(seed))[:16384]
    return rows.take(some) if isinstance(rows, Shelf) else rows[some.to(dev)]


@torch.no_grad()
def look(model, rows):
    """Loss, precision and recall, both sets measured the same way: plain pictures, the averaged network. And who is who."""
    model.eval()
    z = torch.cat([model(*unpack(rows[i : i + LOOK])[:2]).float() for i in range(0, len(rows), LOOK)])
    y, good, f = rows[:, SIDE * SIDE].long(), rows[:, SIDE * SIDE + 5].float() / 255, F.log_softmax(z, 1)
    loss = -(good * f.gather(1, y[:, None])[:, 0] + (1 - good) * f[:, NOT]).mean()
    # It names a letter when it does not say "not one whole letter". Runs that are only nearly whole count neither way.
    p, best = f.exp(), z[:, :NOT].argmax(1)
    named, whole, scrap = p[:, NOT] < 0.5, (y != NOT) & (good > 0.94), y == NOT
    tp, fp, missed = whole & named & (best == y), named & (scrap | (whole & (best != y))), whole & ~named
    n = lambda t: int(t.sum())
    return {"loss": round(loss.item(), 4), "precision": round(n(tp) / max(1, n(tp) + n(fp)), 4), "recall": round(n(tp) / max(1, n(whole)), 4), "tp": n(tp), "fp": n(fp), "missed": n(missed)}, (tp, fp, missed), (y, best, p)


def show(rows, who, answers, seed, many=36):
    """Some pictures at random: the picture, what it is, what it was taken for, and how sure the network was."""
    y, best, p = answers
    out = {}
    for name, hit in zip(("tp", "fp", "missed"), who):
        at = hit.nonzero()[:, 0]
        at = at[torch.randperm(len(at), generator=torch.Generator(dev).manual_seed(seed), device=dev)[:many]]
        out[name] = [[base64.b64encode(rows[i, : SIDE * SIDE].cpu().numpy().tobytes()).decode(), int(y[i]), int(best[i]), round(float(p[i, best[i]]), 3), round(float(p[i, NOT]), 3)] for i in at]
    return out


def watch(at, pictures, by=None):
    """Adds a point to the curves, and after a whole round the pictures."""
    if not o.watch:
        return
    line, pages = {"round": round(at, 3), "seconds": round(time.time() - t0), **({"by": by} if by else {})}, {}
    for name, rows in some.items():
        line[name], who, answers = look(calm, rows)
        if pictures:
            pages[name] = show(rows, who, answers, round(at))
    if pictures:
        save(f"round-{round(at)}.json", {"round": round(at), **pages})
    with open(o.watch / "curves.jsonl", "a") as f:
        f.write(json.dumps(line) + "\n")


A = lambda t: t.detach().float().cpu().numpy()


def fold(pair):
    c, b = pair
    w = A(c.weight)
    if w.ndim == 4:
        w = w.transpose(0, 2, 3, 1)  # out, height, width, in
    f = A(b.weight) / np.sqrt(A(b.running_var) + b.eps)
    return w * f.reshape(-1, *([1] * (w.ndim - 1))), A(b.bias) - A(b.running_mean) * f


def write(net):
    """The large network as it is; the small one as one file for the app: normalising folded into the weights, one scale per output channel."""
    net.eval()
    if o.big:
        return torch.save(net.state_dict(), o.out)
    blob, layers = bytearray(), []

    def put(kind, w, bias, **more):
        """w has its output channel first."""
        flat = w.reshape(w.shape[0], -1)
        scale = np.maximum(np.abs(flat).max(1), 1e-9) / 127
        while len(blob) % 4:
            blob.append(0)
        at = len(blob)
        blob.extend(scale.astype("<f4").tobytes()), blob.extend(bias.astype("<f4").tobytes()), blob.extend(np.clip(np.round(flat / scale[:, None]), -127, 127).astype(np.int8).tobytes())
        layers.append({"kind": kind, "out": int(w.shape[0]), "each": int(flat.shape[1]), "at": at, **more})

    put("conv", *fold(net.first), side=3, step=2, pad=1)
    for (a, b, s), d, w in zip(net.steps, net.deep, net.wide):
        put("deep", *fold(d), side=3, step=s, pad=1)
        put("wide", *fold(w), add=bool(a == b and s == 1))
    put("sum", *fold(net.sum), side=4)
    put("size", A(net.size.weight), A(net.size.bias))
    put("mix", *fold(net.mix))
    put("last", A(net.last.weight), A(net.last.bias))
    head = json.dumps({"answers": N, "plan": layers}, separators=(",", ":")).encode()
    head += b" " * (-(len(head) + 4) % 4)
    o.out.write_bytes(len(head).to_bytes(4, "little") + head + bytes(blob))
    # A few answers for comparing with the code in the app.
    r = test[:: max(1, len(test) // 64)][:64]
    x, m, *_ = unpack(r)
    with torch.no_grad():
        z = net(x, m)
    o.out.with_suffix(".expected.json").write_text(json.dumps({"rows": r.cpu().tolist(), "answers": A(z).round(4).tolist()}))


t0, done, each, seen, best = time.time(), 0, size // o.batch, 0.0, 0.0
if o.watch:
    o.watch.mkdir(parents=True, exist_ok=True)
    # Only what an earlier run of this script left here, and nothing when that run goes on.
    for name in () if o.go_on else ("run.json", "now.json", "curves.jsonl", "heat.jsonl", *(f"round-{i}.json" for i in range(1, 100))):
        (o.watch / name).unlink(missing_ok=True)
    names, some = Path(__file__).with_name("classes.json"), {"train": pick(train), "eval": pick(test)}
    save("run.json", {"title": o.title or o.watch.name, "started": round(t0), "rounds": o.rounds, "train": len(train), "eval": len(test), "looked": len(some["train"]), "numbers": sum(p.numel() for p in net.parameters()), "classes": json.loads(names.read_text()) if names.exists() else []})
    runs = sorted((json.loads(f.read_text())["started"], f.parent.name) for f in o.watch.parent.glob("*/run.json"))
    (o.watch.parent / "runs.json").write_text(json.dumps([name for _, name in runs]))
if o.go_on:
    calm.load_state_dict(torch.load(o.out, map_location=dev)), net.load_state_dict(calm.state_dict())
    done = o.go_on * each
    for _ in range(done):
        plan.step()
for e in range(o.go_on, o.rounds):
    net.train()
    order, n = deal(), 0
    for i in range(0, len(order) - o.batch + 1, o.batch):
        # A quarter of a gigabyte at a time.
        if i % (o.batch * 256) == 0:
            rows = train.take(order[i : i + o.batch * 256])
        x, m, y, good = unpack(rows[i % (o.batch * 256) :][: o.batch])
        x, m = vary(x, m)
        x = x.contiguous(memory_format=torch.channels_last)
        with torch.autocast("cuda", torch.bfloat16):
            z = net(x, m)
            # A run that is nearly one letter is partly that letter and partly a scrap.
            f = F.log_softmax(z.float(), 1)
            loss = -(good * f.gather(1, y[:, None])[:, 0] + (1 - good) * f[:, NOT]).mean() - (0.0 if teacher else 0.02) * f.mean()
            if teacher:
                with torch.no_grad():
                    t = teacher(x, m).float()
                loss = 0.3 * loss + 0.7 * 4 * F.kl_div(F.log_softmax(z.float() / 2, 1), F.log_softmax(t / 2, 1), log_target=True, reduction="batchmean")
        opt.zero_grad(set_to_none=True)
        loss.backward()
        nn.utils.clip_grad_norm_(net.parameters(), 2.0)
        opt.step(), plan.step()
        follow(done)
        done += 1
        if n % 50 == 0:
            seen = 0.8 * seen + 0.2 * loss.item() if n else loss.item()
        n += 1
        if n % 8 == 0:
            breathe()
        if n in (each // 4, each // 2, each * 3 // 4):
            watch(done / each, False)
    words, score, by = check(calm)
    print(f"round {e + 1}/{o.rounds} loss {seen:.4f} {words} {time.time() - t0:.0f}s, of which resting {rested:.0f}s, warmest {warmest}", flush=True)
    watch(e + 1, True, by)
    # Only the best round counts: a large network gets worse on new writers when it goes on too long.
    if score >= best:
        best = score
        write(calm)
        print(f"kept round {e + 1}", flush=True)
if o.watch:
    save("now.json", {"at": round(time.time()), "round": o.rounds, "rounds": o.rounds, "seconds": round(time.time() - t0), "rested": round(rested), "c": heat(), "warmest": warmest, "loss": round(seen, 4), "ended": True})
print("finished", o.out, o.out.stat().st_size, "bytes", flush=True)
