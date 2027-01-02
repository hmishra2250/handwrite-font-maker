import { expect, it } from "vitest";
import { inkOf } from "@/lib/photo/ink";
import { map8 } from "@/lib/photo/raster";

it("sees the strokes of a scan that is nothing but black and white", () => {
  const page = map8(400, 300);
  page.d.fill(255);
  for (let y = 40; y < 260; y += 30) for (let x = 40; x < 360; x++) for (let t = 0; t < 4; t++) page.d[(y + t) * page.w + x] = 0;
  const { ink } = inkOf(page, 8), at = (x: number, y: number) => ink.d[y * page.w + x];
  expect(at(200, 41)).toBeGreaterThan(0.8);
  expect(at(200, 55)).toBeLessThan(0.05);
  // Exactly 0 is kept for places outside the sheet.
  expect(at(200, 55)).toBeGreaterThan(0);
});
