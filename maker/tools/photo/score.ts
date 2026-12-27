// How well a reader knows the examples of people it never saw, for each source on its own. Reads the files samples.ts wrote.
// node tools/run.mjs tools/photo/score.ts READER.bin[,OTHER.bin] TST.bin... [--every 3]
import { readFileSync } from "node:fs";
import { NOT_A_LETTER } from "@/lib/photo/classes";
import { CELLS, MEASURES } from "@/lib/photo/pieces";
import { openReader } from "./load";

const args = process.argv.slice(2), e = args.indexOf("--every"), every = e < 0 ? 1 : Number(args.splice(e, 2)[1]), [readers, ...files] = args, REC = CELLS / 2 + 6, STEP = 512;
for (const f of files) {
  const b = readFileSync(f), n = Math.floor(b.length / REC / every);
  for (const name of readers.split(",")) {
    const reader = openReader(name), x = new Float32Array(STEP * CELLS), m = new Float32Array(STEP * MEASURES);
    let letters = 0, right = 0, three = 0, kept = 0, scraps = 0, refused = 0;
    for (let s = 0; s < n; s += STEP) {
      const k = Math.min(STEP, n - s), at = (i: number) => (s + i) * every * REC;
      for (let i = 0; i < k; i++) {
        for (let j = 0; j < CELLS / 2; j++) (x[i * CELLS + 2 * j] = (b[at(i) + j] >> 4) / 15), (x[i * CELLS + 2 * j + 1] = (b[at(i) + j] & 15) / 15);
        for (let j = 0; j < MEASURES; j++) m[i * MEASURES + j] = b[at(i) + CELLS / 2 + 1 + j] / 64 - (j === 3 ? 2 : 0);
      }
      const y = reader.read(x, m, k);
      for (let i = 0; i < k; i++) {
        const row = y.subarray(i * reader.answers, (i + 1) * reader.answers), cls = b[at(i) + CELLS / 2], good = b[at(i) + CELLS / 2 + 5];
        if (cls === NOT_A_LETTER) scraps++, (refused += row[NOT_A_LETTER] > 0.5 ? 1 : 0);
        else if (good > 240) {
          let better = 0;
          for (let j = 0; j < NOT_A_LETTER; j++) if (row[j] > row[cls]) better++;
          letters++, (right += better === 0 ? 1 : 0), (three += better < 3 ? 1 : 0), (kept += row[NOT_A_LETTER] < 0.5 ? 1 : 0);
        }
      }
    }
    const pc = (a: number, all: number) => `${((100 * a) / Math.max(1, all)).toFixed(1)}%`;
    console.log(`${f.split("/").pop()!.padEnd(16)} ${name.split("/").pop()!.padEnd(12)} right ${pc(right, letters)}  in the best three ${pc(three, letters)}  whole letters kept ${pc(kept, letters)}  scraps refused ${pc(refused, scraps)}  (${letters} letters)`);
  }
}
