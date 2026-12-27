// Test people: turns each UJI writer into a saved project, as if they had written on screen.
// node tools/run.mjs tools/fixtures.ts <output folder>
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { strokesToInk } from "@/lib/pen";
import { median } from "@/lib/pen/geom";
import { SMALL, TALL, usualScale } from "@/lib/scale";
import { DEFAULTS, type Letter, type Project, type Vec } from "@/lib/types";
import { readUji } from "./uji";

const out = process.argv[2];
mkdirSync(out, { recursive: true });
const all = readUji();
for (const [i, writer] of [...new Set(all.map((s) => s.writer))].entries()) {
  const mine = all.filter((s) => s.writer === writer), ys = (s: (typeof mine)[0]) => s.strokes.flat().map((p) => p[1]);
  const small = mine.filter((s) => SMALL.includes(s.ch)), tall = mine.filter((s) => TALL.includes(s.ch) || /^[A-Z]$/.test(s.ch));
  const base = median([...small, ...tall].map((s) => Math.min(...ys(s))));
  const k = usualScale(median(small.map((s) => Math.max(...ys(s)))) - base, median(tall.map((s) => Math.max(...ys(s)))) - base);
  const pen = 42 + ((i * 17) % 40);
  const letters = mine.map((s): Letter => {
    const strokes = s.strokes.map((t) => t.map(([x, y]): Vec => [x * k, (y - base) * k])), { ink, dx } = strokesToInk(strokes, pen);
    return {
      id: `${writer}-${s.ch}-${s.take}`, ch: s.ch, source: "drawn", sure: 1, pen,
      ink: ink.map((r) => r.map(([x, y]): Vec => [+x.toFixed(1), +y.toFixed(1)])),
      strokes: strokes.map((t) => t.map(([x, y]): Vec => [+(x + dx).toFixed(1), +y.toFixed(1)])),
    };
  });
  const project: Project = { v: 1, id: writer, name: `${mine[0].set === "tst" ? "Test" : "Train"} ${writer}`, letters, settings: DEFAULTS };
  writeFileSync(path.join(out, `${mine[0].set}-${writer}.json`), JSON.stringify(project));
}
