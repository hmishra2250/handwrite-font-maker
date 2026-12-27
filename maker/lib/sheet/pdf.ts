import { NAME } from "../site";
import { marginOf, sheetShapes, TITLE, type Drawn, type Shape } from "./draw";
import { PAPER, type Paper, type SheetPage } from "./layout";

/** Characters 128 to 159 of the encoding PDF calls WinAnsi; the rest is the same as in Unicode. */
const UPPER = "€\0‚ƒ„…†‡ˆ‰Š‹Œ\0Ž\0\0‘’“”•–—˜™š›œ\0žŸ";
/** A string of text for a PDF, in the encoding of its built-in fonts. */
const winAnsi = (text: string) =>
  `<${[...text].map((c) => {
    const code = c.charCodeAt(0), known = code < 256 ? code : UPPER.indexOf(c) + 128;
    return (known > 127 || code < 128 ? known : 63).toString(16).padStart(2, "0");
  }).join("")}>`;

const colour = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => +(parseInt(hex.slice(i, i + 2), 16) / 255).toFixed(3));
  // Pure greys as grey, so that a colour printer uses black ink only.
  return r === g && g === b ? `${r} g` : `${r} ${g} ${b} rg`;
};
const STEP: Record<string, string> = { M: "m", L: "l", C: "c", Z: "h" };
const drawing = (s: Shape) =>
  "d" in s
    ? `${colour(s.fill)}\n${s.d.replace(/([MLCZ])([^MLCZ]*)/g, (_, step: string, numbers: string) => `${numbers} ${STEP[step]}\n`)}f\n`
    : `${colour(s.fill)} BT /${s.bold ? "B" : "R"} ${s.size} Tf 1 0 0 -1 ${+s.x.toFixed(3)} ${s.y} Tm ${winAnsi(s.text)} Tj ET\n`;

/**
 * The sheet as a PDF: vector shapes and the two Helvetica fonts that every PDF reader has built in. Characters those
 * fonts lack are drawn as shapes, see `Drawn`.
 */
export function sheetPdf(pages: SheetPage[], paper: Paper = "a4", drawn?: Drawn): Uint8Array {
  const { w, h } = PAPER[paper], mm = 72 / 25.4, at = marginOf({ w, h }), objects: string[] = [];
  const add = (body: string) => objects.push(body);
  const f = (v: number) => +v.toFixed(4), first = 6;
  add("<< /Type /Catalog /Pages 2 0 R /Lang (en) /ViewerPreferences << /DisplayDocTitle true >> >>");
  add(`<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${first + 2 * i} 0 R`).join(" ")}] >>`);
  add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");
  add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>");
  add(`<< /Title (${TITLE}) /Creator ${winAnsi(NAME)} >>`);
  pages.forEach((page, i) => {
    // From here on millimetres with y down, like everything else about the sheet.
    const body = `${f(mm)} 0 0 ${f(-mm)} ${f(at.x * mm)} ${f((h - at.y) * mm)} cm\n${sheetShapes(page, drawn).map(drawing).join("")}`;
    add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${f(w * mm)} ${f(h * mm)}] /Resources << /Font << /R 3 0 R /B 4 0 R >> >> /Contents ${first + 2 * i + 1} 0 R >>`);
    add(`<< /Length ${body.length} >>\nstream\n${body}endstream`);
  });
  let file = "%PDF-1.4\n%\xe2\xe3\xcf\xd3\n";
  const places = objects.map((body, i) => {
    const place = file.length;
    file += `${i + 1} 0 obj\n${body}\nendobj\n`;
    return place;
  });
  const table = file.length;
  file += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${places.map((p) => `${String(p).padStart(10, "0")} 00000 n \n`).join("")}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R /Info 5 0 R >>\nstartxref\n${table}\n%%EOF\n`;
  return Uint8Array.from(file, (c) => c.charCodeAt(0));
}
