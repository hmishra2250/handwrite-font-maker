import { readFileSync } from "node:fs";
import type { Vec } from "@/lib/types";

/**
 * UJI Pen Characters (Version 2): Prat, Castro, Llorens, Marzal and Vilar, 2008, UCI Machine Learning Repository,
 * https://doi.org/10.24432/C5FG8S, CC BY 4.0. Sixty people wrote 97 characters twice each on a tablet.
 */
export const UJI_FILE = process.env.UJI ?? `${process.env.HOME}/Dev/2026/handwrite-font-maker-work/launch-2026-12-23/research/uji/v2/ujipenchars2.txt`;
/** 40 people to learn from ("trn") and 20 others kept apart for testing ("tst"). `take` is 1 or 2. Strokes are in millimetres, y up, baseline at 0. */
export type Sample = { writer: string; set: "trn" | "tst"; ch: string; take: 1 | 2; strokes: Vec[][] };

/** The writing box had a line at 7.5 mm (small letters) and one at 12.7 mm (baseline). */
export const UJI_XHEIGHT = 5.2;
export function readUji(file = UJI_FILE): Sample[] {
  const out: Sample[] = [];
  let now: Sample | null = null, unit = 100;
  for (const line of readFileSync(file, "utf8").split("\n")) {
    if (line.startsWith("WORD ")) {
      const [, ch, id] = line.trim().split(/\s+/), m = /^(trn|tst)_(UJI|UPV)_(W\d+)-0([12])$/.exec(id)!;
      unit = m[2] === "UPV" ? 152 : 100;
      now = { writer: m[3], set: m[1] as "trn" | "tst", ch: ch.normalize("NFC"), take: Number(m[4]) as 1 | 2, strokes: [] };
      out.push(now);
    } else if (now && /^\s*POINTS/.test(line)) {
      const n = line.slice(line.indexOf("#") + 1).trim().split(/\s+/).map(Number), stroke: Vec[] = [];
      for (let i = 0; i + 1 < n.length; i += 2) {
        const p: Vec = [n[i] / unit, 12.7 - n[i + 1] / unit], last = stroke.at(-1);
        if (!last || last[0] !== p[0] || last[1] !== p[1]) stroke.push(p);
      }
      now.strokes.push(stroke);
    }
  }
  return out;
}
