import { describe, expect, it } from "vitest";
import { designs, type Design, type Shape } from "@/lib/cards/options";
import { cardGeometry } from "@/lib/cards/fit";
import { drawSlot, photoLayout } from "@/lib/cards/layout";

describe("shared card composition geometry", () => {
  for (const design of Object.keys(designs) as Design[]) for (const shape of ["post", "story"] as Shape[]) for (const credit of [false, true]) {
    it(`${design} ${shape} ${credit} isolates photos from handwriting`, () => {
      const geo = cardGeometry(design, shape, credit), layout = photoLayout(design, geo.artHeight);
      expect(layout?.slots.length ?? 0).toBe(designs[design].photos);
      for (const slot of layout?.slots ?? []) {
        expect(slot.x).toBeGreaterThanOrEqual(0); expect(slot.y).toBeGreaterThanOrEqual(0);
        expect(slot.x + slot.w).toBeLessThanOrEqual(1080); expect(slot.y + slot.h).toBeLessThanOrEqual(geo.artHeight);
        const overlaps = slot.x < geo.box.x + geo.box.w && slot.x + slot.w > geo.box.x && slot.y < geo.box.y + geo.box.h && slot.y + slot.h > geo.box.y;
        expect(overlaps).toBe(false);
      }
    });
  }
});

it("draws only the visible source rectangle at the chosen focus", () => {
  let drawn: unknown[] = [];
  const ctx = { save() {}, restore() {}, beginPath() {}, rect() {}, clip() {}, drawImage(...args: unknown[]) { drawn = args; } } as unknown as CanvasRenderingContext2D;
  const canvas = { width: 1200, height: 300 } as HTMLCanvasElement;
  drawSlot(ctx, { x: 20, y: 30, w: 200, h: 300 }, { canvas, x: 1, y: .5 });
  expect(drawn).toEqual([canvas, 1000, 0, 200, 300, 20, 30, 200, 300]);
  drawSlot(ctx, { x: 20, y: 30, w: 200, h: 300 }, { canvas, x: Number.NaN, y: -8 });
  expect(drawn).toEqual([canvas, 500, 0, 200, 300, 20, 30, 200, 300]);
});
