import { PDFDocument } from "pdf-lib";
import { designs } from "./options";
import { renderCardLayer, type CardOptions } from "./render";

function png(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error("Couldn’t prepare this image. Try again.")), "image/png");
  });
}

/** Only the visible crops enter the PDF. Every image is freshly rasterized without source metadata. */
export async function exportCardLayers(options: CardOptions, kind: "pdf" | "ink"): Promise<File> {
  const count = designs[options.design].photos;
  const photos = Array.from({ length: count }, (_, index) => {
    const photo = options.photos?.[index];
    return photo && { ...photo };
  });
  if (!options.message.trim() || !options.family || photos.some(photo => !photo)) {
    throw new Error("Finish your message and choose every photo before exporting.");
  }
  const clean = { ...options, photos, credit: undefined };
  const canvas = document.createElement("canvas");
  try {
    async function layer(which: "art" | "ink" | number) {
      if (!renderCardLayer(canvas, clean, which)) throw new Error("This card could not be prepared. Check the message and photos.");
      return png(canvas);
    }
    if (kind === "ink") {
      return new File([await layer("ink")], "handwriting-words.png", { type: "image/png" });
    }
    const pdf = await PDFDocument.create();
    const art = await pdf.embedPng(await (await layer("art")).arrayBuffer());
    const page = pdf.addPage([canvas.width, canvas.height]);
    const bounds = { x: 0, y: 0, width: canvas.width, height: canvas.height };
    page.drawImage(art, bounds);
    for (let index = 0; index < count; index++) {
      const image = await pdf.embedPng(await (await layer(index)).arrayBuffer());
      page.drawImage(image, bounds);
    }
    const ink = await pdf.embedPng(await (await layer("ink")).arrayBuffer());
    page.drawImage(ink, bounds);
    return new File([(await pdf.save()).slice()], "handwriting-card.pdf", { type: "application/pdf" });
  } finally {
    canvas.width = canvas.height = 1;
  }
}
