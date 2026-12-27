import type { Design, Shape } from "./options";
import { backgroundOf, drawArt } from "./art";
import { cardGeometry, fitText, normalMessage, WIDTH } from "./fit";

export type CardOptions = { design: Design; shape: Shape; message: string; family: string; photo?: HTMLCanvasElement; credit?: string };

/** One full-resolution bitmap supplies the preview, downloaded image and share attachment. */
export function renderCard(canvas: HTMLCanvasElement, { design, shape, message, family, photo, credit }: CardOptions): boolean {
  const geo = cardGeometry(design, shape, !!credit);
  canvas.width = WIDTH; canvas.height = geo.height;
  const g = canvas.getContext("2d", { alpha: false });
  if (!g) return false;
  g.fillStyle = backgroundOf(design); g.fillRect(0, 0, WIDTH, geo.height);
  g.save(); drawArt(g, design, geo.artHeight, photo); g.restore();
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
  g.scale(.2, .2); drawArt(g, design, 1350);
}
