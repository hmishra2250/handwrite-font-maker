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

export async function openPicture(file: Blob): Promise<Picture> {
  const start = new Uint8Array(await file.slice(0, 32).arrayBuffer()), text = String.fromCharCode(...start);
  const picture = text.startsWith("%PDF") ? await pictureInPdf(file) : file;
  // "ftypheic" and its relatives: the format iPhones save. Safari opens it, most other browsers do not.
  const heic = /^....ftyp(heic|heix|hevc|mif1|msf1|heim|heis)/s.test(text);
  const bitmap = await createImageBitmap(picture, { imageOrientation: "from-image" }).catch(() => {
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

/** Scanner apps make PDFs that hold one JPEG per page. This takes the largest one out, without a PDF library. */
async function pictureInPdf(file: Blob): Promise<Blob> {
  const b = new Uint8Array(await file.arrayBuffer());
  let best: [number, number] | null = null;
  for (let i = 0; i + 3 < b.length; i++) {
    if (b[i] !== 0xff || b[i + 1] !== 0xd8 || b[i + 2] !== 0xff) continue;
    // A JPEG ends at FF D9 followed by the end of its stream.
    let e = i + 3;
    while (e + 1 < b.length && !(b[e] === 0xff && b[e + 1] === 0xd9 && /^\s*endstream/.test(String.fromCharCode(...b.subarray(e + 2, e + 16))))) e++;
    if (e + 1 >= b.length) break;
    if (!best || e - i > best[1] - best[0]) best = [i, e + 2];
    i = e;
  }
  if (!best) throw new PictureProblem("pdf-without-picture");
  return new Blob([b.slice(...best)], { type: "image/jpeg" });
}
