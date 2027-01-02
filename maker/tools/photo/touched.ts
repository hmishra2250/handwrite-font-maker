// A fingerprint of what the app takes for the sheet and of the first pieces on it, to see which photos a change touches. node tools/run.mjs tools/photo/touched.ts i/n PHOTO...
import { createHash } from "node:crypto";
import { firstLook } from "@/lib/photo/frame";
import { loadPhoto } from "@/tools/photo/load";
const [part, ...all] = process.argv.slice(2), [i, n] = part.split("/").map(Number);
for (const f of all.filter((_, k) => k % n === i - 1)) {
  const { data, w, h } = await loadPhoto(f), l = firstLook(data, w, h);
  console.log(f + "\t" + createHash("md5").update(l.paper.inside.d).update(JSON.stringify([l.paper.corners ?? 0, l.rough?.list.length ?? -1])).digest("hex"));
}
