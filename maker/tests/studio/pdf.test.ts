import sharp from "sharp";
import { expect, it } from "vitest";
import { picturesIn } from "@/lib/studio/picture";

const jpg = (w: number, h: number) => sharp({ create: { width: w, height: h, channels: 3, background: "#eee" } }).jpeg().toBuffer();
const pdf = (pictures: Buffer[]) => new Blob([new Uint8Array(Buffer.concat([Buffer.from("%PDF-1.4\n"), ...pictures.flatMap((p) => [Buffer.from("stream\n"), p, Buffer.from("\nendstream\n")])]))]);

it("a scan of several pages gives all of them in order, without logos, and the largest to read if only one can be", async () => {
  const pages = [await jpg(1100, 1600), await jpg(60, 40), await jpg(1400, 2000), await jpg(1100, 1600)], { all, main } = await picturesIn(pdf(pages));
  expect(all.map((b) => b.size)).toEqual([pages[0], pages[2], pages[3]].map((b) => b.length));
  expect(main).toBe(all[1]);
});
it("a photo is its own only page, and a PDF without a picture is refused", async () => {
  const photo = new Blob([new Uint8Array(await jpg(300, 300))]);
  expect(await picturesIn(photo)).toEqual({ all: [photo], main: photo });
  await expect(picturesIn(pdf([]))).rejects.toMatchObject({ why: "pdf-without-picture" });
});
