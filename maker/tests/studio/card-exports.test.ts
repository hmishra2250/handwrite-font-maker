import sharp from "sharp";
import { decodePDFRawStream, PDFDict, PDFDocument, PDFName, PDFRawStream } from "pdf-lib";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { exportCardLayers } from "@/lib/cards/exports";
import { renderCardLayer, type CardOptions } from "@/lib/cards/render";

vi.mock("@/lib/cards/render", () => ({ renderCardLayer: vi.fn() }));

const render = vi.mocked(renderCardLayer);
const photo = () => ({ canvas: { width: 90, height: 120 } as HTMLCanvasElement, x: .5, y: .25 });
const options = (): CardOptions => ({ design: "photo", shape: "post", family: "OwnHand", message: "Private words", photos: [photo(), photo()], credit: "Made with app" });
let canvas: HTMLCanvasElement;
let image: Buffer;
let images: Record<string, Buffer>;

beforeEach(async () => {
  render.mockReset();
  images = {};
  for (const [layer, background] of Object.entries({ art: "#abcdef", 0: "#12ab34", ink: "#17234a00" })) {
    images[layer] = await sharp({ create: { width: 3, height: 2, channels: 4, background } }).png().toBuffer();
  }
  canvas = { width: 0, height: 0, toBlob: vi.fn((done: BlobCallback) => done(new Blob([image.slice()], { type: "image/png" }))) } as unknown as HTMLCanvasElement;
  vi.stubGlobal("document", { createElement: vi.fn(() => canvas) });
  render.mockImplementation((target, _settings, layer) => {
    target.width = 3;
    target.height = 2;
    image = images[String(layer)];
    return true;
  });
});
afterEach(() => vi.unstubAllGlobals());

describe("portable card files", () => {
  it("exports only transparent handwriting and leaves the source photos untouched", async () => {
    const settings = options();
    const file = await exportCardLayers(settings, "ink");
    expect(file.name).toBe("handwriting-words.png");
    expect(file.type).toBe("image/png");
    const pixels = await sharp(Buffer.from(await file.arrayBuffer())).ensureAlpha().raw().toBuffer();
    expect([...pixels.filter((_, index) => index % 4 === 3)]).toEqual([0, 0, 0, 0, 0, 0]);
    expect(render).toHaveBeenCalledOnce();
    expect(render.mock.calls[0]?.[2]).toBe("ink");
    expect(settings.photos?.[0]?.canvas).toMatchObject({ width: 90, height: 120 });
    expect(canvas).toMatchObject({ width: 1, height: 1 });
  });

  it("embeds separate art, visible photo and ink images with clean metadata", async () => {
    const settings = options();
    const file = await exportCardLayers(settings, "pdf");
    expect(file.name).toBe("handwriting-card.pdf");
    expect(file.type).toBe("application/pdf");
    expect(render.mock.calls.map(call => call[2])).toEqual(["art", 0, "ink"]);
    for (const [, clean] of render.mock.calls) {
      expect(clean.credit).toBeUndefined();
      expect(clean.photos).toHaveLength(1);
      expect(clean.photos?.[0]).toEqual(settings.photos?.[0]);
      expect(clean.photos?.[0]).not.toBe(settings.photos?.[0]);
    }
    const pdf = await PDFDocument.load(await file.arrayBuffer());
    expect(pdf.getPageCount()).toBe(1);
    expect(pdf.getPages()[0].getSize()).toEqual({ width: 3, height: 2 });
    expect(pdf.getTitle()).toBeUndefined();
    expect(pdf.getSubject()).toBeUndefined();
    const resources = pdf.getPages()[0].node.Resources()!;
    const objects = resources.lookup(PDFName.of("XObject"), PDFDict);
    expect(objects.keys()).toHaveLength(3);
    const rgb = objects.values().map(ref => {
      const stream = pdf.context.lookup(ref);
      if (!(stream instanceof PDFRawStream)) throw new Error("Missing PDF image");
      return decodePDFRawStream(stream).decode();
    });
    expect([...rgb[1]]).toEqual(Array(6).fill([0x12, 0xab, 0x34]).flat());
    expect(settings.credit).toBe("Made with app");
    expect(canvas).toMatchObject({ width: 1, height: 1 });
  });

  it("rejects missing visible slots including sparse arrays before drawing", async () => {
    const settings = { ...options(), design: "duo" as const, photos: Array(2) };
    await expect(exportCardLayers(settings, "pdf")).rejects.toThrow(/choose every photo/);
    expect(render).not.toHaveBeenCalled();
  });

  it("never embeds a photo retained behind a no-photo design", async () => {
    await exportCardLayers({ ...options(), design: "garden" }, "pdf");
    expect(render.mock.calls.map(call => call[2])).toEqual(["art", "ink"]);
    expect(render.mock.calls.every(([, clean]) => clean.photos?.length === 0)).toBe(true);
  });

  it("rejects a failed layout and releases its temporary canvas", async () => {
    render.mockReturnValue(false);
    await expect(exportCardLayers(options(), "pdf")).rejects.toThrow(/could not be prepared/);
    expect(canvas).toMatchObject({ width: 1, height: 1 });
  });

  it("rejects failed PNG encoding and releases its temporary canvas", async () => {
    canvas.toBlob = done => done(null);
    await expect(exportCardLayers(options(), "ink")).rejects.toThrow(/Couldn’t prepare/);
    expect(canvas).toMatchObject({ width: 1, height: 1 });
  });
});
