import sharp from "sharp";
import type { Ink, Outline } from "@/lib/types";

/** SVG path data. Font units are y up, so the picture must flip y. */
export const inkPath = (ink: Ink) => ink.map((r) => `M${r.map(([x, y]) => `${x.toFixed(1)} ${(-y).toFixed(1)}`).join("L")}Z`).join("");
export const outlinePath = (o: Outline) => o.map((c) => (c.length ? `M${c[0][0][0]} ${-c[0][0][1]}${c.map(([, a, b, d]) => `C${a[0]} ${-a[1]} ${b[0]} ${-b[1]} ${d[0]} ${-d[1]}`).join("")}Z` : "")).join("");

/** A contact sheet as PNG: one cell per item, with baseline and x-height lines and a small label. For looking at results. */
export async function contactSheet(file: string, items: { label: string; path: string; advance?: number; colour?: string }[], columns = 16, cell = 96): Promise<void> {
  const rows = Math.ceil(items.length / columns), k = cell / 1500, W = columns * cell, H = rows * (cell + 12);
  const body = items.map(({ label, path, advance, colour }, i) => {
    const x = (i % columns) * cell, y = Math.floor(i / columns) * (cell + 12);
    return `<g transform="translate(${x} ${y})"><path d="M0 ${1000 * k}H${cell}" stroke="#9bd" stroke-width=".7"/><path d="M0 ${560 * k}H${cell}" stroke="#dde" stroke-width=".7"/><path d="M0 0V${cell + 12}M0 ${cell + 12}H${cell}" stroke="#eee"/><g transform="translate(${cell * 0.15} ${1000 * k}) scale(${k})"><path d="${path}" fill="${colour ?? "#123"}"/>${advance === undefined ? "" : `<path d="M${advance} 60V-760" stroke="#e88" stroke-width="8"/>`}</g><text x="3" y="${cell + 9}" font-size="9" font-family="Helvetica" fill="#888">${label.replace(/[&<>]/g, (c) => `&#${c.charCodeAt(0)};`)}</text></g>`;
  }).join("");
  await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><rect width="100%" height="100%" fill="#fff"/>${body}</svg>`)).png().toFile(file);
}
