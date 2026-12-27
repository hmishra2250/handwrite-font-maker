import { PDFDocument, rgb } from "pdf-lib";

export type LabelPaper = "a4" | "letter";
export const LABELS = { width: 90, height: 35, columns: 2, rows: 7, padding: 4, dpi: 300 } as const;
export const LABEL_CAPACITY = LABELS.columns * LABELS.rows;
const PT = 72 / 25.4;
const PX = LABELS.dpi / 25.4;
const sheets = { a4: [210, 297], letter: [215.9, 279.4] } as const;

/** All dimensions are millimetres, with positions measured from the sheet's top left. */
export function labelGeometry(paper: LabelPaper) {
  const [width, height] = sheets[paper];
  return { width, height, left: (width - LABELS.width * LABELS.columns) / 2, top: (height - LABELS.height * LABELS.rows) / 2 };
}

export function labelLines(text: string): string[] {
  return text.replace(/\r\n?|[\v\f\u2028\u2029]/g, "\n").replace(/\t/g, "    ").normalize("NFC").split("\n").map(line => line.trim()).filter(Boolean);
}
export const labelPages = (count: number) => Math.ceil(count / LABEL_CAPACITY);

type Metrics = { width: number; actualBoundingBoxLeft: number; actualBoundingBoxRight: number; actualBoundingBoxAscent: number; actualBoundingBoxDescent: number };
type Measure = (text: string, size: number) => Metrics;

/** A label is a single line. Refuse overflow at 10 pt instead of wrapping or clipping. */
export function fitLabel(text: string, measure: Measure) {
  const width = (LABELS.width - LABELS.padding * 2) * PX, height = (LABELS.height - LABELS.padding * 2) * PX;
  for (let pointSize = 22; pointSize >= 10; pointSize -= .5) {
    const size = pointSize * LABELS.dpi / 72, m = measure(text, size);
    if (![m.width, m.actualBoundingBoxLeft, m.actualBoundingBoxRight, m.actualBoundingBoxAscent, m.actualBoundingBoxDescent].every(Number.isFinite)) return null;
    const inkWidth = m.actualBoundingBoxLeft + m.actualBoundingBoxRight;
    const inkHeight = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent;
    if (Math.max(m.width, inkWidth) <= width && inkHeight <= height) return { size,
      x: LABELS.padding * PX + (width - inkWidth) / 2 + m.actualBoundingBoxLeft,
      baseline: LABELS.padding * PX + (height - inkHeight) / 2 + m.actualBoundingBoxAscent };
  }
  return null;
}

function measuring(family: string) {
  const canvas = document.createElement("canvas"), g = canvas.getContext("2d");
  if (!g) throw new Error("Couldn’t prepare labels. Try again.");
  const measure: Measure = (text, size) => { g.font = `${size}px ${JSON.stringify(family)}`; return g.measureText(text); };
  return { canvas, g, measure };
}

export function labelOverflow(lines: readonly string[], family: string): number {
  const { measure } = measuring(family);
  return lines.findIndex(line => !fitLabel(line, measure));
}

export async function labelsPdf(text: string, family: string, paper: LabelPaper): Promise<File> {
  const lines = labelLines(text);
  if (!lines.length) throw new Error("Type at least one label on the paper.");
  if (!family) throw new Error("Wait for your handwriting to finish loading.");
  const { canvas, g, measure } = measuring(family);
  const fitted = lines.map((line, index) => {
    const fit = fitLabel(line, measure);
    if (!fit) throw new Error(`Label ${index + 1} is too long. Shorten that line on the paper.`);
    return fit;
  });
  const pdf = await PDFDocument.create(), sheet = labelGeometry(paper);
  pdf.setTitle("Handwriting labels");
  try {
    for (let n = 0; n < labelPages(lines.length); n++) {
      const page = pdf.addPage([sheet.width * PT, sheet.height * PT]);
      for (let column = 0; column <= LABELS.columns; column++) {
        const x = (sheet.left + column * LABELS.width) * PT;
        page.drawLine({ start: { x, y: (sheet.height - sheet.top) * PT }, end: { x, y: (sheet.height - sheet.top - LABELS.rows * LABELS.height) * PT }, thickness: .35, color: rgb(.68, .68, .68) });
      }
      for (let row = 0; row <= LABELS.rows; row++) {
        const y = (sheet.height - sheet.top - row * LABELS.height) * PT;
        page.drawLine({ start: { x: sheet.left * PT, y }, end: { x: (sheet.left + LABELS.columns * LABELS.width) * PT, y }, thickness: .35, color: rgb(.68, .68, .68) });
      }
      for (let index = n * LABEL_CAPACITY; index < Math.min(lines.length, (n + 1) * LABEL_CAPACITY); index++) {
        canvas.width = Math.round(LABELS.width * PX); canvas.height = Math.round(LABELS.height * PX);
        const fit = fitted[index];
        g.font = `${fit.size}px ${JSON.stringify(family)}`;
        g.fillStyle = "#23222b"; g.textBaseline = "alphabetic"; g.textAlign = "left";
        g.fillText(lines[index], fit.x, fit.baseline);
        const bytes = await new Promise<ArrayBuffer>((resolve, reject) => canvas.toBlob(blob => blob ? blob.arrayBuffer().then(resolve, reject) : reject(new Error("Couldn’t prepare a label. Try again.")), "image/png"));
        const image = await pdf.embedPng(bytes), slot = index % LABEL_CAPACITY;
        page.drawImage(image, { x: (sheet.left + slot % LABELS.columns * LABELS.width) * PT,
          y: (sheet.height - sheet.top - (Math.floor(slot / LABELS.columns) + 1) * LABELS.height) * PT,
          width: LABELS.width * PT, height: LABELS.height * PT });
      }
    }
    const data = await pdf.save();
    return new File([new Uint8Array(data).buffer], `handwriting-labels-${paper}.pdf`, { type: "application/pdf" });
  } finally { canvas.width = 0; canvas.height = 0; }
}
