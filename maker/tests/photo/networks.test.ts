import { statSync } from "node:fs";
import path from "node:path";
import { expect, it } from "vitest";
import { READERS } from "@/lib/photo/reader";
import { KB } from "@/lib/results";

it("the website says how large the networks really are", () => {
  const size = [...READERS, "cutter.bin"].map((f) => statSync(path.resolve(__dirname, "../../public", f)).size / 1000);
  expect(size.map(Math.round)).toEqual([KB.reader, KB.reader2, KB.cutter]);
  expect(Math.round(size.reduce((a, b) => a + b))).toBe(KB.all);
});
