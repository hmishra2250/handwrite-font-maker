import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { bounds, clamp, median } from "@/lib/pen/geom";
import { SMALL, TALL, usualScale } from "@/lib/scale";
import type { Letter, Project, Vec } from "@/lib/types";

/** The test people written by tools/fixtures.ts: UJI writers as saved projects, both writings of every character. */
export const FIXTURES = process.env.FIXTURES ?? `${process.env.HOME}/Dev/2026/handwrite-font-maker-work/free-maker-lab/fixtures`;

/** One person's letters by character: [first writing, second writing]. */
export type Person = { id: string; letters: Map<string, Letter[]> };

/**
 * "trn" are the 40 people to learn from, "tst" the 20 kept apart for the final measurement. They come one at a time,
 * because everybody's ink together takes two gigabytes of memory: keep people with withoutInk().
 */
export function* readPeople(set: "trn" | "tst", folder = FIXTURES): Generator<Person> {
  if (!existsSync(folder)) throw new Error(`No test people in ${folder}. Make them with tools/fixtures.ts.`);
  for (const f of readdirSync(folder).filter((f) => f.startsWith(`${set}-`)).sort()) {
    const project: Project = JSON.parse(readFileSync(path.join(folder, f), "utf8")), letters = new Map<string, Letter[]>();
    for (const l of project.letters) letters.set(l.ch, [...(letters.get(l.ch) ?? []), l]);
    yield { id: project.id, letters };
  }
}

/** The person with only the paths of their pen, and ink for no more than the characters in `keep`. */
export const withoutInk = (p: Person, keep = ""): Person =>
  ({ id: p.id, letters: new Map([...p.letters].map(([ch, list]) => [ch, keep.includes(ch) ? list : list.map((l) => ({ ...l, ink: [] }))])) });

/**
 * The person as the app would meet them: size and baseline worked out from the letters they show and nothing else, the
 * same way lib/photo/trace.ts does it. `ruler` picks what is measured, the ink or only the path of the pen.
 */
export function asShown(p: Person, shown: string, ruler: (l: Letter) => Vec[][] = (l) => l.ink): Person {
  const box = [...shown].flatMap((ch) => p.letters.get(ch)!.map((l) => ({ ch, ...bounds(ruler(l)) }))), base = median(box.filter((b) => /[A-Z0-9]/.test(b.ch) || (SMALL + TALL).includes(b.ch)).map((b) => b.y));
  const reach = (which: RegExp) => median(box.filter((b) => which.test(b.ch)).map((b) => b.y + b.h - base)), tall = reach(new RegExp(`[${TALL}A-Z0-9]`)), x = reach(new RegExp(`[${SMALL}]`)) || tall / 1.5;
  const k = usualScale(x, clamp(tall || x * 1.55, 1.1 * x, 2.3 * x)), to = (points: Vec[]) => points.map(([a, b]): Vec => [a * k, (b - base) * k]);
  return { id: p.id, letters: new Map([...p.letters].map(([ch, list]) => [ch, list.map((l) => ({ ...l, ink: l.ink.map(to), strokes: l.strokes!.map(to), pen: l.pen! * k }))])) };
}
