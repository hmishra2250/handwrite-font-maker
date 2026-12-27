// Pictures of people's letters with suggested ones among them, to judge by eye.
// node tools/run.mjs tools/suggest/sheet.ts <out.png> [tst|trn] [scenario] [person ...]
//
// Four rows per person: what they really wrote, the same with suggestions in blue, and two lines of text in one colour,
// where a suggestion should not stand out.
import sharp from "sharp";
import { bounds } from "@/lib/pen/geom";
import { suggestLetters } from "@/lib/suggest";
import type { Ink } from "@/lib/types";
import { inkPath } from "../picture";
import { EVERYTHING, meet, SCENARIOS, stylesFor } from "./measure";
import { readPeople } from "./people";

const [out, first = "trn", scenario = "line", ...who] = process.argv.slice(2), K = 0.07, WIDE = 2300;
const TEXT = ["The Quick Brown Fox Jumps over 1234567890 times, 58% of $49? Yes! (Zoe-Kim)", "Hello World; My Name is Anna: Gate 7, Lisbon 26-03. RSVP by June, 'Queue' Xavier"];
const set = first as "trn" | "tst", styles = stylesFor(set);
let body = "", y = 0, i = -1;
for (const p of readPeople(set)) {
  i++;
  if (who.length ? !who.includes(p.id) : i > 4) continue;
  const show = SCENARIOS[scenario](i), { real, letters, wanted } = meet(p, show), made = new Map(suggestLetters(letters, wanted, styles(i)).map((l) => [l.ch, l.ink]));
  const own = (ch: string) => real.letters.get(ch)![0].ink, best = (ch: string) => (show.shown.includes(ch) ? own(ch) : made.get(ch)), row = EVERYTHING.filter((ch) => show.shown !== EVERYTHING.slice(0, 26).join("") || !show.shown.includes(ch));
  const put = (ink: Ink | undefined, x: number, colour: string) => { if (ink) body += `<path transform="translate(${x.toFixed(1)} ${y}) scale(${K})" d="${inkPath(ink)}" fill="${colour}"/>`; };
  for (const mixed of [false, true]) {
    let x = 40;
    y += 68;
    body += `<text x="2" y="${y}" font-size="11" fill="#999">${p.id}</text>`;
    for (const ch of row) {
      put(mixed ? best(ch) : own(ch), x, mixed && made.has(ch) ? "#15c" : "#123");
      x += (Math.max(bounds(own(ch)).w, bounds(best(ch) ?? []).w) + 90) * K;
    }
  }
  for (const line of TEXT) {
    let x = 40;
    y += 70;
    for (const ch of line) {
      const ink = ch === " " ? undefined : best(ch);
      put(ink, x, "#123");
      x += (ink ? bounds(ink).w + 62 : 250) * K;
    }
  }
  y += 26;
  body += `<path d="M0 ${y}H${WIDE}" stroke="#ddd"/>`;
}
await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${WIDE}" height="${y + 6}"><rect width="100%" height="100%" fill="#fff"/>${body}</svg>`)).png().toFile(out);
