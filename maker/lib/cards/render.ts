import type { CardImage, Design, Shape } from "./options";
import { drawSlot, photoLayout } from "./layout";
import { backgroundOf, drawArt } from "./art";
import { cardGeometry, fitText, heightFor, normalMessage, WIDTH } from "./fit";

export type CardOptions = { design: Design; shape: Shape; message: string; family: string; photos?: readonly (CardImage | undefined)[]; credit?: string };

/** Cards that end in one plain colour below. The striped border of the air mail card does not. */
const runsOn = (design: Design) => design === "sunrise" || design === "fireworks" || (design !== "stamp" && !!photoLayout(design, heightFor("post")));

type Geometry = ReturnType<typeof cardGeometry>;
function paintInk(g: CanvasRenderingContext2D, { message, family, credit }: CardOptions, geo: Geometry): boolean {
  g.textAlign = "left"; g.textBaseline = "alphabetic"; g.textRendering = "optimizeLegibility";
  const normalized = normalMessage(message);
  if (normalized && (!family || [...normalized].length > 280)) return false;
  // Quote the loaded family literally so spaces and punctuation never select another font.
  const font = (size: number) => `${size}px ${JSON.stringify(family)}`;
  const fit = fitText(normalized, geo.box, geo.maxSize, geo.align, (text, size) => {
    g.font = font(size);
    const m = g.measureText(text);
    return { width: m.width, left: m.actualBoundingBoxLeft, right: m.actualBoundingBoxRight, ascent: m.actualBoundingBoxAscent, descent: m.actualBoundingBoxDescent };
  });
  if (!fit) return false;
  if (credit && geo.credit) {
    g.font = "500 34px sans-serif";
    const measured = g.measureText(credit), width = measured.width + 36;
    if (width > geo.credit.w) return false;
    const x = (WIDTH - width) / 2;
    g.fillStyle = "#fffdf6"; g.beginPath(); g.roundRect(x, geo.credit.y, width, geo.credit.h, 20); g.fill();
    g.fillStyle = "#293b35"; g.textAlign = "center"; g.fillText(credit, WIDTH / 2, geo.credit.y + 46);
  }
  g.font = font(fit.size); g.fillStyle = geo.ink; g.textAlign = "left";
  for (const line of fit.lines) g.fillText(line.text, line.x, line.baseline);
  return true;
}

/** Picker artwork stays small and contains no private words or full-size image buffers. */
export function drawThumbnail(canvas: HTMLCanvasElement, design: Design): void {
  canvas.width = 216; canvas.height = 270;
  const g = canvas.getContext("2d", { alpha: false });
  if (!g) return;
  g.scale(.2, .2); g.save(); drawArt(g, design, 1350); g.restore();
  for (const slot of photoLayout(design, 1350)?.slots ?? []) drawSlot(g, slot);
}

/** Each output uses the same coordinates and the same rasterized visible crops. */
export function renderCardLayer(canvas: HTMLCanvasElement, options: CardOptions, layer: "art" | "ink" | number): boolean {
  const geo = cardGeometry(options.design, options.shape, !!options.credit);
  canvas.width = WIDTH; canvas.height = geo.height;
  const g = canvas.getContext("2d");
  if (!g) return false;
  if (layer === "ink") return paintInk(g, { ...options, credit: undefined }, geo);
  if (layer === "art") {
    g.fillStyle = backgroundOf(options.design); g.fillRect(0, 0, WIDTH, geo.height);
    g.save(); g.beginPath(); g.rect(0, 0, WIDTH, geo.artHeight); g.clip(); drawArt(g, options.design, geo.artHeight); g.restore();
    // The strip for the credit goes on in the colour the art ends with. The four tiles of grid end in two colours.
    const rest = geo.height - geo.artHeight;
    if (rest && runsOn(options.design)) {
      g.save(); g.imageSmoothingEnabled = false;
      const strip = (from: number, x: number) => g.drawImage(canvas, from, geo.artHeight - 1, 1, 1, x, geo.artHeight, WIDTH - x, rest);
      strip(12, 0);
      if (options.design === "grid") strip(WIDTH - 12, WIDTH / 2);
      g.restore();
    }
    return true;
  }
  const slot = photoLayout(options.design, geo.artHeight)?.slots[layer];
  if (!Number.isInteger(layer) || layer < 0 || !slot || !options.photos?.[layer]) return false;
  drawSlot(g, slot, options.photos[layer], false);
  return true;
}

/** One full-resolution bitmap supplies the preview, download and share attachment. */
export function renderCard(canvas: HTMLCanvasElement, options: CardOptions): boolean {
  if (!renderCardLayer(canvas, options, "art")) return false;
  const geo = cardGeometry(options.design, options.shape, !!options.credit), g = canvas.getContext("2d")!;
  for (const [i, slot] of (photoLayout(options.design, geo.artHeight)?.slots ?? []).entries()) drawSlot(g, slot, options.photos?.[i]);
  return paintInk(g, options, geo);
}
