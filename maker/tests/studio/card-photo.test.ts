import sharp from "sharp";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cardPhotoSize, readCardPhoto } from "@/lib/cards/photo";

const picture = () => sharp({ create: { width: 19, height: 37, channels: 4, background: "#6699aabb" } });
const asFile = (bytes: Uint8Array, type = "image/png") => new File([bytes.slice()], "private-photo", { type });
afterEach(() => vi.unstubAllGlobals());

describe("postcard photo headers", () => {
  it("reads PNG, baseline and progressive JPEG, lossy, lossless and extended WebP", async () => {
    const fixtures = [
      [await picture().png().toBuffer(), "image/png"],
      [await picture().jpeg().toBuffer(), "image/jpeg"],
      [await picture().jpeg({ progressive: true }).toBuffer(), "image/jpeg"],
      [await picture().removeAlpha().webp().toBuffer(), "image/webp"],
      [await picture().webp({ lossless: true }).toBuffer(), "image/webp"],
      [await picture().webp().toBuffer(), "image/webp"],
    ] as const;
    for (const [bytes, type] of fixtures) expect(cardPhotoSize(bytes)).toEqual({ width: 19, height: 37, type });
  });

  it("ignores JPEG metadata while finding image dimensions", async () => {
    expect(cardPhotoSize(await picture().jpeg().withMetadata({ orientation: 6 }).toBuffer())).toMatchObject({ width: 19, height: 37 });
  });

  it("rejects unsupported files and truncated or malformed image headers", async () => {
    const png = await picture().png().toBuffer(), jpg = await picture().jpeg().toBuffer(), webp = await picture().webp().toBuffer();
    const badLength = Buffer.from(png);
    badLength.writeUInt32BE(12, 8);
    const badRiff = Buffer.from(webp);
    badRiff.writeUInt32LE(0xffffffff, 4);
    const badSegment = Buffer.from(jpg);
    badSegment.writeUInt16BE(1, 4);
    for (const bytes of [new Uint8Array(), Buffer.from("%PDF-1.7"), Buffer.from("GIF89a"), png.subarray(0, 32), jpg.subarray(0, 9), webp.subarray(0, 22), badLength, badRiff, badSegment]) {
      expect(() => cardPhotoSize(bytes)).toThrow(/Choose|could not be opened/);
    }
  });

  it("rejects decompression-sized PNG, JPEG and WebP before decode", async () => {
    const png = await picture().png().toBuffer();
    png.writeUInt32BE(5000, 16);
    png.writeUInt32BE(5000, 20);
    const webp = await picture().webp().toBuffer();
    expect(webp.subarray(12, 16).toString()).toBe("VP8X");
    webp.writeUIntLE(4999, 24, 3);
    webp.writeUIntLE(4999, 27, 3);
    const jpg = await picture().jpeg().toBuffer();
    const frame = jpg.indexOf(Buffer.from([0xff, 0xc0]));
    jpg.writeUInt16BE(5000, frame + 5);
    jpg.writeUInt16BE(5000, frame + 7);
    const decoder = vi.fn();
    vi.stubGlobal("createImageBitmap", decoder);
    for (const bytes of [png, jpg, webp]) await expect(readCardPhoto(asFile(bytes))).rejects.toThrow(/16 megapixels/);
    expect(decoder).not.toHaveBeenCalled();
  });

  it("rejects empty and oversized files before reading or decoding", async () => {
    const read = vi.fn(), decode = vi.fn();
    vi.stubGlobal("createImageBitmap", decode);
    await expect(readCardPhoto({ size: 12 * 1024 * 1024 + 1, arrayBuffer: read } as unknown as File)).rejects.toThrow(/12 MB/);
    await expect(readCardPhoto(asFile(new Uint8Array()))).rejects.toThrow(/Choose/);
    expect(read).not.toHaveBeenCalled();
    expect(decode).not.toHaveBeenCalled();
  });
});

describe("postcard decode lifetime", () => {
  it("honours orientation, bounds the result and closes the decoded bitmap", async () => {
    const bytes = await sharp({ create: { width: 4000, height: 2000, channels: 3, background: "white" } }).jpeg().withMetadata({ orientation: 6 }).toBuffer();
    const close = vi.fn(), drawImage = vi.fn(), context = { drawImage, imageSmoothingQuality: "low" };
    const bitmap = { width: 2000, height: 4000, close }, canvas = { width: 0, height: 0, getContext: vi.fn(() => context) };
    const decoder = vi.fn<(blob: Blob, options: ImageBitmapOptions) => Promise<typeof bitmap>>(async () => bitmap);
    vi.stubGlobal("createImageBitmap", decoder);
    vi.stubGlobal("document", { createElement: () => canvas });
    expect(await readCardPhoto(asFile(bytes, ""))).toBe(canvas);
    expect(canvas).toMatchObject({ width: 1200, height: 2400 });
    expect(decoder.mock.calls[0]?.[1]).toEqual({ imageOrientation: "from-image" });
    expect(drawImage).toHaveBeenCalledWith(bitmap, 0, 0, 1200, 2400);
    expect(close).toHaveBeenCalledOnce();
  });

  it("closes the bitmap and releases a canvas after drawing fails", async () => {
    const close = vi.fn(), canvas = { width: 0, height: 0, getContext: () => ({ drawImage: () => { throw new Error("no memory"); } }) };
    vi.stubGlobal("createImageBitmap", async () => ({ width: 19, height: 37, close }));
    vi.stubGlobal("document", { createElement: () => canvas });
    await expect(readCardPhoto(asFile(await picture().png().toBuffer()))).rejects.toThrow(/another JPG/);
    expect(canvas).toMatchObject({ width: 1, height: 1 });
    expect(close).toHaveBeenCalledOnce();
  });

  it("rejects corrupt image data and decoded dimensions inconsistent with its header", async () => {
    vi.stubGlobal("createImageBitmap", vi.fn().mockRejectedValue(new Error("decode failed")));
    await expect(readCardPhoto(asFile(await picture().png().toBuffer()))).rejects.toThrow(/another JPG/);
    const close = vi.fn();
    vi.stubGlobal("createImageBitmap", async () => ({ width: 40, height: 50, close }));
    await expect(readCardPhoto(asFile(await picture().png().toBuffer()))).rejects.toThrow(/another JPG/);
    expect(close).toHaveBeenCalledOnce();
  });
});
