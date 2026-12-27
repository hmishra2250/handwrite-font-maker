// Writes examples for the network that says which ink belongs to a letter (lib/photo/cut.ts, trained by cut.py).
// An example is the view that `viewOf` gives, 48 × 48 spots with two bytes each: ink the matching gave the letter (upper four bits) and other
// ink (lower four), then how much of the ink really is the letter's (0 to 15). After that come its class, the classes before and after it in the word (255 for none) and five measures.
import { closeSync, openSync, writeSync } from "node:fs";
import { SIDE, viewOf } from "@/lib/photo/cut";
import { HEIGHTS } from "@/lib/photo/heights";
import type { Pieces } from "@/lib/photo/pieces";

/** `owner` is the letter on top at each pixel, `under` all pixels of each letter, also where another one crosses it. `share` and `total` say how much of each piece and letter that is. */
type Page = { owner: Int16Array; under: Map<number, number>[]; share: Map<number, number>[]; total: Float64Array };
export const MASK = SIDE * SIDE * 2 + 8;
export function maskWriter(file: string, rnd: () => number) {
  const fd = openSync(file, "w"), out = new Uint8Array(MASK), ink = new Float32Array(SIDE * SIDE * 2), truth = new Float32Array(SIDE * SIDE);
  return {
    close: () => closeSync(fd),
    page(p: Pieces, { owner, under, share, total }: Page, text: { cls: number; before: number; after: number }[], pen: number, size: number, xh: number): number {
      let count = 0;
      const pieceOf = text.map((): number[] => []), n = p.list.length;
      share.forEach((m, i) => {
        // A piece goes to the letter that has most of it, as the matching would do.
        const [k] = [...m].sort((a, b) => b[1] - a[1])[0] ?? [-1];
        if (k >= 0) pieceOf[k].push(i + 1);
      });
      text.forEach((l, k) => {
        if (total[k] < 4 || l.cls < 0) return;
        const own = pieceOf[k], most = [...share.keys()].filter((i) => (share[i].get(k) ?? 0) > 0.25 * total[k]).map((i) => i + 1), alone = own.length > 0 && own.every((i) => share[i - 1].size === 1) && Math.abs(own.reduce((s, i) => s + (share[i - 1].get(k) ?? 0), 0) - total[k]) < 0.02 * total[k];
        // Letters that stand alone and were cut right teach little.
        if (alone && rnd() > 0.35) return;
        let ids = own.length ? own.slice() : most.slice();
        const luck = rnd(), kind = rnd(), spots = [...under[k].keys()];
        let x0 = Infinity, x1 = -1, y0 = Infinity, y1 = -1;
        for (const at of spots) x0 = Math.min(x0, at % p.w), x1 = Math.max(x1, at % p.w), y0 = Math.min(y0, Math.floor(at / p.w)), y1 = Math.max(y1, Math.floor(at / p.w));
        // What the matching gets wrong: a piece too few, one too many, or both.
        if (luck < 0.2 && ids.length > 1) ids.splice(Math.floor(rnd() * ids.length), 1);
        else if (luck < 0.42) {
          const to = rnd() < 0.5 ? ids[0] - 1 : ids[ids.length - 1] + 1;
          if (to >= 1 && to <= n && p.list[to - 1].line === p.list[ids[0] - 1]?.line) ids.push(to);
          if (rnd() < 0.3 && ids.length > 2) ids.splice(Math.floor(rnd() * (ids.length - 1)), 1);
        }
        ids = [...new Set(ids)].sort((a, b) => a - b);
        const line = p.list[(ids[0] ?? most[0] ?? own[0] ?? 1) - 1]?.line ?? 0;
        let box, hint: number[] | ((at: number) => boolean) = ids;
        if (!ids.length || kind < 0.22) {
          // Where a letter like this one would stand on its line, or its own place, both only roughly.
          const [top, bottom, wide] = HEIGHTS[l.cls], cx = (x0 + x1) / 2 + (rnd() - 0.5) * 0.6 * size, h = xh * (0.85 + 0.3 * rnd()), base = p.middles[line](cx) + xh / 2, dx = (rnd() - 0.5) * 0.5 * size, dy = (rnd() - 0.5) * 0.4 * size;
          box = rnd() < 0.5 ? { x0: cx - (wide * h) / 2, x1: cx + (wide * h) / 2, y0: base - top * h, y1: base - bottom * h } : { x0: x0 + dx, x1: x1 + dx, y0: y0 + dy, y1: y1 + dy };
          hint = [];
        } else if (kind < 0.5) {
          // A cut that is nearly right, as a first look by the network gives it: on either side something may be missing or too much.
          const side = () => (rnd() < 0.4 ? 0 : rnd() < 0.5 ? -rnd() * 0.35 * (x1 - x0) : rnd() * 0.4 * size), a = side(), b = side(), s = (rnd() - 0.5) * 0.6, t = (rnd() - 0.5) * 0.6, cy = (y0 + y1) / 2, m = 0.1 * size;
          const mine = (at: number) => {
            const x = at % p.w, y = Math.floor(at / p.w);
            if (x < x0 - a + s * (y - cy) * (a ? 1 : 0) || x > x1 + b + t * (y - cy) * (b ? 1 : 0)) return false;
            return (x >= x0 && x <= x1) || y < y0 - m || y > y1 + m ? owner[at] === k || under[k].has(at) : true;
          };
          const q = { x0: Infinity, x1: -1, y0: Infinity, y1: -1 }, X0 = Math.max(0, Math.floor(x0 - size)), X1 = Math.min(p.w - 1, Math.ceil(x1 + size));
          for (let y = Math.max(0, Math.floor(y0 - size)); y <= Math.min(p.h - 1, y1 + size); y++) for (let x = X0; x <= X1; x++) if (p.map[y * p.w + x] && mine(y * p.w + x)) q.x0 = Math.min(q.x0, x), q.x1 = Math.max(q.x1, x), q.y0 = Math.min(q.y0, y), q.y1 = Math.max(q.y1, y);
          if (q.x1 >= 0) (box = q), (hint = mine);
        }
        const view = viewOf(p, hint, pen, size, p.middles[line], ink, box);
        // The truth in the same view: ink of this letter, also under a crossing stroke, and ink nobody drew that touches it.
        truth.fill(0);
        for (let y = Math.max(0, Math.floor(view.y)); y < Math.min(p.h, view.y + SIDE / view.k); y++) for (let x = Math.max(0, Math.floor(view.x)); x < Math.min(p.w, view.x + SIDE / view.k); x++) {
          const at = y * p.w + x;
          if (!p.map[at]) continue;
          let o = owner[at];
          if (o < 0) for (const j of [at - 1, at + 1, at - p.w, at + p.w]) if (owner[j] >= 0) o = owner[j];
          if (o !== k && !under[k].has(at)) continue;
          view.add(truth, x, y);
        }
        for (let i = 0; i < SIDE * SIDE; i++) {
          const mine = Math.min(1, ink[2 * i]), other = Math.min(1, ink[2 * i + 1]), all = Math.min(1, mine + other);
          out[2 * i] = (Math.round(mine * 15) << 4) | Math.round(other * 15);
          out[2 * i + 1] = all > 0.03 ? Math.round(15 * Math.min(1, truth[i] / all)) : 0;
        }
        const end = SIDE * SIDE * 2;
        out[end] = l.cls, (out[end + 1] = l.before < 0 ? 255 : l.before), (out[end + 2] = l.after < 0 ? 255 : l.after);
        view.measures.forEach((v, i) => (out[end + 3 + i] = Math.max(0, Math.min(255, Math.round((v + 2) * 40)))));
        writeSync(fd, out);
        count++;
      });
      return count;
    },
  };
}
