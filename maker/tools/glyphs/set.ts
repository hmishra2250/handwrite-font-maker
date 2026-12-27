import sharp from "sharp";
import type { FontSpec } from "@/lib/types";
import { outlinePath } from "../picture";

/** Sets text in a font design without making a font file: line breaks, turns between writings and kerning. Returns SVG and its height. */
export function setText(spec: FontSpec, text: string, size: number, width: number, leading = 1.25): { svg: string; height: number } {
  const k = size / 1000, byCode = new Map(spec.glyphs.flatMap((g) => g.codes.map((c) => [c, g] as const))), byName = new Map(spec.glyphs.map((g) => [g.name, g]));
  const kern = new Map(spec.kerning.map((p) => [`${p.left} ${p.right}`, p.by])), turn = new Map<string, number>();
  const out: string[] = [];
  let y = spec.ascender * k;
  for (const paragraph of text.split("\n")) {
    let x = 0, last = "";
    for (const word of paragraph.split(/(?<= )/)) {
      const run = [...word].map((c) => {
        const first = byCode.get(c.codePointAt(0)!) ?? spec.glyphs[0], all = [first.name, ...(spec.alternates[first.name] ?? [])], n = turn.get(first.name) ?? 0;
        turn.set(first.name, n + 1);
        return byName.get(all[n % all.length])!;
      });
      const at: number[] = [];
      let w = 0, prev = last;
      for (const g of run) {
        w += (kern.get(`${prev} ${g.name}`) ?? 0) * k;
        at.push(w);
        w += g.advance * k;
        prev = g.name;
      }
      if (x && x + w - (word.endsWith(" ") ? run.at(-1)!.advance * k : 0) > width) [x, y] = [0, y + size * leading];
      run.forEach((g, i) => g.outline.length && out.push(`<path transform="translate(${(x + at[i]).toFixed(2)} ${y.toFixed(2)}) scale(${k})" d="${outlinePath(g.outline)}"/>`));
      x += w;
      last = prev;
    }
    y += size * leading;
  }
  return { svg: out.join(""), height: y - size * leading - spec.descender * k };
}

/** Stacks blocks of set text, each with a small caption, and saves them as a PNG. */
export async function picture(file: string, blocks: { caption: string; svg: string; height: number }[], width: number, columns = 1): Promise<void> {
  const gap = 24, rows: string[] = [];
  let y = 8;
  for (let i = 0; i < blocks.length; i += columns) {
    const row = blocks.slice(i, i + columns);
    row.forEach((b, j) => rows.push(`<g transform="translate(${12 + j * (width + gap)} ${y})"><text y="10" font-size="10" font-family="Helvetica" fill="#999">${b.caption.replace(/[&<>]/g, (c) => `&#${c.charCodeAt(0)};`)}</text><g transform="translate(0 14)" fill="#123">${b.svg}</g></g>`));
    y += Math.max(...row.map((b) => b.height)) + 22;
  }
  const W = 24 + columns * width + (columns - 1) * gap;
  await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${Math.ceil(y)}"><rect width="100%" height="100%" fill="#fff"/>${rows.join("")}</svg>`), { unlimited: true }).png().toFile(file);
}
