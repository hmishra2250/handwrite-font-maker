import { expect, it } from "vitest";
import { lineOf } from "@/lib/studio/retrace";

it("a letter stands on the line most of its ink belongs to, not on that of a loop that hangs into it", () => {
  const list = [{ line: 0, box: [0, 0, 9, 9] }, { line: 1, box: [0, 10, 29, 49] }, { line: 1, box: [30, 10, 39, 19] }] as Parameters<typeof lineOf>[0]["list"];
  expect(lineOf({ list }, [1, 2, 3])).toBe(1);
  expect(lineOf({ list }, [1])).toBe(0);
});
