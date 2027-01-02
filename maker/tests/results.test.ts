import { readFileSync } from "node:fs";
import path from "node:path";
import { expect, it } from "vitest";
import { FILES, HARD, PAPERS, PENS, SIX } from "@/lib/results";

type Row = Record<string, string>;
/** The published file as rows. Marks such as a comma stand in quotes in the last columns. */
function rows(file: string): Row[] {
  const [head, ...lines] = readFileSync(path.resolve(__dirname, "../public" + file), "utf8").trim().split("\n"), names = head.split(",");
  return lines.map((l) => Object.fromEntries([...l.matchAll(/(?:^|,)(?:"((?:[^"]|"")*)"|([^,]*))/g)].map((m, i) => [names[i], m[1] ?? m[2]])));
}
const sum = (v: Row[], k: string) => v.reduce((n, r) => n + +r[k], 0), perfect = (v: Row[]) => v.filter((r) => r.right === r.characters).length;
const count = (v: Row[], name: string) => [name, v.length, sum(v, "characters"), sum(v, "right"), perfect(v)];

it("the numbers of the six lines are the ones in the published file", () => {
  const all = rows(FILES.six), silent = all.filter((r) => +r.wrong_without_warning);
  expect({ photos: all.length, people: new Set(all.map((r) => r.person)).size, characters: sum(all, "characters"), right: sum(all, "right"), silent: sum(all, "wrong_without_warning"), silentFonts: silent.length, perfect: perfect(all), asks: Math.round(sum(all, "questions_asked") / all.length) }).toEqual(SIX);
  expect(all.every((r) => r.font_made === "yes")).toBe(true);
  const pen = { Ballpoint: "ball", "Felt pen": "felt", Pencil: "pencil", Marker: "marker" }, paper = { Plain: "plain", Dotted: "dots", Squared: "grid", Lined: "ruled" };
  expect(Object.entries(pen).map(([name, k]) => count(all.filter((r) => r.pen === k), name))).toEqual(PENS);
  expect(Object.entries(paper).map(([name, k]) => count(all.filter((r) => r.paper === k), name))).toEqual(PAPERS);
});

it("the numbers of the difficult photos are the ones in the published file", () => {
  const all = rows(FILES.hard);
  expect(HARD.map(([name]) => count(all.filter((r) => r.difficulty === name), name))).toEqual(HARD);
  expect(HARD.reduce((n, r) => n + r[1], 0)).toBe(all.length);
  // The page says so of the one photo that the app does not take for the six lines at first.
  expect(all.filter((r) => r.font_made !== "yes").map((r) => [r.difficulty, r.font_made, r.wrong, r.wrong_without_warning])).toEqual([["Flash on the paper", "after confirming the text", "56", "2"]]);
});

it("the numbers of the real pages are the ones in the published file, and on the pages that name them", () => {
  const all = rows(FILES.real), part = (test: (r: Row) => boolean) => { const v = all.filter(test); return [v.length, sum(v, "right"), sum(v, "characters"), sum(v, "wrong"), sum(v, "not_found")]; };
  expect(part(() => true)).toEqual([25, 1186, 1242, 47, 9]);
  expect(sum(all, "wrong") - sum(all, "wrong_without_warning")).toBe(33);
  const text = readFileSync(path.resolve(__dirname, "../app/accuracy/page.tsx"), "utf8");
  for (const kind of [(r: Row) => r.writing === "mostly separate", (r: Row) => r.writing === "joined up", (r: Row) => r.writing === "not sorted"]) {
    const [pages, right, of, wrong, none] = part(kind);
    expect(text).toContain(`${pages}, "${right} of ${of} (${((100 * right) / of).toFixed(1)} %)", ${wrong}, ${none}]`);
  }
});
