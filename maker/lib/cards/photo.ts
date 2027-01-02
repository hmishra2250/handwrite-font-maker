import { decode } from "@/lib/studio/picture";

/** Photos for cards stay in memory and are never passed to handwriting recognition. */
const MAX_BYTES = 30 * 1024 * 1024, MAX_PIXELS = 50_000_000, LONGEST = 1440;
const CHOOSE = "Choose a JPG, PNG or WebP up to 30 MB and 50 MP.";
const BROKEN = "This photo could not be opened. Try another JPG, PNG or WebP.";
type Size = { width: number; height: number; type: "image/jpeg" | "image/png" | "image/webp" };

/** Read encoded dimensions before asking a browser to allocate a decoded picture. */
export function cardPhotoSize(bytes: Uint8Array): Size {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), has = (at: number, count: number) => at >= 0 && at + count <= bytes.length;
  const ascii = (at: number, text: string) => has(at, text.length) && [...text].every((c, i) => bytes[at + i] === c.charCodeAt(0));
  const invalid = (): never => { throw new Error(BROKEN); };
  const size = (width: number, height: number, type: Size["type"]): Size => {
    if (!width || !height) return invalid();
    if (width * height > MAX_PIXELS) throw new Error("This photo is over 50 megapixels. Choose a smaller JPG, PNG or WebP.");
    return { width, height, type };
  };
  if (has(0, 8) && [137, 80, 78, 71, 13, 10, 26, 10].every((n, i) => bytes[i] === n)) {
    if (!has(8, 25) || view.getUint32(8) !== 13 || !ascii(12, "IHDR")) return invalid();
    return size(view.getUint32(16), view.getUint32(20), "image/png");
  }
  if (has(0, 2) && bytes[0] === 0xff && bytes[1] === 0xd8) {
    let at = 2;
    while (has(at, 2)) {
      if (bytes[at++] !== 0xff) return invalid();
      while (has(at, 1) && bytes[at] === 0xff) at++;
      if (!has(at, 1)) return invalid();
      const marker = bytes[at++];
      if (marker === 0xda || marker === 0xd9 || marker === 0) return invalid();
      // Restart and TEM markers have no following segment length.
      if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue;
      if (!has(at, 2)) return invalid();
      const length = view.getUint16(at);
      if (length < 2 || !has(at, length)) return invalid();
      if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
        if (length < 8 || length !== 8 + 3 * bytes[at + 7]) return invalid();
        return size(view.getUint16(at + 5), view.getUint16(at + 3), "image/jpeg");
      }
      at += length;
    }
    return invalid();
  }
  if (ascii(0, "RIFF") && ascii(8, "WEBP")) {
    const end = view.getUint32(4, true) + 8;
    if (end !== bytes.length || end < 20) return invalid();
    const uint24 = (at: number) => bytes[at] + 256 * bytes[at + 1] + 65536 * bytes[at + 2];
    for (let at = 12; at + 8 <= end;) {
      const length = view.getUint32(at + 4, true), data = at + 8;
      if (length > end - data) return invalid();
      if (ascii(at, "VP8X")) {
        if (length !== 10) return invalid();
        return size(uint24(data + 4) + 1, uint24(data + 7) + 1, "image/webp");
      }
      if (ascii(at, "VP8 ")) {
        if (length < 10 || (bytes[data] & 1) || !has(data, 10) || ![0x9d, 0x01, 0x2a].every((n, i) => bytes[data + 3 + i] === n)) return invalid();
        return size(view.getUint16(data + 6, true) & 0x3fff, view.getUint16(data + 8, true) & 0x3fff, "image/webp");
      }
      if (ascii(at, "VP8L")) {
        if (length < 5 || bytes[data] !== 0x2f || (bytes[data + 4] & 0xe0)) return invalid();
        const bits = view.getUint32(data + 1, true);
        return size((bits & 0x3fff) + 1, ((bits >>> 14) & 0x3fff) + 1, "image/webp");
      }
      at = data + length + (length & 1);
    }
    return invalid();
  }
  throw new Error(CHOOSE);
}

/** Decode once, honour EXIF orientation, then discard the full-size bitmap after resizing. */
export async function readCardPhoto(file: File): Promise<HTMLCanvasElement> {
  if (!file.size || file.size > MAX_BYTES) throw new Error(CHOOSE);
  let bytes: Uint8Array;
  try { bytes = new Uint8Array(await file.arrayBuffer()); } catch { throw new Error(BROKEN); }
  const encoded = cardPhotoSize(bytes);
  let bitmap: ImageBitmap;
  try { bitmap = await decode(new Blob([bytes as BlobPart], { type: encoded.type })); }
  catch { throw new Error(BROKEN); }
  let canvas: HTMLCanvasElement | undefined;
  try {
    const { width, height } = bitmap;
    if (!width || !height || width * height > MAX_PIXELS || !((width === encoded.width && height === encoded.height) || (width === encoded.height && height === encoded.width))) throw new Error(BROKEN);
    const scale = Math.min(1, LONGEST / Math.max(width, height));
    canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error(BROKEN);
    context.imageSmoothingQuality = "high";
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return canvas;
  } catch {
    if (canvas) canvas.width = canvas.height = 1;
    throw new Error(BROKEN);
  } finally { bitmap.close(); }
}
