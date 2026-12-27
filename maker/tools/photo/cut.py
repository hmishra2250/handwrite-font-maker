"""Trains the network that says which ink belongs to a letter, on the examples masks.ts makes. Needs PyTorch and a graphics card.

  python cut.py DATA_DIR OUT.bin [--rounds 12] [--mix uji=3,plucoll=1 --round 0.15] [--watch DIR/NAME] [--cool 87]

It sees 48 x 48 spots around a letter: the ink the matching gave the letter and the other ink, which letter it should be and which
letters come before and after it. It answers for every spot how likely its ink is part of the letter. A letter counts as cut right when at
least 92 % of its ink is found and the ink of others that comes along is at most 10 % of it. Files are called trn-SOURCE-NUMBER.bin and tst-SOURCE-NUMBER.bin.
"""
import argparse, base64, copy, json, subprocess, time
from pathlib import Path
import numpy as np
import torch
import torch.nn as nn
import torch.nn.functional as F

ap = argparse.ArgumentParser()
ap.add_argument("data", type=Path), ap.add_argument("out", type=Path)
ap.add_argument("--rounds", type=int, default=12), ap.add_argument("--batch", type=int, default=256), ap.add_argument("--rate", type=float, default=5e-3), ap.add_argument("--channels", default="12,24,48,64", help="from the full 48 x 48 spots down to 6 x 6, multiples of 4")
ap.add_argument("--mix", default="", help="shares of the sources, such as uji=3,plucoll=1"), ap.add_argument("--round", type=float, default=0, help="million examples in a round, when --mix is given")
ap.add_argument("--watch", type=Path), ap.add_argument("--title", default="Cutting network"), ap.add_argument("--start", type=Path, help="weights to go on from (OUT.pt of an earlier run)")
ap.add_argument("--cool", type=int, default=87, help="stop until it has cooled when the processor or the graphics card gets this warm, and rest more the closer it comes")
ap.add_argument("--gentle", type=float, default=0, help="after every bit of work rest this many times as long, on a machine that is warm already")
o = ap.parse_args()
S, SPOTS, REC, NONE, dev = 48, 48 * 48, 48 * 48 * 2 + 8, 114, torch.device("cuda")
C = [int(v) for v in o.channels.split(",")]
torch.backends.cudnn.benchmark = True

sensors = [z / "temp" for z in Path("/sys/class/thermal").glob("thermal_zone*") if (z / "type").read_text().strip() in ("x86_pkg_temp", "TCPU")]
card, card_seen, warmest, rested, told, woke = 0, 0.0, 0, 0.0, 0.0, 0.0


def heat():
    """Degrees of the hottest of processor and graphics card. Asking the card is slow, so only every five seconds."""
    global card, card_seen
    if time.time() - card_seen > 5:
        card, card_seen = int(subprocess.run(["nvidia-smi", "--query-gpu=temperature.gpu", "--format=csv,noheader"], capture_output=True, text=True).stdout or 0), time.time()
    return max([int(z.read_text()) // 1000 for z in sensors] + [card])


def breathe():
    """Waits for the card without keeping the processor busy, rests longer when the machine is warm, and says where the training stands."""
    global warmest, rested, told, woke
    end = torch.cuda.Event(blocking=True)
    end.record(), end.synchronize()
    t, now = time.time(), heat()
    warmest = max(warmest, now)
    if o.gentle and woke:
        time.sleep(min(2, o.gentle * (t - woke)))
    if now >= o.cool:
        while heat() > o.cool - 2:
            time.sleep(1)
    elif now > o.cool - 4:
        time.sleep(0.03 * (now - o.cool + 4) ** 2)
    rested += time.time() - t
    woke = time.time()
    if o.watch and time.time() - told > 5:
        told = time.time()
        with open(o.watch / "heat.jsonl", "a") as f:
            f.write(json.dumps({"at": round(told), "c": now}) + "\n")
        save("now.json", {"at": round(told), "round": round(done / each, 3), "rounds": o.rounds, "seconds": round(told - t0), "rested": round(rested), "c": now, "warmest": warmest, "loss": round(seen, 4), "ended": False})


def save(name, what):
    """Whole or not at all, so that nobody ever reads half a file."""
    part = o.watch / (name + ".part")
    part.write_text(json.dumps(what, separators=(",", ":"))), part.replace(o.watch / name)


def load(kind):
    """All examples on the card, one file after the other so that this machine's own memory holds only one, and where each source starts and ends."""
    files = sorted(o.data.glob(kind + "-*.bin"), key=lambda f: (f.stem.split("-")[1], f.name))
    sizes, where, at = [f.stat().st_size // REC for f in files], {}, 0
    rows = torch.empty((sum(sizes), REC), dtype=torch.uint8, device=dev)
    for f, n in zip(files, sizes):
        rows[at : at + n] = torch.from_numpy(np.fromfile(f, np.uint8, n * REC).reshape(n, REC)).to(dev)
        k = f.stem.split("-")[1]
        where[k], at = (where.get(k, (at,))[0], at + n), at + n
    return rows, where


def unpack(r):
    p, e = r[:, : 2 * SPOTS].view(-1, S, S, 2), r[:, 2 * SPOTS :]
    return torch.stack([(p[..., 0] >> 4).float() / 15, (p[..., 0] & 15).float() / 15], 1), p[..., 1].float() / 15, e[:, :3].long().clamp(max=NONE), e[:, 3:].float() / 40 - 2


def vary(x, t):
    """Turns, leans, stretches and shifts every example a little, and now and then forgets which ink the matching gave the letter."""
    n, U = len(x), lambda a: (torch.rand(len(x), device=dev) * 2 - 1) * a
    turn, lean, sx, sy = U(0.12), U(0.16), 1 + U(0.12), 1 + U(0.12)
    a = torch.stack([torch.stack([sx * torch.cos(turn), -torch.sin(turn) + lean, U(0.05)], 1), torch.stack([torch.sin(turn), sy * torch.cos(turn), U(0.05)], 1)], 1)
    push = F.interpolate(torch.randn(n, 2, 4, 4, device=dev) * 0.03, size=(S, S), mode="bicubic", align_corners=True) * (torch.rand(n, 1, 1, 1, device=dev) > 0.4)
    ink = x.sum(1, keepdim=True)
    y = F.grid_sample(torch.cat([x, t[:, None] * ink], 1), F.affine_grid(a, (n, 3, S, S), align_corners=False) + push.permute(0, 2, 3, 1), align_corners=False)
    x, ink = y[:, :2], y[:, :2].sum(1, keepdim=True)
    t = torch.where(ink > 0.03, (y[:, 2:] / ink.clamp(min=0.03)).clamp(0, 1), 0)[:, 0]
    blind = torch.rand(n, 1, 1, 1, device=dev) < 0.05
    return torch.where(blind, torch.cat([torch.zeros_like(ink), ink], 1), x), t


conv = lambda a, b, f, s=1, g=1: nn.Sequential(nn.Conv2d(a, b, f, s, f // 2, groups=g, bias=False), nn.BatchNorm2d(b))


class Step(nn.Module):
    """3x3 per channel, then 1x1 across channels. Keeps what came in when the size stays the same."""

    def __init__(self, a, b, s=1):
        super().__init__()
        self.deep, self.wide, self.add = conv(a, a, 3, s, a), conv(a, b, 1), a == b and s == 1

    def forward(self, x):
        y = F.relu(self.wide(F.relu(self.deep(x))))
        return x + y if self.add else y


class Tell(nn.Module):
    """Scales and shifts every channel by what is known about the letter."""

    def __init__(self, k, c):
        super().__init__()
        self.says = nn.Linear(k, 2 * c)

    def forward(self, x, k):
        s, t = self.says(k)[:, :, None, None].chunk(2, 1)
        return x * (1 + s) + t


class Cutter(nn.Module):
    def __init__(self):
        super().__init__()
        a, b, c, d = C
        self.names, self.known = nn.Embedding(NONE + 1, 16), nn.Linear(16 * 3 + 5, 64)
        self.first, self.down1, self.same1, self.down2, self.same2, self.down3 = conv(2, a, 3), Step(a, b, 2), Step(b, b), Step(b, c, 2), Step(c, c), Step(c, d, 2)
        self.tell0, self.mid1, self.mid2 = Tell(64, d), Step(d, d), Step(d, d)
        self.up3, self.tell3, self.same3 = conv(d, c, 1), Tell(64, c), Step(c, c)
        self.up2, self.tell2, self.same4 = conv(c, b, 1), Tell(64, b), Step(b, b)
        self.up1, self.tell1, self.same5 = conv(b, a, 1), Tell(64, a), Step(a, a)
        self.last = nn.Conv2d(a, 1, 1)

    def forward(self, x, names, m):
        k = F.relu(self.known(torch.cat([self.names(names).flatten(1), m], 1)))
        grow = lambda v: F.interpolate(v, scale_factor=2, mode="nearest")
        x1 = F.relu(self.first(x))
        x2 = self.same1(self.down1(x1))
        x3 = self.same2(self.down2(x2))
        x = self.mid2(self.mid1(self.tell0(self.down3(x3), k)))
        x = self.same3(self.tell3(grow(F.relu(self.up3(x))) + x3, k))
        x = self.same4(self.tell2(grow(F.relu(self.up2(x))) + x2, k))
        x = self.same5(self.tell1(grow(F.relu(self.up1(x))) + x1, k))
        return self.last(x)[:, 0]


(train, part), (test, kept) = load("trn"), load("tst")
net = Cutter().to(dev).to(memory_format=torch.channels_last)
if o.start:
    net.load_state_dict(torch.load(o.start, map_location=dev))
calm = copy.deepcopy(net)
pairs = [(a, b) for a, b in zip(calm.state_dict().values(), net.state_dict().values()) if a.dtype.is_floating_point]
numbers, mix = sum(p.numel() for p in net.parameters()), {k: float(v) for k, v in (m.split("=") for m in o.mix.split(",") if m)}
size = int(o.round * 1e6) or len(train)
print("examples", {k: b - a for k, (a, b) in part.items()}, "for testing", {k: b - a for k, (a, b) in kept.items()}, "in a round", size, "numbers", numbers, flush=True)
steps = o.rounds * (size // o.batch)
opt = torch.optim.AdamW(net.parameters(), lr=o.rate, weight_decay=0.01, fused=True)
plan = torch.optim.lr_scheduler.OneCycleLR(opt, max_lr=o.rate, total_steps=steps, pct_start=0.08, final_div_factor=200)


def deal():
    """The examples of one round in random order, every source with its share."""
    if not mix:
        return torch.randperm(len(train), device=dev)
    out = []
    for name, share in mix.items():
        a, b = part[name]
        want = round(size * share / sum(mix.values()))
        out.append(torch.cat([torch.randperm(b - a, device=dev) for _ in range(-(-want // (b - a)))])[:want] + a)
    out = torch.cat(out)
    return out[torch.randperm(len(out), device=dev)]


def losses(z, t, ink):
    each = (F.binary_cross_entropy_with_logits(z, t, reduction="none") * ink).sum((1, 2)) / (ink.sum((1, 2)) + 1)
    p = z.sigmoid() * ink
    return each, 1 - (2 * (p * t).sum((1, 2)) + 1) / (p.sum((1, 2)) + (t * ink).sum((1, 2)) + 1)


@torch.no_grad()
def look(rows):
    """For every example: its loss, how much of the letter is found and how much of others comes along, after the network and before."""
    calm.eval()
    out = []
    for i in range(0, len(rows), 2048):
        x, t, names, m = unpack(rows[i : i + 2048])
        ink, z = x.sum(1), calm(x, names, m)
        all_ = (t * ink).sum((1, 2)) + 1e-6
        held = lambda y: ((y * t).sum((1, 2)) / all_, (y * (1 - t)).sum((1, 2)) / all_)
        out.append(torch.stack([losses(z, t, ink)[0], *held((z > 0) * ink), *held(x[:, 0])]))
    return torch.cat(out, 1)


@torch.no_grad()
def pictures(rows):
    """One byte a spot: how much ink (lower half), and what became of it: 0 other ink, 1 found, 2 taken from others, 3 left out."""
    x, t, names, m = unpack(rows)
    yes, t, ink = calm(x, names, m) > 0, t > 0.5, x.sum(1).clamp(max=1)
    kind = torch.where(yes, torch.where(t, 1, 2), torch.where(t, 3, 0))
    return [base64.b64encode(v.tobytes()).decode() for v in (kind * 16 + (ink * 15).round()).to(torch.uint8).cpu().numpy()]


some = {"train": train[torch.randperm(len(train), generator=torch.Generator(dev).manual_seed(7), device=dev)[:8000]], "eval": test}


def watch(at, whole):
    line, pages = {"round": round(at, 3), "seconds": round(time.time() - t0)}, {}
    for name, rows in some.items():
        loss, got, extra, got0, extra0 = look(rows)
        ok, foreign = (got >= 0.92) & (extra <= 0.1), extra > 0.1
        missed, n = ~ok & ~foreign, lambda v: int(v.sum())
        line[name] = {"loss": round(float(loss.mean()), 4), "precision": round(n(ok) / max(1, n(ok | foreign)), 4), "recall": round(n(ok) / len(rows), 4), "tp": n(ok), "fp": n(foreign), "missed": n(missed), "before": round(float(((got0 >= 0.92) & (extra0 <= 0.1)).float().mean()), 4)}
        if name == "eval":
            line["by"] = {k: round(float(ok[a:b].float().mean()), 4) for k, (a, b) in kept.items()}
        if whole and o.watch:
            pages[name] = {}
            for k, hit in (("tp", ok), ("fp", foreign), ("missed", missed)):
                i = hit.nonzero()[:, 0]
                i = i[torch.randperm(len(i), generator=torch.Generator(dev).manual_seed(round(at)), device=dev)[:36]]
                pages[name][k] = [[p, int(c), round(float(g), 2), round(float(e), 2)] for p, c, g, e in zip(pictures(rows[i]), rows[i, 2 * SPOTS], got[i], extra[i])] if len(i) else []
    if o.watch:
        if whole:
            save(f"round-{round(at)}.json", {"round": round(at), **pages})
        with open(o.watch / "curves.jsonl", "a") as f:
            f.write(json.dumps(line if whole else {k: v for k, v in line.items() if k != "by"}) + "\n")
    return line


def write(n):
    """Everything the app needs as one file: normalising folded into the weights, whole numbers from -127 to 127 with one scale for each output."""
    n.eval()
    A, blob, layers = lambda t: t.detach().float().cpu().numpy(), bytearray(), []

    def put(kind, w, bias=None, **more):
        """w has its output first."""
        flat = w.reshape(w.shape[0], -1)
        scale = np.maximum(np.abs(flat).max(1), 1e-9) / 127
        blob.extend(b"\0" * (-len(blob) % 4))
        at = len(blob)
        blob.extend(scale.astype("<f4").tobytes()), blob.extend((np.zeros(len(w)) if bias is None else bias).astype("<f4").tobytes()), blob.extend(np.clip(np.round(flat / scale[:, None]), -127, 127).astype(np.int8).tobytes())
        layers.append({"kind": kind, "out": int(w.shape[0]), "each": int(flat.shape[1]), "at": at, **more})

    def fold(pair):
        c, b = pair
        f = A(b.weight) / np.sqrt(A(b.running_var) + b.eps)
        return A(c.weight).transpose(0, 2, 3, 1) * f[:, None, None, None], A(b.bias) - A(b.running_mean) * f

    def step(s, stride=1):
        put("deep", *fold(s.deep), step=stride), put("wide", *fold(s.wide), add=bool(s.add))

    tell = lambda t: put("tell", A(t.says.weight), A(t.says.bias))
    put("names", A(n.names.weight)), put("known", A(n.known.weight), A(n.known.bias))
    put("conv", *fold(n.first), keep=1)
    step(n.down1, 2), step(n.same1), layers[-1].update(keep=2)
    step(n.down2, 2), step(n.same2), layers[-1].update(keep=3)
    step(n.down3, 2), tell(n.tell0), step(n.mid1), step(n.mid2)
    for up, t, s, k in ((n.up3, n.tell3, n.same3, 3), (n.up2, n.tell2, n.same4, 2), (n.up1, n.tell1, n.same5, 1)):
        put("wide", *fold(up), add=False), layers[-1].update(grow=k), tell(t), step(s)
    put("last", A(n.last.weight), A(n.last.bias))
    head = json.dumps({"plan": layers}, separators=(",", ":")).encode()
    head += b" " * (-(len(head) + 4) % 4)
    o.out.write_bytes(len(head).to_bytes(4, "little") + head + bytes(blob))
    r = test[:: max(1, len(test) // 24)][:24]
    x, _, names, m = unpack(r)
    with torch.no_grad():
        o.out.with_suffix(".expected.json").write_text(json.dumps({"rows": r.cpu().tolist(), "answers": A(n(x, names, m).flatten(1)).round(3).tolist()}))
    torch.save(n.state_dict(), o.out.with_suffix(".pt"))


t0, done, each, seen, best = time.time(), 0, size // o.batch, 0.0, 0.0
if o.watch:
    o.watch.mkdir(parents=True, exist_ok=True)
    for name in ("run.json", "now.json", "curves.jsonl", "heat.jsonl", *(f"round-{i}.json" for i in range(1, 100))):
        (o.watch / name).unlink(missing_ok=True)
    names = Path(__file__).with_name("classes.json")
    save("run.json", {"title": o.title, "kind": "cut", "started": round(t0), "rounds": o.rounds, "train": len(train), "eval": len(test), "looked": len(some["train"]), "numbers": numbers, "classes": json.loads(names.read_text()) if names.exists() else []})
    runs = sorted((json.loads(f.read_text())["started"], f.parent.name) for f in o.watch.parent.glob("*/run.json"))
    (o.watch.parent / "runs.json").write_text(json.dumps([name for _, name in runs]))
for e in range(o.rounds):
    net.train()
    order, n = deal(), 0
    for i in range(0, len(order) - o.batch + 1, o.batch):
        if n >= each:
            break
        x, t, names, m = unpack(train[order[i : i + o.batch]])
        x, t = vary(x, t)
        with torch.autocast("cuda", torch.bfloat16):
            z = net(x.contiguous(memory_format=torch.channels_last), names, m + torch.randn_like(m) * 0.02)
        one, two = losses(z.float(), t, x.sum(1))
        loss = (one + 0.5 * two).mean()
        opt.zero_grad(set_to_none=True)
        loss.backward()
        nn.utils.clip_grad_norm_(net.parameters(), 1.0)
        opt.step(), plan.step()
        done, n = done + 1, n + 1
        with torch.no_grad():
            torch._foreach_lerp_([a for a, _ in pairs], [b for _, b in pairs], 1 - min(0.998, (1 + done) / (10 + done)))
        if n % 20 == 1:
            seen = 0.8 * seen + 0.2 * loss.item() if done > 1 else loss.item()
        if n % 4 == 0:
            breathe()
        if n in (each // 3, each * 2 // 3):
            watch(done / each, False)
    line = watch(e + 1, True)
    print(f"round {e + 1}/{o.rounds} loss {seen:.4f} | cut right: unseen people {line['eval']['recall']:.3f} (before the network {line['eval']['before']:.3f}) {line['by']}, examples it learns from {line['train']['recall']:.3f} | {time.time() - t0:.0f}s, of which resting {rested:.0f}s, warmest {warmest}", flush=True)
    if line["eval"]["recall"] >= best:
        best = line["eval"]["recall"]
        write(calm)
if o.watch:
    save("now.json", {"at": round(time.time()), "round": o.rounds, "rounds": o.rounds, "seconds": round(time.time() - t0), "rested": round(rested), "c": heat(), "warmest": warmest, "loss": round(seen, 4), "ended": True})
print("finished", o.out, o.out.stat().st_size, "bytes", flush=True)
