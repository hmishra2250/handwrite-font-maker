// Reads test photos of filled sheets and compares every letter with the strokes it was drawn from.
// node tools/run.mjs tools/sheet/bench.ts PHOTO... [--out FOLDER]   (photos from make_photos.py, with their JSON)
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { basename, join } from "node:path";
import { bounds, dist, median, penWidth } from "@/lib/pen/geom";
import { looksLikeSheet, readSheet } from "@/lib/sheet/read";
import type { Ink, Letter, Vec } from "@/lib/types";
import { loadPhoto } from "../photo/load";
import { contactSheet, inkPath } from "../picture";

type Truth = { sheet: string; page: number; printer: string; pen: string; ink: string; desk: string; penWidth: number; pixelsPerMm: number; size: [number, number]; letters: ({ cell: number; ch: string; kind: string; strokes: Vec[][] } | null)[] };
const args = process.argv.slice(2), out = args.includes("--out") ? args[args.indexOf("--out") + 1] : "", files = args.filter((a, i) => a.endsWith(".jpg") && args[i - 1] !== "--out");
if (out) mkdirSync(out, { recursive: true });

const near = (p: Vec, [a, b]: [Vec, Vec]) => {
  const dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)));
  return dist(p, [a[0] + dx * t, a[1] + dy * t]);
};
const sidesOf = (lines: Vec[][], closed: boolean) => lines.flatMap((l) => l.map((p, i): [Vec, Vec] => [p, l[i + 1] ?? (closed ? l[0] : p)]));
/** Where a level line runs into the ink and out of it again, from left to right. */
const crossings = (ink: Ink, y: number) => {
  const at: Vec[] = [], out: Vec[] = [];
  for (const r of ink) for (let i = 0, a = r[r.length - 1]; i < r.length; a = r[i++]) if (a[1] > y !== r[i][1] > y) at.push([a[0] + ((r[i][0] - a[0]) * (y - a[1])) / (r[i][1] - a[1]), r[i][1] > a[1] ? 1 : -1]);
  let turns = 0, from = 0;
  for (const [x, way] of at.sort((a, b) => a[0] - b[0])) {
    if (!turns) from = x;
    turns += way;
    if (!turns) out.push([from, x]);
  }
  return out;
};
/** A quick way to ask how far a point is from lines, as long as it is less than `reach`: keeps the lines by square millimetre. */
function distances(sides: [Vec, Vec][], reach: number): (p: Vec) => number {
  const boxes = new Map<string, [Vec, Vec][]>();
  for (const s of sides) {
    const x = s.map((p) => p[0]), y = s.map((p) => p[1]);
    for (let i = Math.floor(Math.min(...x) - reach); i <= Math.max(...x) + reach; i++) for (let j = Math.floor(Math.min(...y) - reach); j <= Math.max(...y) + reach; j++) {
      const key = `${i},${j}`, box = boxes.get(key);
      if (box) box.push(s);
      else boxes.set(key, [s]);
    }
  }
  return (p) => (boxes.get(`${Math.floor(p[0])},${Math.floor(p[1])}`) ?? []).reduce((m, s) => Math.min(m, near(p, s)), Infinity);
}

/** How much of the true pen path is there, how much ink is where there was none, and how well both areas agree. */
function compare(ink: Ink, strokes: Vec[][], pen: number) {
  const path = sidesOf(strokes, false), toPath = distances(path, pen / 2 + 0.3), toEdge = distances(sidesOf(ink, true), 0.15), within = (lines: Vec[], x: number) => lines.some(([a, b]) => x > a && x < b);
  let covered = 0, count = 0;
  for (const [a, b] of path) for (let k = 0, n = Math.max(1, Math.ceil(dist(a, b) / 0.12)); k < n; k++, count++) {
    const p: Vec = [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n];
    if (toEdge(p) < 0.12 || within(crossings(ink, p[1]), p[0])) covered++;
  }
  const A = bounds(ink), B = bounds(strokes), x0 = Math.min(A.x, B.x - pen), y0 = Math.min(A.y, B.y - pen), x1 = Math.max(A.x + A.w, B.x + B.w + pen), y1 = Math.max(A.y + A.h, B.y + B.h + pen), step = Math.max(0.1, pen / 5);
  let area = 0, extra = 0, both = 0, any = 0;
  for (let y = y0; y < y1; y += step) for (let x = x0, lines = crossings(ink, y); x < x1; x += step) {
    const d = toPath([x, y]), a = within(lines, x), b = d < pen / 2;
    if (a) area++;
    if (a && d > pen / 2 + 0.25) extra++;
    if (a && b) both++;
    if (a || b) any++;
  }
  return { cover: covered / count, extra: extra / Math.max(1, area), same: both / Math.max(1, any) };
}

const all = { photos: 0, read: 0, letters: 0, whole: 0, moved: 0, warned: 0, ghosts: 0, same: [] as number[], ms: [] as number[], look: [] as number[] };
for (const file of files) {
  const truthFile = file.replace(/\.jpg$/, ".json"), truth: Truth | null = existsSync(truthFile) ? JSON.parse(readFileSync(truthFile, "utf8")) : null, { data, w, h } = await loadPhoto(file), name = basename(file, ".jpg");
  const cpu = <T>(f: () => T): [T, number] => {
    const from = process.cpuUsage(), v = f(), t = process.cpuUsage(from);
    return [v, (t.user + t.system) / 1000];
  };
  const [looks, lookMs] = cpu(() => looksLikeSheet(data, w, h)), [read, ms] = cpu(() => readSheet(data, w, h));
  const wanted = truth?.letters.filter((l) => l) ?? [];
  all.photos++;
  all.ms.push(ms);
  all.look.push(lookMs);
  const about = truth ? `${truth.printer} ${truth.pen} ${truth.ink} ${truth.penWidth.toFixed(2)} ${truth.pixelsPerMm.toFixed(1)}/mm` : "";
  if (!read.ok) {
    all.letters += wanted.length;
    console.log(name.padEnd(14), about.padEnd(34), `${w}x${h}`, "looks", looks, "NOT READ:", read.why, `${wanted.length} letters`, `${ms.toFixed(0)} ms`);
    continue;
  }
  all.read++;
  const got = new Map(read.letters.map((l) => [Number(l.id.split("-")[1]), l])), bad: string[] = [], same: number[] = [], high: number[] = [];
  // Font units per millimetre, and back to where the letter was on the sheet.
  const unit = median(read.letters.map((l) => (10 * Math.max(bounds(l.ink).h, bounds(l.ink).w)) / Math.max(l.from!.box.h, l.from!.box.w))), back = (l: Letter): Ink => {
    const b = bounds(l.ink), { x, y } = l.from!.box;
    return l.ink.map((r) => r.map(([u, v]): Vec => [x / 10 - 5 + u / unit, y / 10 - 5 + (b.y + b.h - v) / unit]));
  };
  let whole = 0, warned = 0, ghosts = 0;
  const items: Parameters<typeof contactSheet>[1] = [];
  truth?.letters.forEach((t, i) => {
    const l = got.get(i);
    if (!t) return void (l && (ghosts++, bad.push(`ghost ${l.ch}`)));
    if (!l) return void bad.push(`${t.ch}:gone(${t.kind})`);
    const good = (c: ReturnType<typeof compare>) => c.cover >= 0.97 && c.extra <= 0.06 && l.ch === t.ch, ink = back(l);
    let c = compare(ink, t.strokes, truth.penWidth);
    if (!good(c)) {
      // Paper that bends between two rows of printed dots moves a letter by a fraction of a millimetre. It is still whole.
      const [A, B] = [bounds(ink), bounds(t.strokes)], by = (v: number) => Math.max(-0.5, Math.min(0.5, v)), dx = by(B.x + B.w / 2 - A.x - A.w / 2), dy = by(B.y + B.h / 2 - A.y - A.h / 2);
      const moved = compare(ink.map((r) => r.map(([x, y]): Vec => [x + dx, y + dy])), t.strokes, truth.penWidth);
      if (good(moved)) all.moved++;
      if (good(moved) || moved.cover - moved.extra > c.cover - c.extra) c = moved;
    }
    const ok = good(c);
    if (ok) whole++;
    else {
      if (l.flags) warned++;
      bad.push(`${t.ch}:${(100 * c.cover).toFixed(0)}/${(100 * c.extra).toFixed(0)}(${[t.kind, ...(l.flags ?? [])].join()})`);
    }
    same.push(c.same);
    const b = bounds(l.ink), s = bounds(t.strokes);
    high.push((b.y + b.h / 2) / unit + s.y + s.h / 2);
    items.push({ label: `${l.ch} ${(100 * c.cover).toFixed(0)}/${(100 * c.extra).toFixed(0)}${l.flags ? ` ${l.flags.join()}` : ""}`, path: inkPath(l.ink), colour: ok ? "#123" : "#c22" });
  });
  if (!truth) read.letters.forEach((l) => items.push({ label: l.ch, path: inkPath(l.ink) }));
  // Baselines are 24 mm apart, the first at 40.8 mm: what is left is how far a letter moved against its line.
  const off = high.map((v) => v - 40.8 - 24 * Math.round((v - 40.8) / 24)), usual = median(off), drift = off.map((v) => Math.abs(v - usual));
  all.letters += wanted.length;
  all.whole += whole;
  all.warned += warned;
  all.ghosts += ghosts;
  all.same.push(...same);
  console.log(name.padEnd(14), about.padEnd(34), `${w}x${h}`, `${whole}/${wanted.length}`, `same ${(100 * median(same)).toFixed(0)}`, `pen ${(penWidth(read.letters.flatMap((l) => l.ink)) / unit).toFixed(2)}`, `off ${Math.max(0, ...drift).toFixed(2)}${Math.max(...drift) > 0.5 ? `(${high.map((_, i) => (drift[i] > 0.5 ? items[i].label.split(" ")[0] : "")).join("")})` : ""}`, looks ? "" : "NOT LOOKED LIKE", `${lookMs.toFixed(0)}+${ms.toFixed(0)} ms`, bad.join(" "));
  if (out) await contactSheet(join(out, `${name}.png`), items, 13, 110);
}
console.log(`\n${all.read}/${all.photos} sheets read, ${all.whole}/${all.letters} letters whole (${((100 * all.whole) / Math.max(1, all.letters)).toFixed(2)} %, ${all.moved} of them a little beside their place), ${all.warned} of the others came with a warning, ${all.ghosts} ghosts, overlap ${(100 * median(all.same)).toFixed(0)} %, CPU ms: look ${median(all.look).toFixed(0)}, read ${median(all.ms).toFixed(0)} (most ${Math.max(...all.ms).toFixed(0)})`);
