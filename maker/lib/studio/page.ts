import type { PhotoRead } from "../photo";
import { readText } from "../photo/align";
import { apply, percentile } from "../photo/raster";
import type { SheetRead } from "../sheet/read";
import { SMALL, TAILED, TALL } from "../scale";
import type { Advice, PageRead, ReadProblem } from "./ask";
import type { Picture } from "./picture";

type Read = Extract<PhotoRead, { ok: true }>;

/** What the app keeps of a photo that was read: the clean picture, the pieces, and what could be better next time. */
export async function pageOf(read: Read, photo: Picture, id: string, lines: readonly string[]): Promise<PageRead> {
  const { frame, pieces, alignment, letters, rhythm, scale } = read, { ink, edge } = frame, { w, h } = ink;
  const [r, g, b] = penColour(read, photo), data = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    // Dust and what is left of printed lines belong to no piece and are not shown.
    const near = pieces.map[i] || pieces.map[i - 1] || pieces.map[i + 1] || pieces.map[i - w] || pieces.map[i + w];
    if (!near) continue;
    // Half see-through exactly at the edge of the ink, so that letters can be traced again from this picture.
    data.set([r, g, b, Math.min(255, Math.round((ink.d[i] / edge.d[i]) * 127.5))], i * 4);
  }
  const canvas = new OffscreenCanvas(w, h);
  canvas.getContext("2d")!.putImageData(new ImageData(data, w, h), 0, 0);
  const found = new Set(letters.map((l) => l.ch)), text = readText(lines).chars, share = lines.map((_, k) => {
    const mine = text.flatMap((c, at) => (c.line === k ? [at] : []));
    return alignment.matches.filter((m) => mine.includes(m.at)).length / Math.max(1, mine.length);
  });
  // Someone may have written only some of the lines. What stands in the others was never there to be read.
  const missing = [...new Set(text.filter((c) => share[c.line] > 0.4).map((c) => c.ch))].filter((c) => !found.has(c));
  return {
    page: {
      id, kind: "photo", w, h, scan: await canvas.convertToBlob({ type: "image/png" }),
      bits: {
        map: Int16Array.from(pieces.map),
        list: pieces.list.map((p) => ({ line: p.line, box: [p.x0, p.y0, p.x1, p.y1] })),
        lines: alignment.lines.map((l) => (l.xHeight < Infinity ? [l.base(0), l.base(w)] : null)),
        of: Object.fromEntries(letters.map((l) => [l.id, alignment.matches[Number(l.id.slice(id.length + 1))].pieces])),
        scale, pen: frame.pen,
      },
    },
    letters, rhythm, missing, advice: adviceFor(read, photo),
  };
}

/** From this share of faint letters on a printed sheet on we say so, and from the second on it has to be taken again. Of fourteen dark photos, the good ones had at most 8 in 100 and the three bad ones 20, 78 and 90. */
const DARK = [0.15, 0.5];
/** What the app keeps of a printed sheet that was read: the page seen straight from above. */
export async function sheetPageOf({ letters, picture: { w, h, rgba } }: Extract<SheetRead, { ok: true }>, id: string): Promise<PageRead | { problem: ReadProblem }> {
  const faint = letters.filter((l) => l.flags?.includes("faint")).length / Math.max(8, letters.length);
  if (faint > DARK[1]) return { problem: "unclear-sheet" };
  const canvas = new OffscreenCanvas(w, h);
  canvas.getContext("2d")!.putImageData(new ImageData(new Uint8ClampedArray(rgba), w, h), 0, 0);
  return { page: { id, kind: "sheet", w, h, scan: await canvas.convertToBlob({ type: "image/jpeg", quality: 0.88 }) }, letters, missing: [], advice: faint > DARK[0] ? ["dark-sheet"] : [] };
}

/** The colour of the pen: the usual colour of the darkest part of the strokes. */
function penColour({ frame }: Read, photo: Picture): [number, number, number] {
  const { w, h, d } = frame.ink, rgb: number[][] = [[], [], []], dark = 0.9 * frame.full;
  for (let y = 0; y < h; y += 3) for (let x = 0; x < w; x += 3) {
    if (d[y * w + x] < dark) continue;
    const [u, v] = apply(frame.toPhoto, x, y), i = (Math.round(v) * photo.w + Math.round(u)) * 4;
    if (u >= 0 && v >= 0 && u < photo.w && v < photo.h) for (let c = 0; c < 3; c++) rgb[c].push(photo.data[i + c]);
  }
  if (rgb[0].length < 20) return [40, 40, 60];
  const mid = rgb.map((v) => percentile(v, 0.4)), most = Math.max(...mid);
  // Photos make black ink grey and blue ink dull; bring the darkest channel down so that it looks like ink again.
  const low = Math.min(...mid), k = most > low ? Math.min(1, 150 / most) : 1;
  return mid.map((v) => Math.round(Math.max(0, (v - low * 0.55) * k))) as [number, number, number];
}

function adviceFor({ frame, letters }: Read, photo: Picture): Advice[] {
  const out: Advice[] = [], [ax, ay] = apply(frame.toPhoto, frame.ink.w / 2, frame.ink.h / 2), [bx, by] = apply(frame.toPhoto, frame.ink.w / 2 + 1, frame.ink.h / 2), zoom = Math.hypot(bx - ax, by - ay);
  // How tall a usual letter was in the photo itself, before it was brought to a common size.
  if (frame.size * zoom < 24) out.push("small");
  if (frame.full < 0.3) out.push("faint");
  if (letters.some((l) => l.flags?.includes("cut-off"))) out.push("cut-off");
  // A soft photo that was read well needs no second one.
  const soft = softness(frame), doubts = letters.filter((l) => l.sure < 0.7).length;
  if ((soft > 0.7 || (soft > 0.5 && doubts > 0.08 * letters.length)) && frame.size * zoom >= 24) out.push("blurry");
  // Only small letters are ever joined. Capitals and digits stand alone in the lines to copy.
  const joins = letters.filter((l) => (SMALL + TALL + TAILED).includes(l.ch));
  if (joins.length > 9 && joins.filter((l) => l.flags?.includes("touching")).length > joins.length * 0.65) out.push("crowded");
  return photo.w ? out : [];
}

/** How wide the edge of a stroke is compared with the pen: near 0.2 in a sharp photo, above 0.5 when it is blurred. */
function softness({ ink, edge, pen }: Read["frame"]): number {
  const { w, h, d } = ink, widths: number[] = [];
  for (let y = 2; y < h - 2; y += 4) for (let x = 6; x < w - 6; x++) {
    const i = y * w + x;
    if (!(d[i] <= edge.d[i] && d[i + 1] > edge.d[i + 1])) continue;
    let top = 0;
    for (let k = 1; k <= 6; k++) top = Math.max(top, d[i + k]);
    const slope = (d[i + 1] - d[i - 1]) / 2;
    if (slope > 0.01 && top > 0.15) widths.push(top / slope);
  }
  return widths.length > 30 ? percentile(widths, 0.35) / Math.max(4, pen) / 1.6 : 0;
}
