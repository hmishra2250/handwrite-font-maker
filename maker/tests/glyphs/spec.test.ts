import { describe, expect, it } from "vitest";
import { pointAt } from "@/lib/font/outline";
import { buildSpec } from "@/lib/glyphs";
import { choose } from "@/lib/glyphs/choose";
import { draw } from "@/lib/glyphs/draw";
import { glyphName } from "@/lib/glyphs/names";
import { bounds } from "@/lib/pen/geom";
import { DEFAULTS, type FontSpec, type GlyphSpec, type Letter, type Project, type Vec } from "@/lib/types";
import { change, letter, LETTERS, person, project } from "./person";

const glyphOf = (spec: FontSpec, ch: string): GlyphSpec | undefined => spec.glyphs.find((g) => g.codes.includes(ch.codePointAt(0)!));
const box = (g: GlyphSpec) => bounds(g.outline.map((c) => c.flat()));
const everyone = person();
/** Only the characters a test looks at, which is much quicker. */
const quick = (chars: string, p: Project, style?: FontSpec["style"]) => buildSpec(p, style, chars);
/** Whether any two edges of a glyph cross, within one ring or between two. */
function tangled(g: GlyphSpec): boolean {
  const edges = g.outline.flatMap((c) => c.flatMap((q) => [0, 1, 2, 3].map((i): [Vec, Vec] => [pointAt(q, i / 4), pointAt(q, (i + 1) / 4)])));
  const side = (a: Vec, b: Vec, c: Vec) => Math.sign((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));
  return edges.some(([a, b], i) => edges.slice(i + 1).some(([c, d]) => side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0));
}

describe("buildSpec", () => {
  it("gives every glyph its own name and every character one glyph", () => {
    const spec = buildSpec(project(everyone)), codes = spec.glyphs.flatMap((g) => g.codes);
    expect(spec.glyphs[0].name).toBe(".notdef");
    expect(new Set(spec.glyphs.map((g) => g.name)).size).toBe(spec.glyphs.length);
    expect(new Set(codes).size).toBe(codes.length);
    for (const ch of `${LETTERS.join("")} \u00a0éàüñçșğőťøæłđı“”‘’„–—…•¡¿«»€£₹½²©™[]{}@&#%*§≠±×`) expect(glyphOf(spec, ch), ch).toBeDefined();
    const names = new Set(spec.glyphs.map((g) => g.name));
    for (const k of spec.kerning) expect(names.has(k.left) && names.has(k.right), `${k.left} ${k.right}`).toBe(true);
    for (const [first, others] of Object.entries(spec.alternates)) for (const n of [first, ...others]) expect(names).toContain(n);
  });

  it("does not change its mind: the same project gives the same font, also after another one", () => {
    const one = JSON.stringify(buildSpec(project(everyone)));
    buildSpec(project(person(1)));
    expect(JSON.stringify(buildSpec(structuredClone(project(everyone))))).toBe(one);
  });

  it("makes the same glyphs, spacing and kerning when only some characters are asked for", () => {
    const full = buildSpec(project(everyone)), some = buildSpec(project(everyone), "Regular", "Tövé a.");
    expect(some.glyphs.length).toBeLessThan(30);
    for (const g of some.glyphs) expect(g).toEqual(full.glyphs.find((o) => o.name === g.name));
    // The full font may leave out a few of the least important pairs.
    const kern = new Map(some.kerning.map((k) => [`${k.left} ${k.right}`, k.by])), shown = new Set(some.glyphs.map((g) => g.name)), same = full.kerning.filter((k) => shown.has(k.left) && shown.has(k.right));
    expect(same.length).toBeGreaterThan(5);
    for (const k of same) expect(kern.get(`${k.left} ${k.right}`), `${k.left} ${k.right}`).toBe(k.by);
  });

  it("works for someone who wrote a single line, and leaves out what it cannot make", () => {
    const spec = buildSpec(project([..."hello"].map((ch, i) => letter(ch, i))));
    for (const ch of "helo éè, .-") expect(glyphOf(spec, ch), ch).toBeDefined();
    for (const ch of "axÁ½") expect(glyphOf(spec, ch), ch).toBeUndefined();
    expect(spec.glyphs.every((g) => g.advance >= 0 && g.outline.flat(3).every(Number.isFinite))).toBe(true);
    expect(buildSpec(project([])).glyphs[0].name).toBe(".notdef");
  });

  it("puts the person's own é before a built one, and builds the rest with their accent", () => {
    const acute = [[[60, 520], [100, 520], [190, 690], [150, 690]]] as [number, number][][], e = letter("e"), mine = { ...letter("e", 5), id: "é", ch: "é", ink: [...e.ink, ...acute] };
    const spec = quick("éá", project([...everyone, mine]));
    expect(box(glyphOf(spec, "é")!).h).toBeGreaterThan(650);
    expect(glyphOf(spec, "á")).toBeDefined();
  });

  it("keeps an accent near its letter and at its own size when the letter below it is made bigger", () => {
    const o = letter("O"), low = 420 / bounds(o.ink).h, small = change(o.ink, ([x, y]) => [x * low, y * low]), far = [[[150, 700], [190, 700], [300, 890], [260, 890]]] as [number, number][][];
    const mine = box(glyphOf(quick("Ó", project([...everyone, { ...o, id: "Ó", ch: "Ó", ink: [...small, ...far] }])), "Ó")!), plain = box(glyphOf(quick("O", project(everyone)), "O")!);
    expect(mine.h - plain.h).toBeGreaterThan(200);
    expect(mine.h - plain.h).toBeLessThan(320);
  });

  it("has accents to put on any letter, for text that stores them apart", () => {
    const spec = buildSpec(project(everyone)), acute = glyphOf(spec, "\u0301")!, below = glyphOf(spec, "\u0323")!, n = glyphOf(spec, "n")!, h = glyphOf(spec, "h")!;
    expect(acute.advance).toBe(0);
    expect(box(acute).x + box(acute).w).toBeLessThanOrEqual(0);
    expect(Object.keys(acute.anchor!)).toEqual(["top"]);
    expect(Object.keys(below.anchor!)).toEqual(["bottom"]);
    // Moved so that the two anchors meet, the accent stands just above the ink of the letter.
    for (const g of [n, h]) expect(box(acute).y + g.anchor!.top![1] - acute.anchor!.top![1] - box(g).y - box(g).h).toBeGreaterThan(15);
    expect(n.anchor!.top![0]).toBeGreaterThan(box(n).x);
    expect(n.anchor!.top![0]).toBeLessThan(box(n).x + box(n).w);
    for (const g of spec.glyphs.filter((g) => g.codes.length && /[\p{Ll}\p{Lu}]/u.test(String.fromCodePoint(g.codes[0])))) expect(Object.keys(g.anchor ?? {}), g.name).toEqual(["top", "bottom"]);
  });

  it("never lets edges cross, which cutting machines cannot take: with two accents, a dot by a loop, and whatever their hyphen is like", () => {
    const hyphens = { usual: letter("-"), hooked: { ...letter("-"), ink: draw("hook", [[[0, 60], [190, 0], [190, 0], [150, 130]]], 52).ink }, long: { ...letter("-"), ink: draw("long", [[[0, 0], [450, 80]]], 52).ink } };
    const loop = { ...letter("l"), ink: draw("loop", [[[0, 180], [180, 500], [150, 710], [70, 600], [60, 120], [130, 0], [230, 90]]], 52).ink }, rest = everyone.filter((l) => !"-l".includes(l.ch));
    for (const [name, hyphen] of Object.entries(hyphens)) for (const g of quick("ǖǘǚǜấầẩẫắằẳẵẾỐāēŪ=±–ŀ", project([...rest, hyphen, loop])).glyphs) expect(tangled(g), `${name} ${g.name}`).toBe(false);
  });

  it("hands curves on as smooth as they were drawn", () => {
    const bends = quick("o", project(everyone, { settings: { ...DEFAULTS, slant: 8 } })).glyphs.flatMap((g) => g.outline.flatMap((c) => c.map((q, i) => {
      const next = c[(i + 1) % c.length], way = ([a, b]: Vec, [x, y]: Vec) => Math.atan2(y - b, x - a), turn = Math.abs(way(q[2], q[3]) - way(next[0], next[1])) * (180 / Math.PI);
      return Math.min(turn, 360 - turn);
    })));
    // Anything over 25 degrees is a corner that belongs there.
    expect(Math.max(...bends.filter((b) => b < 25))).toBeLessThan(0.5);
  });

  it("names letters so that text copied out of a PDF comes back right", () => {
    for (const [ch, name] of Object.entries({ é: "eacute", ș: "scommaaccent", ț: "uni021B", ậ: "uni1EAD", ȷ: "uni0237", "—": "emdash", "\u2003": "uni2003" })) expect(glyphName(ch)).toBe(name);
  });

  it("gives lines of text room for accents and tails, the same in every style and in a quick look", () => {
    const heights = ({ ascender, descender, xHeight, capHeight }: FontSpec) => ({ ascender, descender, xHeight, capHeight }), spec = buildSpec(project(everyone));
    for (const other of [quick("a", project(everyone)), quick("a", project(everyone), "Bold"), quick("a", project(everyone), "Light")]) expect(heights(other)).toEqual(heights(spec));
    for (const ch of "lkhÁÉÖ") expect(box(glyphOf(spec, ch)!).y + box(glyphOf(spec, ch)!).h, ch).toBeLessThan(spec.ascender + 60);
    for (const ch of "gjpqyç") expect(box(glyphOf(spec, ch)!).y, ch).toBeGreaterThan(spec.descender);
    expect(spec.ascender - spec.descender).toBeLessThan(1520);
    expect(Math.abs(box(glyphOf(spec, "x")!).h - spec.xHeight)).toBeLessThan(35);
    expect(Math.abs(box(glyphOf(spec, "H")!).h - spec.capHeight)).toBeLessThan(35);
  });

  it("applies the person's fine tuning last", () => {
    const tuned = everyone.map((l) => (l.id === "o0" ? { ...l, tweak: { dy: 40, after: 30, scale: 1.1 } } : l)), main = { o: "o0" };
    const was = glyphOf(quick("o", project(everyone, { main })), "o")!, now = glyphOf(quick("o", project(tuned, { main })), "o")!;
    expect(box(now).h / box(was).h).toBeCloseTo(1.1, 1);
    expect(box(now).y - box(was).y).toBeGreaterThan(30);
  });

  it("does what the sliders for spacing, words and slant say", () => {
    const set = (settings: Partial<typeof DEFAULTS>) => quick("nl ", project(everyone, { settings: { ...DEFAULTS, ...settings } })), plain = set({});
    expect(glyphOf(set({ spacing: 60 }), "n")!.advance - glyphOf(plain, "n")!.advance).toBe(60);
    expect(glyphOf(set({ wordSpace: 2 }), " ")!.advance).toBeGreaterThan(1.5 * glyphOf(plain, " ")!.advance);
    // How far the top of an l lies to the right of its foot.
    const lean = (spec: FontSpec) => { const all = glyphOf(spec, "l")!.outline.flatMap((c) => c.flat()), { y, h } = box(glyphOf(spec, "l")!), mid = (v: Vec[]) => v.reduce((s, p) => s + p[0], 0) / v.length; return mid(all.filter((p) => p[1] > y + 0.9 * h)) - mid(all.filter((p) => p[1] < y + 0.5 * h && p[1] > y + 0.2 * h)); };
    expect(lean(set({ slant: 12 })) - lean(plain)).toBeGreaterThan(40);
    expect(lean(set({ slant: -12 })) - lean(plain)).toBeLessThan(-40);
  });
  it("leans letters without moving them off the line", () => {
    const lean = quick("l", project(everyone, { settings: { ...DEFAULTS, slant: 12 } })), was = quick("l", project(everyone));
    const l = box(glyphOf(lean, "l")!), o = box(glyphOf(was, "l")!);
    expect(Math.abs(l.y - o.y)).toBeLessThan(2);
    expect(l.w - o.w).toBeGreaterThan(40);
  });

  it("keeps the eye of an e open in Bold and thin strokes whole in Light", () => {
    const loops = (style: FontSpec["style"], ch: string) => glyphOf(quick(ch, project(everyone), style), ch)!.outline.length;
    for (const ch of "eoa") for (const style of ["Light", "Regular", "Bold"] as const) expect(loops(style, ch), `${style} ${ch}`).toBe(2);
    const thickest = quick("eoa=", project(everyone, { settings: { ...DEFAULTS, weight: 1 } }), "Bold");
    for (const ch of "eoa=") expect(glyphOf(thickest, ch)!.outline.length, `thickest ${ch}`).toBe(2);
    const wide = (style: FontSpec["style"]) => box(glyphOf(quick("l", project(everyone), style), "l")!).w;
    expect(wide("Light")).toBeLessThan(wide("Regular"));
    expect(wide("Bold")).toBeGreaterThan(wide("Regular"));
  });
});

describe("choosing between writings", () => {
  const ways = (spec: FontSpec, ch: string) => { const g = glyphOf(spec, ch)!; return [g, ...(spec.alternates[g.name] ?? []).map((n) => spec.glyphs.find((o) => o.name === n)!)]; };

  it("takes turns between good writings, or not, as the person likes", () => {
    expect(ways(quick("a", project(person(3))), "a")).toHaveLength(3);
    expect(ways(quick("a", project(person(3), { settings: { ...DEFAULTS, vary: false } })), "a")).toHaveLength(1);
    // Nobody asks about the second and third writing, so doubtful ones stay out until the person has said they are right.
    expect(ways(quick("a", project(person(3).map((l) => ({ ...l, sure: 0.9 })))), "a")).toHaveLength(1);
    expect(ways(quick("a", project(person(3).map((l) => ({ ...l, sure: 1 })))), "a")).toHaveLength(3);
  });

  it("never lets a spoiled writing take a turn", () => {
    const [first, second] = [letter("n", 0), letter("n", 1)], rest = everyone.filter((l) => l.ch !== "n");
    const spoiled = {
      "far too big": { ink: change(first.ink, ([x, y]) => [x * 1.9, y * 1.9]) },
      "a blob": { ink: [[[0, 0], [260, 0], [270, 430], [10, 440]]] as [number, number][][] },
      "another letter": { ink: letter("s").ink, sure: 0.5 },
      "cut off": { ink: change(first.ink, ([x, y]) => [Math.min(x, 90), y]), flags: ["cut-off" as const] },
    };
    for (const [what, how] of Object.entries(spoiled)) {
      const bad = { ...letter("n", 2), ...how, id: "bad" }, usual = ways(quick("n", project([...rest, first, second])), "n"), found = ways(quick("n", project([bad, ...rest, first, second])), "n");
      expect(found, what).toHaveLength(2);
      found.forEach((g, i) => expect(Math.abs(box(g).w - box(usual[i]).w), what).toBeLessThan(12));
    }
  });

  it("lets no i without its dot and no letter with a stray bit take a turn", () => {
    const top = (l: Letter) => l.ink.filter((r) => Math.max(...r.map((p) => p[1])) < 500), speck: Vec[] = [[300, 0], [330, 0], [330, 30], [300, 30]];
    for (const [ch, spoil] of [["i", top], ["n", (l: Letter) => [...l.ink, speck]]] as const) {
      const all = [letter(ch, 0), letter(ch, 1), letter(ch, 2)], rest = everyone.filter((l) => l.ch !== ch);
      const turns = (last: Letter) => choose(project([...rest, all[0], all[1], last])).writings.get(ch)!.map((w) => w.letter.id);
      expect(turns(all[2]), ch).toContain(all[2].id);
      expect(turns({ ...all[2], ink: spoil(all[2]) }), ch).not.toContain(all[2].id);
    }
  });

  it("uses the writing the person picked, and never one they took out", () => {
    const odd = { ...letter("n", 2), id: "odd", ink: letter("s").ink, sure: 0.2 }, all = [...everyone, odd];
    const wide = (p: Project) => box(ways(quick("n", p), "n")[0]).w, alone = wide(project([...everyone.filter((l) => l.ch !== "n"), odd]));
    expect(Math.abs(wide(project(all, { main: { n: "odd" } })) - alone)).toBeLessThan(12);
    expect(Math.abs(wide(project(all)) - alone)).toBeGreaterThan(12);
    expect(glyphOf(quick("n", project(all, { off: ["n0", "n1", "odd"] })), "n")).toBeUndefined();
  });

  it("uses suggested letters only where the person wrote nothing, and only if they want that", () => {
    const wrote = everyone.filter((l) => l.ch !== "k"), offer = [{ ...letter("k"), source: "suggested" as const }, { ...letter("a", 9), source: "suggested" as const }];
    const spec = quick("ka", project([...wrote, ...offer]));
    expect(glyphOf(spec, "k")).toBeDefined();
    expect(ways(spec, "a")).toHaveLength(2);
    expect(glyphOf(quick("k", project([...wrote, ...offer], { settings: { ...DEFAULTS, fill: false } })), "k")).toBeUndefined();
  });
});

describe("neatness", () => {
  it("leaves suggested capitals and digits as high as they were made when the person wrote only small letters", () => {
    const low = (ch: string) => ({ ...letter(ch), source: "suggested" as const, ink: change(letter(ch).ink, ([x, y]) => [x * 0.75, y * 0.75]) });
    const spec = quick("H0", project([...everyone.filter((l) => /[a-z]/.test(l.ch)), ...[..."HEN012"].map(low)]));
    for (const ch of "H0") expect(Math.abs(box(glyphOf(spec, ch)!).h - bounds(low(ch).ink).h), ch).toBeLessThan(20);
  });

  it("brings back a letter that is far too big or floats above the line, and leaves ordinary ones nearly alone", () => {
    const rest = everyone.filter((l) => l.ch !== "u"), u = letter("u"), usual = box(glyphOf(quick("u", project([...rest, u])), "u")!);
    for (const [what, rule] of [["too big", ([x, y]) => [x * 1.7, y * 1.7]], ["floating", ([x, y]) => [x, y + 180]]] as [string, (p: [number, number]) => [number, number]][]) {
      const now = box(glyphOf(quick("u", project([...rest, { ...u, ink: change(u.ink, rule) }])), "u")!);
      expect(Math.abs(now.h - usual.h), what).toBeLessThan(45);
      expect(Math.abs(now.y - usual.y), what).toBeLessThan(35);
    }
    expect(Math.abs(usual.h - bounds(u.ink).h)).toBeLessThan(12);
  });

  it("changes nothing at 0 and puts every letter on the line at 1", () => {
    const at = (neat: number) => quick("nmxhkrz", project(everyone, { settings: { ...DEFAULTS, neat } })), raw = at(0), tidy = at(1), main = (ch: string) => everyone.filter((l) => l.ch === ch).map((l) => bounds(l.ink));
    for (const ch of "nhx") expect(main(ch).some((b) => Math.abs(b.h - box(glyphOf(raw, ch)!).h) < 3 && Math.abs(b.y - box(glyphOf(raw, ch)!).y) < 3), ch).toBe(true);
    const feet = [..."nmxhkrz"].map((ch) => box(glyphOf(tidy, ch)!).y);
    expect(Math.max(...feet) - Math.min(...feet)).toBeLessThanOrEqual(3);
  });
});
