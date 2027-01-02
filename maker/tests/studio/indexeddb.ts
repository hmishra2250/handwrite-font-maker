import { vi } from "vitest";

/** Just enough of the browser's storage for our use of it: one table a base, keys that are texts, and the answers a moment later. */
export function fakeStorage() {
  const bases = new Map<string, Map<string, unknown>>();
  let broken = false;
  const later = (go: () => void) => void queueMicrotask(go);
  const inside = (key: string, r: unknown) => (r instanceof Range ? key >= r.from && key <= r.to : key === r);
  class Range { constructor(readonly from: string, readonly to: string) {} static bound = (a: string, b: string) => new Range(a, b); }
  const open = (name: string) => {
    const r: Record<string, unknown> & { onupgradeneeded?: () => void; onsuccess?: () => void; onerror?: () => void } = {}, fresh = !bases.has(name);
    later(() => {
      if (broken) return r.onerror?.();
      if (fresh) bases.set(name, new Map());
      const rows = bases.get(name)!;
      let path: string[] = [];
      r.result = {
        createObjectStore: (_: string, o: { keyPath: string }) => { paths.set(name, o.keyPath.split(".")); }, close() {},
        transaction: () => {
          const t: { oncomplete?: () => void; onabort?: () => void; objectStore: () => unknown; commit: () => void } = { commit() {}, objectStore: () => ({
            put: (v: Record<string, unknown>) => done(() => void rows.set(String(path.reduce<unknown>((o, k) => (o as Record<string, unknown>)[k], v)), structuredClone(v))),
            get: (k: string) => done(() => structuredClone(rows.get(k))),
            getAll: (k?: unknown) => done(() => [...rows].filter(([key]) => k === undefined || inside(key, k)).map(([, v]) => structuredClone(v))),
            delete: (k: unknown) => done(() => [...rows.keys()].filter((key) => inside(key, k)).forEach((key) => rows.delete(key))),
          }) };
          const done = (go: () => unknown) => { const q: { result?: unknown } = {}; path = paths.get(name)!; later(() => { if (broken) return t.onabort?.(); q.result = go(); t.oncomplete?.(); }); return q; };
          return t;
        },
      };
      if (fresh) r.onupgradeneeded?.();
      r.onsuccess?.();
    });
    return r;
  };
  const paths = new Map<string, string[]>();
  vi.stubGlobal("indexedDB", { open });
  vi.stubGlobal("IDBKeyRange", Range);
  return { bases, fail: (v: boolean) => (broken = v) };
}
