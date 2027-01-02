import { familyName } from "@/lib/font/names";
import type { Bits, Page } from "@/lib/studio/ask";
import { ask, pack } from "@/lib/studio/client";
import { clearInstalls, fetchWork, INSTALLS } from "@/lib/studio/shelf";
import { newId, now, openWork, startWork, type Work } from "@/lib/studio/store";
import { DEFAULTS, RANGES, type FontFormat, type Letter, type Settings } from "@/lib/types";
import { wayHere, type Way } from "./install";

/** Hands a file to the visitor. */
export function saveFile(data: BlobPart, name: string, type = "application/octet-stream") {
  const url = URL.createObjectURL(new Blob([data], { type })), a = Object.assign(document.createElement("a"), { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  // Safari starts the download a little later.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
export const fileName = (name: string) => familyName(name).replace(/[\\/:*?"<>|]/g, "-");

export async function saveFont(format: FontFormat) {
  const { project } = now().work!, { file } = await ask("font", { project: pack(project), format, whole: true });
  saveFile(file, `${fileName(project.name)}.${format}`, { ttf: "font/ttf", otf: "font/otf", woff: "font/woff", woff2: "font/woff2" }[format]);
}
export async function saveFamily() {
  const { project } = now().work!, { file } = await ask("pack", { project: pack(project), kind: "family" });
  saveFile(file, `${fileName(project.name)}.zip`, "application/zip");
}
/**
 * iPhones and iPads install fonts from a profile, and Safari only takes one that comes from a real address with the right
 * type. The site's own service worker answers at such an address, so the font still never leaves the device. Where that does
 * not work, such as in other browsers and private windows, the profile is saved as a file. Gives back which way it went.
 */
export async function installOnIphone(): Promise<Way> {
  const { project } = now().work!, { file } = await ask("pack", { project: pack(project), kind: "iphone" }), name = `${fileName(project.name)}.mobileconfig`, path = `/your-font/${encodeURIComponent(name)}`, way = wayHere();
  if (way === "straight") try {
    await navigator.serviceWorker.register("/sw.js");
    await navigator.serviceWorker.ready;
    await clearInstalls();
    await (await caches.open(INSTALLS)).put(path, new Response(file, { headers: { "content-type": "application/x-apple-aspen-config" } }));
    if (!navigator.serviceWorker.controller) await new Promise<void>((done) => (navigator.serviceWorker.addEventListener("controllerchange", () => done(), { once: true }), setTimeout(done, 1500)));
    location.assign(path);
    return way;
  } catch (e) {
    console.warn(e);
  }
  saveFile(file, name);
  return way === "away" ? way : "file";
}

/** A page as it is in a file, with the pictures written out as text. */
type Packed = Omit<Page, "scan" | "bits"> & { scan: string; bits?: Omit<Bits, "map"> & { map: string } };
/** The whole work in one file, to go on with elsewhere or later. */
export async function saveWork() {
  const work = now().work!, pages = await Promise.all(work.pages.map(async (p): Promise<Packed> => ({ ...p, scan: await asText(p.scan), bits: p.bits && { ...p.bits, map: await asText(new Blob([p.bits.map])) } })));
  const packed = new Response(new Blob([JSON.stringify({ handwriting: 1, work: { ...work, pages } })]).stream().pipeThrough(new CompressionStream("gzip")));
  saveFile(await packed.blob(), `${fileName(work.project.name)}.handwriting`);
}
const asText = (b: Blob) => new Promise<string>((done, failed) => {
  const r = new FileReader();
  r.onload = () => done(r.result as string);
  r.onerror = () => failed(r.error);
  r.readAsDataURL(b);
});
/** The other way round. `fetch` could do it too, but not on a site that forbids its pages to connect anywhere. */
const asBlob = (url: string) => new Blob([Uint8Array.from(atob(url.split(",")[1]), (c) => c.charCodeAt(0))], { type: /^data:([^;,]*)/.exec(url)![1] });
/** Whether this is a font or an installation file instead of saved work. */
const isFinished = (file: File) => /\.(ttf|otf|woff2?|zip|mobileconfig)$/i.test(file.name);
/** Whether a file is meant to be opened as saved work and not read as a photo. */
export const isOurs = (file: File) => /\.handwriting$/i.test(file.name) || isFinished(file);
/** Opens saved work, and says what is wrong if that does not go. */
export const restore = async (file: File): Promise<string> => {
  const ok = await openFile(file);
  return ok === true ? "" : ok === "newer" ? "This backup comes from a newer version of this app. Reload the page and try again." : isFinished(file)
  ? "That font is for other apps. Choose your editable .handwriting backup instead."
  : "Couldn’t open this file. Choose a .handwriting backup saved from this app.";
};
/** Opens a file made by `saveWork`. Says whether it was one, or one that only a newer app can read. */
export async function openFile(file: Blob): Promise<boolean | "newer"> {
  try {
    // Some browsers unpack what they download.
    const GZIP = 0x1f, packed = new Uint8Array(await file.slice(0, 1).arrayBuffer())[0] === GZIP;
    const { handwriting, work } = await new Response(packed ? file.stream().pipeThrough(new DecompressionStream("gzip")) : file).json() as { handwriting: number; work: Omit<Work, "pages"> & { pages: Packed[] } };
    if (handwriting > 1) return "newer";
    if (handwriting !== 1) return false;
    const open = await sound(work), here = await fetchWork(open.project.id);
    if (here && here.changed === work.changed) openWork(here);
    // The font in this browser has moved on since, or was changed elsewhere: both stay.
    else void startWork(here ? { ...open, project: { ...open.project, id: newId() } } : open);
    return true;
  } catch {
    return false;
  }
}

const isText = (t: unknown): t is string => typeof t === "string", isPoint = (p: unknown) => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1]);
const isNumber = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v), texts = (v: unknown) => (Array.isArray(v) ? v.filter(isText) : []);
const isShape = (v: unknown) => Array.isArray(v) && v.every((ring) => Array.isArray(ring) && ring.every(isPoint));
const isLetter = (l: Letter) => isText(l?.id) && !!l.id && isText(l.ch) && [...l.ch].length === 1 && isNumber(l.sure) && isShape(l.ink);
const FLAGS = ["cut-off", "touching", "faint", "unsure"], SOURCES = ["photo", "sheet", "drawn", "suggested"], BOUNDS = { scale: [0.3, 3], dy: [-600, 600], before: [-400, 600], after: [-400, 600] } as const;
const within = (v: number, [low, high]: readonly [number, number]) => Math.min(high, Math.max(low, v));
/** A letter with only those extras that are what they should be. */
function clean({ id, ch, sure, ink, source, flags, tweak, pen, strokes, from }: Letter): Letter {
  const tuned = Object.entries(BOUNDS).flatMap(([k, room]) => { const v = tweak?.[k as keyof typeof BOUNDS]; return isNumber(v) ? [[k, within(v, room)]] : []; }), marks = texts(flags).filter((f) => FLAGS.includes(f)) as Letter["flags"];
  return {
    id, ch, ink, sure: within(sure, [0, 1]), source: SOURCES.includes(source) ? source : "photo",
    ...(marks?.length && { flags: marks }), ...(tuned.length && { tweak: Object.fromEntries(tuned) }), ...(isNumber(pen) && pen > 0 && { pen }), ...(isShape(strokes) && { strokes }),
    ...(isText(from?.page) && from.box && [from.box.x, from.box.y, from.box.w, from.box.h].every(isNumber) && { from }),
  };
}
const isBits = (b: Packed["bits"], lines: unknown) => !!b && Array.isArray(b.list) && b.list.every((p) => Array.isArray(p?.box) && p.box.every(isNumber)) && Array.isArray(lines) && !!b.of && Object.values(b.of).every((ids) => Array.isArray(ids) && ids.every(isNumber)) && isNumber(b.scale) && isNumber(b.pen);
const SLIDERS: Partial<Record<keyof Settings, readonly [number, number]>> = RANGES;
/** What was in a file, without anything that is damaged: once it is saved, the browser opens it at every visit. */
async function sound({ project: p, text, seen, pages, changed, example }: Omit<Work, "pages"> & { pages: Packed[] }): Promise<Work> {
  const letters = p.letters.filter(isLetter).map(clean), ids = new Set(letters.map((l) => l.id));
  if (!isText(p.id) || !letters.length) throw new Error("No letters in this file");
  const kept = await Promise.all((pages ?? []).map(async (q): Promise<Page[]> => {
    const scan = asBlob(q.scan), map = q.bits && new Int16Array(await asBlob(q.bits.map).arrayBuffer());
    if (!isText(q.id) || !isNumber(q.w) || !isNumber(q.h)) return [];
    return [{ ...q, scan, bits: q.bits && map?.length === q.w * q.h && isBits(q.bits, q.bits.lines) ? { ...q.bits, map } : undefined }];
  }).map((page) => page.catch(() => [])));
  return {
    project: {
      // The address of a font is its id, and "write" is the address of the pad.
      v: 1, id: !p.id || p.id === "write" || p.id.includes("/") ? newId() : p.id, letters, name: isText(p.name) ? p.name : "", author: isText(p.author) ? p.author : undefined, main: Object.fromEntries(Object.entries(p.main ?? {}).filter(([, id]) => ids.has(id))), off: texts(p.off),
      rhythm: Array.isArray(p.rhythm?.pairs) && p.rhythm.pairs.every((q) => isText(q?.[0]) && isText(q[1]) && isNumber(q[2])) && Number.isFinite(p.rhythm.word) ? p.rhythm : undefined,
      settings: Object.fromEntries(Object.entries(DEFAULTS).map(([key, usual]) => { const was = p.settings?.[key as keyof Settings], room = SLIDERS[key as keyof Settings]; return [key, typeof was !== typeof usual || (typeof was === "number" && !isNumber(was)) ? usual : typeof was === "number" && room ? within(was, room) : was]; })) as Settings,
    },
    pages: kept.flat(), text: isText(text) ? text : "", seen: texts(seen), changed: isNumber(changed) ? changed : 0, ...(example === true && { example }),
  };
}

/** What the words stand on. Without paper they can go onto a photo. */
export type On = "lined" | "plain" | "none";
/** How the text looks on the paper: colour, size and distance of the lines in pixels, and how wide a line may get. */
type Look = { fonts: string; ink: string; on: On; size: number; line: number; wide: number };
/** Saves the text as a picture, or hands it to another app: a card just large enough for the words, sharp enough to print. Without paper, only the words. */
export async function savePicture(text: string, { fonts, ink, on, size, line, wide }: Look, share: boolean) {
  const c = document.createElement("canvas"), g = c.getContext("2d")!, font = `${size}px ${fonts}`, STRONG = 32, FINE = 8, MARGIN = 64, EDGE = 16, bare = on === "none", right = 64, whole = (n: number) => Math.ceil(n / STRONG) * STRONG;
  // A canvas sets every word on its own, so a word would look the same each time. With this one, letters take turns along the whole line.
  const pen = () => ((g.font = font), (g.textRendering = "optimizeLegibility"));
  pen();
  const width = (t: string) => g.measureText(t.trimEnd()).width, rowsIn = (most: number) => text.trimEnd().split("\n").flatMap((p) => {
    const rows = [""];
    for (const word of p.match(/\S+\s*|\s+/g) ?? []) for (const part of width(word) > most ? word : [word]) if (width(rows[rows.length - 1] + part) > most) rows.push(part); else rows[rows.length - 1] += part;
    return rows;
  });
  let rows = rowsIn(wide);
  // A long text gets a wider sheet, so that it becomes a page and not a strip.
  while (rows.length * line > 1.3 * wide) rows = rowsIn((wide *= 1.2));
  // Letters lean out over the start and the end of a row, and the first and the last row may be empty.
  const inked = rows.map((r) => g.measureText(r.trimEnd())), most = (of: (m: TextMetrics, i: number) => number) => Math.ceil(Math.max(...inked.map((m, i) => (m.width ? of(m, i) : -Infinity)))) + EDGE;
  const left = bare ? most((m) => m.actualBoundingBoxLeft) : on === "lined" ? 96 : 64, w = bare ? left + most((m) => m.actualBoundingBoxRight) : whole(left + Math.max(size * 5, ...rows.map(width)) + right);
  const top = most((m, i) => m.actualBoundingBoxAscent - i * line), h = bare ? top + most((m, i) => m.actualBoundingBoxDescent + i * line) : Math.max((rows.length + 2) * line, whole(w * 0.6)), first = bare ? top + 2 : whole((h - rows.length * line) / 2) + line;
  // iPhones draw no more than 16 million points.
  const k = Math.min(1800 / w, Math.sqrt(16e6 / (w * h)), 16e3 / h), rule = (colour: string, ...at: [number, number, number, number]) => ((g.fillStyle = colour), g.fillRect(...at));
  c.width = Math.round(w * k);
  c.height = Math.round(h * k);
  g.scale(k, k);
  if (!bare) rule("#fcfcff", 0, 0, w, h);
  if (on === "lined") {
    for (let y = FINE; y < h; y += FINE) rule(y % STRONG ? "#e4e3f7" : "#c2c0ec", 0, y, w, 1);
    for (let x = STRONG; x < w; x += STRONG) rule("#c2c0ec", x, 0, 1, h);
    rule("#f29db1", MARGIN, 0, 1, h);
  }
  pen();
  g.fillStyle = ink;
  rows.forEach((r, i) => g.fillText(r, left, first + i * line - 2));
  // `toBlob` waits until the browser finds the time, which can take seconds.
  const picture = new File([asBlob(c.toDataURL())], `${fileName(now().work!.project.name)}.png`, { type: "image/png" }), save = () => saveFile(picture, picture.name, picture.type);
  if (!share) return save();
  await navigator.share({ files: [picture] }).catch((e) => e.name !== "AbortError" && save());
}
