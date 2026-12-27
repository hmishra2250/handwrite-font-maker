import type { Work } from "./store";

/** The visitor's fonts, kept in this browser only (IndexedDB). Every call copes with private windows that forbid storage. */
const NAME = "handwriting", STORE = "work";
let open: Promise<IDBDatabase> | null = null;
const base = () => (open ??= new Promise<IDBDatabase>((done, failed) => {
  const r = indexedDB.open(NAME, 1);
  r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: "project.id" });
  r.onsuccess = () => {
    // Another tab with a newer version of the site must be able to upgrade.
    r.result.onversionchange = () => (r.result.close(), (open = null));
    done(r.result);
  };
  r.onerror = r.onblocked = () => ((open = null), failed(r.error ?? new Error("Storage is busy")));
}));
async function run<T>(mode: IDBTransactionMode, go: (s: IDBObjectStore) => IDBRequest<T>, again = true): Promise<T> {
  let t: IDBTransaction;
  try {
    t = (await base()).transaction(STORE, mode);
  } catch (e) {
    // iPhones cut the line to the storage when a page was in the background for long. Opening it again helps.
    if (!again) throw e;
    open = null;
    return run(mode, go, false);
  }
  const r = go(t.objectStore(STORE));
  // Without waiting for an answer, so that it is saved even if the page is closed right now.
  if (mode === "readwrite") t.commit?.();
  return new Promise((done, failed) => {
    t.oncomplete = () => done(r.result);
    t.onerror = t.onabort = () => failed(t.error ?? new Error("Could not use storage"));
  });
}

/** Fonts that could not be saved, because storage is full or not allowed. They stay as long as the page is open. */
const loose = new Map<string, Work>();
export const isLoose = (id: string) => loose.has(id);
/** Saves and says whether it worked. */
export const keep = (w: Work): Promise<boolean> => run("readwrite", (s) => s.put(w)).then(() => (loose.delete(w.project.id), true), () => (loose.set(w.project.id, w), false));
export const fetchWork = (id: string): Promise<Work | undefined> => run("readonly", (s) => s.get(id) as IDBRequest<Work | undefined>).catch(() => undefined).then((w) => loose.get(id) ?? w);
/** Where Safari on an iPhone fetches the file that installs a font. Only the last one is kept, and none after a font was deleted. */
export const INSTALLS = "your-font";
export const clearInstalls = () => globalThis.caches?.delete(INSTALLS).catch(() => false);
/** Deletes and says whether it is gone. One that was never saved is gone in any case. */
export function forget(id: string): Promise<boolean> {
  const unsaved = loose.delete(id);
  void clearInstalls();
  return run("readwrite", (s) => s.delete(id)).then(() => true, () => unsaved);
}
/** Fonts deleted since the page was opened. They are out of the storage, and only this tab still knows them. */
export const deleted = new Map<string, Work>();
/** All fonts, newest first. */
export const shelf = (): Promise<Work[]> => run("readonly", (s) => s.getAll() as IDBRequest<Work[]>).catch(() => []).then((all) => [...loose.values(), ...all.filter((w) => !loose.has(w.project.id))].sort((a, b) => b.changed - a.changed));
/** Asks the browser not to clear the fonts when space runs low. */
export const holdOn = () => void navigator.storage?.persist?.().catch(() => {});
