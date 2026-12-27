import type { Box } from "./fit";
import type { CardImage, Design } from "./options";

export type PhotoSlot = Box & { mask?: "arch" | "oval" | "round"; rotation?: number };
/** Coordinates are shared by the preview and rasterized export layers. */
export function photoLayout(design: Design, H: number): { slots: PhotoSlot[]; box: Box; ink: string; maxSize: number } | undefined {
  const caption = { x: 110, y: H * .68, w: 860, h: H * .22 };
  const common = { box: caption, ink: "#29234b", maxSize: 108 };
  switch (design) {
    case "photo": return { ...common, slots: [{ x: 52, y: 52, w: 976, h: Math.round(H * .62) }], box: { x: 87, y: Math.round(H * .62) + 80, w: 906, h: H - Math.round(H * .62) - 175 }, ink: "#283238", maxSize: 100 };
    case "portrait": return { ...common, slots: [{ x: 240, y: H * .08, w: 600, h: H * .5, mask: "arch" }] };
    case "instant": return { ...common, slots: [{ x: 135, y: H * .12, w: 810, h: H * .43, rotation: -.035 }] };
    case "bloom": return { ...common, slots: [{ x: 235, y: H * .08, w: 610, h: H * .49, mask: "oval" }], ink: "#384c31" };
    case "stamp": return { ...common, slots: [{ x: 135, y: H * .12, w: 810, h: H * .45 }], ink: "#194861" };
    case "night": return { ...common, slots: [{ x: 250, y: H * .09, w: 580, h: Math.min(650, H * .45), mask: "oval" }], ink: "#fff0c6" };
    case "keepsake": return { ...common, slots: [{ x: 110, y: H * .11, w: 860, h: H * .47 }], ink: "#544434", maxSize: 100 };
    case "sunbeam": return { ...common, slots: [{ x: 220, y: H * .1, w: 640, h: H * .47, mask: "round" }], ink: "#74392d" };
    case "duo": return { ...common, slots: [{ x: 100, y: H * .13, w: 420, h: H * .42, mask: "arch" }, { x: 560, y: H * .13, w: 420, h: H * .42, mask: "arch" }] };
    case "booth": return { ...common, slots: Array.from({ length: 3 }, (_, i) => ({ x: 110, y: 130 + i * (H - 240) / 3, w: 340, h: (H - 240) / 3 - 24 })), box: { x: 520, y: H * .24, w: 440, h: H * .5 }, maxSize: 100 };
    case "grid": return { ...common, slots: [0, 1, 2, 3].map(i => ({ x: i % 2 ? 568 : 92, y: i < 2 ? H * .08 : H * .66, w: 420, h: H * .26, mask: "round" })), box: { x: 120, y: H * .39, w: 840, h: H * .22 }, maxSize: 100 };
    case "film": return { ...common, slots: [0, 1, 2].map(i => ({ x: 62 + i * 325, y: H * .2, w: 306, h: H * .32 })), box: { x: 115, y: H * .64, w: 850, h: H * .24 }, ink: "#243e39" };
    case "album": return { ...common, slots: [{ x: 125, y: H * .07, w: 830, h: H * .32 }, ...[0, 1, 2, 3].map(i => ({ x: 80 + i * 235, y: H * .69, w: 215, h: H * .22 }))], box: { x: 120, y: H * .445, w: 840, h: H * .18 }, maxSize: 96 };
    case "confetti": return { ...common, slots: Array.from({ length: 6 }, (_, i) => ({ x: 80 + i % 3 * 314, y: i < 3 ? H * .1 : H * .66, w: 292, h: H * .24 })), box: { x: 120, y: H * .39, w: 840, h: H * .22 }, maxSize: 100 };
  }
}

export function slotPath(g: CanvasRenderingContext2D, s: PhotoSlot) {
  g.beginPath();
  if (s.mask === "oval") g.ellipse(s.x + s.w / 2, s.y + s.h / 2, s.w / 2, s.h / 2, 0, 0, Math.PI * 2);
  else if (s.mask === "arch") {
    const r = Math.min(s.w / 2, s.h * .44);
    g.moveTo(s.x, s.y + s.h); g.lineTo(s.x, s.y + r);
    g.bezierCurveTo(s.x, s.y - r / 3, s.x + s.w, s.y - r / 3, s.x + s.w, s.y + r);
    g.lineTo(s.x + s.w, s.y + s.h); g.closePath();
  } else if (s.mask === "round") g.roundRect(s.x, s.y, s.w, s.h, 36);
  else g.rect(s.x, s.y, s.w, s.h);
}

export function inSlot(g: CanvasRenderingContext2D, slot: PhotoSlot, paint: () => void) {
  g.save();
  if (slot.rotation) {
    const x = slot.x + slot.w / 2, y = slot.y + slot.h / 2;
    g.translate(x, y); g.rotate(slot.rotation); g.translate(-x, -y);
  }
  paint(); g.restore();
}

/** The source rectangle is already the visible crop. Exported PNGs never contain the unshown source pixels. */
export function drawSlot(g: CanvasRenderingContext2D, slot: PhotoSlot, image?: CardImage, placeholder = true) {
  inSlot(g, slot, () => {
    slotPath(g, slot); g.clip();
    if (image?.canvas.width && image.canvas.height) {
      const { canvas } = image, k = Math.max(slot.w / canvas.width, slot.h / canvas.height);
      const sw = slot.w / k, sh = slot.h / k;
      const focus = (n: number) => Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : .5;
      g.drawImage(canvas, (canvas.width - sw) * focus(image.x), (canvas.height - sh) * focus(image.y), sw, sh, slot.x, slot.y, slot.w, slot.h);
    } else if (placeholder) {
      g.fillStyle = "#d9dfd8"; g.fillRect(slot.x, slot.y, slot.w, slot.h);
      g.fillStyle = "#bdcabc";
      g.beginPath(); g.moveTo(slot.x, slot.y + slot.h); g.lineTo(slot.x + slot.w * .38, slot.y + slot.h * .42);
      g.lineTo(slot.x + slot.w * .63, slot.y + slot.h * .72); g.lineTo(slot.x + slot.w * .82, slot.y + slot.h * .5);
      g.lineTo(slot.x + slot.w, slot.y + slot.h); g.fill();
      g.fillStyle = "#f9f2d7"; g.beginPath(); g.arc(slot.x + slot.w * .76, slot.y + slot.h * .23, Math.min(slot.w, slot.h) * .09, 0, Math.PI * 2); g.fill();
    }
  });
}
