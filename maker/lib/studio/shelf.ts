import type { Page } from "./ask";
import type { Work } from "./store";

/**
 * The visitor's fonts, kept in this browser only (IndexedDB). Every call copes with private windows that forbid storage.
 * The pages lie in a storage of their own, because they are large and hardly ever change: what someone types must not
 * write all their photos again.
 */
type Stored = Omit<Work, "pages"> & { pages: (Page | { id: string; apart: true })[] };
/** Pictures are kept as plain bytes: private windows of Safari refuse to keep files. */
type Sheet = { key: string; page: Omit<Page, "scan">; type: string; scan: ArrayBuffer };

function storage(name: string, store: string, keyPath: string) {
  let open: Promise<IDBDatabase> | null = null;
  const base = () => (open ??= new Promise<IDBDatabase>((done, failed) => {
    const r = indexedDB.open(name, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(store, { keyPath });
    r.onsuccess = () => {
      // Another tab with a newer version of the site must be able to upgrade.
      r.result.onversionchange = () => (r.result.close(), (open = null));
      done(r.result);
    };
    r.onerror = r.onblocked = () => ((open = null), failed(r.error ?? new Error("Storage is busy")));
  }));
  return async function run<T>(mode: IDBTransactionMode, go: (s: IDBObjectStore) => IDBRequest<T>, again = true): Promise<T> {
    let t: IDBTransaction;
    try {
      t = (await base()).transaction(store, mode);
    } catch (e) {
      // iPhones cut the line to the storage when a page was in the background for long. Opening it again helps.
      if (!again) throw e;
      open = null;
      return run(mode, go, false);
    }
    const r = go(t.objectStore(store));
    // Without waiting for an answer, so that it is saved even if the page is closed right now.
    if (mode === "readwrite") t.commit?.();
    return new Promise((done, failed) => {
      t.oncomplete = () => done(r.result);
      t.onerror = t.onabort = () => failed(t.error ?? new Error("Could not use storage"));
    });
  };
}
const works = storage("handwriting", "work", "project.id"), sheets = storage("handwriting-pages", "page", "key");
const keyOf = (work: string, page: string) => `${work}/${page}`, allOf = (work: string) => IDBKeyRange.bound(`${work}/`, `${work}/\uffff`);
/** The pages that are in the storage just as they are here, by key. */
const there = new Map<string, Page>();

/** Fonts that could not be saved, because storage is full or not allowed. They stay as long as the page is open. */
const loose = new Map<string, Work>();
export const isLoose = (id: string) => loose.has(id);
export const anyLoose = () => loose.size > 0;
const ask = (e: BeforeUnloadEvent) => e.preventDefault();
/** As long as there is one, the browser asks before the page is closed. */
function setLoose(id: string, w?: Work) {
  if (w) loose.set(id, w);
  else loose.delete(id);
  if (typeof window === "undefined") return;
  window.removeEventListener("beforeunload", ask);
  if (loose.size) window.addEventListener("beforeunload", ask);
}

/** What was typed or set last, for the case that the page is closed before the whole font is saved. */
type Note = Pick<Work, "text" | "changed"> & { id: string } & Pick<Work["project"], "name" | "author" | "settings">;
const NOTE = "handwriting-last";
/** Leaves such a note at once. Safari ends the saving of a font when its page is closed. */
export function jot({ project: { id, name, author, settings }, text, changed }: Work) {
  try { localStorage.setItem(NOTE, JSON.stringify({ id, text, changed, name, author, settings } satisfies Note)); } catch { /* Not allowed in some private windows. */ }
}
function noted(id: string): Note | null {
  try { const n = JSON.parse(localStorage.getItem(NOTE) ?? "null") as Note | null; return n?.id === id ? n : null; } catch { return null; }
}
const unjot = (id: string) => { if (noted(id)) localStorage.removeItem(NOTE); };
const withNote = (w: Work): Work => {
  const n = noted(w.project.id);
  return n && n.changed > w.changed ? { ...w, text: n.text, changed: n.changed, project: { ...w.project, name: n.name, author: n.author, settings: n.settings } } : w;
};

let busy: Promise<unknown> | null = null;
/** Saves and says whether it worked. */
export function keep(w: Work): Promise<boolean> {
  const { id } = w.project, job = busy ? busy.then(() => write(w)) : write(w), done = job.then(() => (setLoose(id), unjot(id), deleted.delete(id), true), () => (setLoose(id, w), false)), mine = done.then(() => { if (busy === mine) busy = null; });
  busy = mine;
  return done;
}
async function write(w: Work) {
  const { id } = w.project, fresh = w.pages.filter((p) => there.get(keyOf(id, p.id)) !== p), put = () => works("readwrite", (s) => s.put({ ...w, pages: w.pages.map(({ id }) => ({ id, apart: true })) } satisfies Stored));
  // Nothing may be waited for when the pages are there already: the browser may be closing this one right now.
  if (!fresh.length) await put();
  else {
    const ready = await Promise.all(fresh.map(async ({ scan, ...page }): Promise<Sheet> => ({ key: keyOf(id, page.id), page, type: scan.type, scan: await scan.arrayBuffer() })));
    for (const [i, sheet] of ready.entries()) (await sheets("readwrite", (s) => s.put(sheet)), there.set(sheet.key, fresh[i]));
    await put();
  }
  for (const key of [...there.keys()].filter((k) => k.startsWith(`${id}/`) && !w.pages.some((p) => keyOf(id, p.id) === k))) (there.delete(key), await sheets("readwrite", (s) => s.delete(key)).catch(() => {}));
}

/** One font with its pages. */
export async function fetchWork(id: string): Promise<Work | undefined> {
  const found = await works("readonly", (s) => s.get(id) as IDBRequest<Stored | undefined>).catch(() => undefined), here = loose.get(id);
  if (here || !found) return here;
  const apart = found.pages.some((p) => "apart" in p) ? await sheets("readonly", (s) => s.getAll(allOf(id)) as IDBRequest<Sheet[]>).catch(() => []) : [];
  const pages = found.pages.flatMap((p): Page[] => {
    // Fonts from before the pages had a place of their own still hold them.
    if (!("apart" in p)) return [p];
    const sheet = apart.find((q) => q.key === keyOf(id, p.id)), page = sheet && { ...sheet.page, scan: new Blob([sheet.scan], { type: sheet.type }) };
    if (page) there.set(sheet.key, page);
    return page ? [page] : [];
  });
  return withNote({ ...found, pages });
}
/** Where Safari on an iPhone fetches the file that installs a font. Only the last one is kept, and none after a font was deleted. */
export const INSTALLS = "your-font";
export const clearInstalls = () => globalThis.caches?.delete(INSTALLS).catch(() => false);
/** Deletes and says whether it is gone. One that was never saved is gone in any case. */
export async function forget(id: string): Promise<boolean> {
  const unsaved = loose.has(id);
  setLoose(id);
  unjot(id);
  void clearInstalls();
  await busy;
  const gone = await works("readwrite", (s) => s.delete(id)).then(() => true, () => unsaved);
  if (!gone) return false;
  for (const key of there.keys()) if (key.startsWith(`${id}/`)) there.delete(key);
  await sheets("readwrite", (s) => s.delete(allOf(id))).catch(() => {});
  tell(id, true);
  return true;
}
/** Fonts deleted since the page was opened. They are out of the storage, and only this tab still knows them. */
export const deleted = new Map<string, Work>();
/** Whether the storage could not be read, which looks like having no fonts and is not. */
export let unread = false;
/** All fonts, newest first. Without their pages: `fetchWork` gets one with everything. */
export const shelf = (): Promise<Work[]> => works("readonly", (s) => s.getAll() as IDBRequest<Stored[]>).then((all) => ((unread = false), all), () => ((unread = true), [])).then((all) => [...loose.values(), ...all.filter((w) => !loose.has(w.project.id)).map((w) => withNote({ ...w, pages: [] }))].sort((a, b) => b.changed - a.changed));
/** Asks the browser not to clear the fonts when space runs low. */
export const holdOn = () => void navigator.storage?.persist?.().catch(() => {});

/** The other tabs of this site. */
const tabs = typeof window === "undefined" || typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel("handwriting");
/** Tells them that a font was saved, or deleted. */
export const tell = (id: string, gone = false) => tabs?.postMessage(gone ? { gone: id } : id);
/** Listens to them. Gives back how to stop. */
export function hear(go: (id: string, gone: boolean) => void): () => void {
  const on = ({ data }: MessageEvent<string | { gone: string }>) => (typeof data === "string" ? go(data, false) : go(data.gone, true));
  tabs?.addEventListener("message", on);
  return () => tabs?.removeEventListener("message", on);
}
