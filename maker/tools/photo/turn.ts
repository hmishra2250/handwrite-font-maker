// Turns photos by 0 to 3 quarters: is the right way up found? "second try" is noticed only once the text makes no sense.
// node tools/run.mjs tools/photo/turn.ts READER.bin quick|full PHOTO...     quick asks only for the way up, full reads the whole page each time
import { COPY_LINES } from "@/lib/lines";
import { readPhoto } from "@/lib/photo";
import { fitOf } from "@/lib/photo/align";
import { firstLook } from "@/lib/photo/frame";
import { turned, whichWay } from "@/lib/photo/turn";
import { loadPhoto, openReader } from "./load";
const [file, full, ...photos] = process.argv.slice(2), reader = openReader(file);
for (const f of photos) {
  const photo = await loadPhoto(f), out: string[] = [];
  for (let t = 0; t < 4; t++) {
    const p = turned(photo.data, photo.w, photo.h, t), t0 = performance.now(), want = (4 - t) % 4;
    if (full === "full") {
      const r = readPhoto(p.data, p.w, p.h, COPY_LINES, reader);
      out.push(`${t}: ${r.turn === want ? "right" : "WRONG " + r.turn} ${r.ok ? `${r.letters.length} fit ${fitOf(r.pieces, r.alignment).toFixed(2)}` : r.why} ${Math.round(performance.now() - t0)} ms`);
    } else {
      const r = whichWay(firstLook(p.data, p.w, p.h), reader);
      out.push(r === want ? "ok" : (r + 2) % 4 === want ? "second try" : "WRONG");
    }
  }
  console.log(f.split("/").pop()!.padEnd(16), out.join(" | "));
}
