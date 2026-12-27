import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { PLAIN, SHEETS } from "@/lib/others";
import { FILES, share } from "@/lib/results";

/** One line of a CSV file, with quoted fields. */
const cells = (line: string) => [...line.matchAll(/("(?:[^"]|"")*"|[^,]*)(?:,|$)/g)].map((m) => m[1].replace(/^"|"$/g, "").replace(/""/g, '"'));

test("the tables about other tools say what the published file says", () => {
  const rows = readFileSync(`public${FILES.others}`, "utf8").trim().split("\n").slice(1).map(cells);
  for (const [tools, input, pictures] of [[PLAIN, "plain paper", ["clean scan", "photo cut to the writing", "whole phone photo"]], [SHEETS, "its own printed sheet", ["clean scan", "phone photo of the sheet"]]] as const)
    for (const [name, , counts] of tools)
      expect(pictures.map((kind) => {
        const l = rows.filter((r) => r[0] === name && r[1] === input && r[2] === kind), sum = (k: number) => l.reduce((n, r) => n + Number(r[k]), 0);
        return [sum(5), sum(4), l.filter((r) => r[4] === r[5]).length, l.length, l.filter((r) => r[8] === "no").length];
      }), `${name}, ${input}`).toEqual(counts);
});

test("right, wrong and missing characters add up in every font", () => {
  const rows = readFileSync(`public${FILES.others}`, "utf8").trim().split("\n").slice(1).map(cells);
  expect(rows).toHaveLength(270);
  for (const r of rows) if (r[8] === "yes") expect(Number(r[5]) + [...r[6]].length + [...r[7]].length, r.slice(0, 4).join(", ")).toBe(Number(r[4]));
});

test("100 % is only said when every character is right", () => {
  expect([share(912, 912), share(21919, 21920), share(910, 912), share(0, 912)]).toEqual(["100 %", "99.9 %", "99.8 %", "0.0 %"]);
});
