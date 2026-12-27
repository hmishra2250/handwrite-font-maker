// Makes public/styles.bin, the usual letters that suggestions start from: node tools/run.mjs tools/suggest/build.ts
//
// Source: UJI Pen Characters (Version 2) by F. Prat, M. J. Castro, D. Llorens, A. Marzal and J. M. Vilar, 2008, UCI Machine
// Learning Repository, https://doi.org/10.24432/C5FG8S, licensed CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/).
// Changed: the letters of its 40 "trn" writers are averaged by way of writing, and sized for running text.
import { writeFileSync } from "node:fs";
import { loadAtlas, LOWER } from "./atlas";
import { EVERYTHING, likeOwn, measure, stylesFor } from "./measure";
import { pack } from "./pack";
import { readPeople } from "./people";

// How close each suggested letter comes is measured on the same writers, each of them left out in turn.
const styles = stylesFor("trn"), rowsOf = (scenario: string) => measure(readPeople("trn"), styles, scenario).rows, rows = [...rowsOf("line"), ...rowsOf("capitals").filter((r) => LOWER.includes(r.ch))];
const close = new Map(EVERYTHING.map((ch) => [ch, likeOwn(rows.filter((r) => r.ch === ch))])), bytes = pack(loadAtlas(), close);
writeFileSync("public/styles.bin", new Uint8Array(bytes));
console.log(`public/styles.bin: ${(bytes.byteLength / 1024).toFixed(0)} KB\nHow close (a stranger's letters ${likeOwn(rows, "other").toFixed(2)}): ${[...close].map(([ch, v]) => `${ch} ${v.toFixed(2)}`).join("  ")}`);
