/** Opens a picture the visitor chose. Works in the page and in a web worker. */
export type Picture = { data: Uint8ClampedArray<ArrayBuffer>; w: number; h: number };
/** Why a file could not be used, for a message the visitor can act on. */
export class PictureProblem extends Error {
  constructor(readonly why: "not-a-picture" | "heic" | "pdf-without-picture" | "too-small") {
    super(why);
  }
}

/** More detail than this never makes a better font, and phones run out of memory. */
const LONGEST = 4096;

/** Opens a picture. Browsers from before 2023 do not know how to ask for it the right way up; then it comes as it is, and the reader finds out how it lies. */
export const decode = (file: Blob): Promise<ImageBitmap> => createImageBitmap(file, { imageOrientation: "from-image" }).catch(() => createImageBitmap(file));

const startOf = async (file: Blob) => String.fromCharCode(...new Uint8Array(await file.slice(0, 32).arrayBuffer()));
/** All pages of a file, and the one to read if only one can be. A picture is its own only page. */
export async function picturesIn(file: Blob): Promise<{ all: Blob[]; main: Blob }> {
  return (await startOf(file)).startsWith("%PDF") ? picturesInPdf(file) : { all: [file], main: file };
}

export async function openPicture(file: Blob): Promise<Picture> {
  const text = await startOf(file), picture = text.startsWith("%PDF") ? (await picturesInPdf(file)).main : file;
  // "ftypheic" and its relatives: the format iPhones save. Safari opens it, most other browsers do not.
  const heic = /^....ftyp(heic|heix|hevc|mif1|msf1|heim|heis)/s.test(text);
  const bitmap = await decode(picture).catch(() => {
    throw new PictureProblem(heic ? "heic" : "not-a-picture");
  });
  const k = Math.min(1, LONGEST / Math.max(bitmap.width, bitmap.height)), w = Math.round(bitmap.width * k), h = Math.round(bitmap.height * k);
  if (Math.min(w, h) < 60 || Math.max(w, h) < 300) throw new PictureProblem("too-small");
  const canvas = typeof OffscreenCanvas === "undefined" ? Object.assign(document.createElement("canvas"), { width: w, height: h }) : new OffscreenCanvas(w, h);
  const g = canvas.getContext("2d", { willReadFrequently: true }) as OffscreenCanvasRenderingContext2D;
  // Pictures with see-through parts, such as a page exported from a tablet, are ink on white.
  g.fillStyle = "#fff";
  g.fillRect(0, 0, w, h);
  g.imageSmoothingQuality = "high";
  g.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();
  const data = g.getImageData(0, 0, w, h).data as Uint8ClampedArray<ArrayBuffer>;
  // Frees the canvas at once; Safari on iPhone allows only a few large ones.
  canvas.width = canvas.height = 1;
  return { data, w, h };
}

/** Width times height of a JPEG that starts at `i`, from its header. */
function pixelsOf(b: Uint8Array, i: number, end: number): number {
  for (let at = i + 2; at + 9 < end && b[at] === 0xff; at += 2 + b[at + 2] * 256 + b[at + 3]) {
    const kind = b[at + 1];
    if (kind >= 0xc0 && kind <= 0xcf && kind !== 0xc4 && kind !== 0xc8 && kind !== 0xcc) return (b[at + 5] * 256 + b[at + 6]) * (b[at + 7] * 256 + b[at + 8]);
  }
  return 0;
}
/** More pages than this are never ours. */
const PAGES = 8;
/** Scanner apps make PDFs that hold one JPEG per page. This takes them out, without a PDF library. Logos and previews are far smaller than a page. */
async function picturesInPdf(file: Blob): Promise<{ all: Blob[]; main: Blob }> {
  const b = new Uint8Array(await file.arrayBuffer());
  const found: { from: number; to: number; size: number }[] = [];
  for (let i = 0; i + 3 < b.length; i++) {
    if (b[i] !== 0xff || b[i + 1] !== 0xd8 || b[i + 2] !== 0xff) continue;
    // A JPEG ends at FF D9 followed by the end of its stream.
    let e = i + 3;
    while (e + 1 < b.length && !(b[e] === 0xff && b[e + 1] === 0xd9 && /^\s*endstream/.test(String.fromCharCode(...b.subarray(e + 2, e + 16))))) e++;
    if (e + 1 >= b.length) break;
    found.push({ from: i, to: e + 2, size: pixelsOf(b, i, e) });
    i = e;
  }
  if (!found.length) throw new PictureProblem("pdf-without-picture");
  const main = found.reduce((a, c) => (c.to - c.from > a.to - a.from ? c : a)), pages = found.filter((f) => f === main || f.size > 0.5 * main.size), at = pages.indexOf(main), some = pages.slice(0, PAGES);
  if (at >= PAGES) some[PAGES - 1] = main;
  const all = some.map(({ from, to }) => new Blob([b.slice(from, to)], { type: "image/jpeg" }));
  return { all, main: all[Math.min(at, PAGES - 1)] };
}
