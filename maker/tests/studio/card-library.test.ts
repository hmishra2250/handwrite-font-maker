import { describe, expect, it } from "vitest";
import { availableDesign, catalog, choices, designs, featured } from "@/lib/cards/options";

describe("handwriting library", () => {
  it("has distinct, discoverable compositions and examples", () => {
    expect(featured).toHaveLength(12);
    expect(new Set(catalog.map(d => designs[d].title)).size).toBe(24);
    expect(new Set(catalog.map(d => designs[d].example)).size).toBe(24);
    const counts = [0, 0, 0];
    for (const id of catalog) {
      const { photos, occasions, example } = designs[id];
      expect(occasions.length).toBeGreaterThan(0);
      expect(photos).toBeGreaterThanOrEqual(0);
      expect(photos).toBeLessThanOrEqual(6);
      expect(example.trim()).toBeTruthy();
      counts[Math.min(2, photos)]++;
    }
    expect(counts).toEqual([10, 8, 6]);
  });
  it("accepts only an enabled design on entry", () => {
    for (const id of catalog) expect(availableDesign(id)).toBe(choices.includes(id) ? id : undefined);
    for (const id of [null, "constructor", "bad", " garden"]) expect(availableDesign(id)).toBeUndefined();
  });
});
