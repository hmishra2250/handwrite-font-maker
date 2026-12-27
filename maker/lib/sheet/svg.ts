import { marginOf, sheetShapes, type Drawn } from "./draw";
import { PAPER, type Paper, type SheetPage } from "./layout";

const safe = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

/** One page as an SVG picture in its real size: for showing on the page and for writing on with a tablet. */
export function sheetSvg(page: SheetPage, paper: Paper = "a4", drawn?: Drawn): string {
  const { w, h } = PAPER[paper], at = marginOf({ w, h });
  const body = sheetShapes(page, drawn).map((s) => ("d" in s ? `<path fill="${s.fill}" d="${s.d}"/>` : `<text x="${+s.x.toFixed(3)}" y="${s.y}" font-size="${s.size}"${s.bold ? ' font-weight="700"' : ""} fill="${s.fill}">${safe(s.text)}</text>`));
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}mm" height="${h}mm" viewBox="0 0 ${w} ${h}"><path fill="#ffffff" d="M0 0H${w}V${h}H0Z"/><g transform="translate(${at.x} ${at.y})" font-family="Helvetica, Arial, sans-serif">${body.join("")}</g></svg>`;
}
