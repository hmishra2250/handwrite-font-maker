import { expect, it } from "vitest";
import { CELLS, crop, CROP, type Piece, type Pieces } from "@/lib/photo/pieces";

/** A bar as long as `w` and `h` high, with the picture of it that the reader gets. */
function bar(w: number, h: number) {
  const W = w + 40, H = h + 40, map = new Int32Array(W * H), out = new Float32Array(CELLS);
  for (let y = 20; y < 20 + h; y++) map.fill(1, y * W + 20, y * W + 20 + w);
  const list = [{ id: 1, line: 0, x0: 20, y0: 20, x1: 19 + w, y1: 19 + h } as Piece];
  crop({ map, w: W, h: H, list, lines: 1, lean: 0, middles: [] } as unknown as Pieces, [1], 5, 46, undefined, out);
  return { ink: out.reduce((s, v, i) => s + (i % 2 ? 0 : v), 0), wide: new Set([...out].flatMap((v, i) => (v > 0.02 && i % 2 === 0 ? [(i / 2) % CROP] : []))).size };
}
it("a picture of something far too large for a letter is as good when only some of its pixels are counted", () => {
  // Scaled to 26 cells, a bar ten times as long as it is high covers 26 by 2.6 of them, whatever its size.
  for (const w of [200, 312, 400, 1500, 3000]) {
    const { ink, wide } = bar(w, w / 10);
    expect(Math.abs(ink / 67.6 - 1), `${w}`).toBeLessThan(0.08);
    expect(wide, `${w}`).toBeGreaterThanOrEqual(26);
    expect(wide, `${w}`).toBeLessThanOrEqual(28);
  }
});
