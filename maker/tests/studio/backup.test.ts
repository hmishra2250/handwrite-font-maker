import { gunzipSync, gzipSync } from "node:zlib";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULTS } from "@/lib/types";
import { fakeStorage } from "./indexeddb";

vi.mock("@/lib/studio/client", () => ({ ask: vi.fn(), pack: (p: unknown) => p }));
let store: typeof import("@/lib/studio/store"), save: typeof import("@/components/make/save");
beforeEach(async () => {
  vi.resetModules();
  fakeStorage();
  store = await import("@/lib/studio/store");
  save = await import("@/components/make/save");
});
afterEach(() => void vi.unstubAllGlobals());

const good = () => ({
  project: { v: 1, id: "one", name: "Mia", settings: DEFAULTS, letters: [{ id: "a1", ch: "a", source: "photo", sure: 0.9, ink: [[[0, 0], [10, 0], [10, 10]]], tweak: { scale: 1.1 } }], main: { a: "a1" } },
  text: "Hello", seen: ["a1"], changed: 5, pages: [{ id: "p1", kind: "photo", w: 4, h: 4, scan: `data:image/png;base64,${Buffer.from("x").toString("base64")}` }],
});
const file = (work: unknown, handwriting: unknown = 1, name = "Mia.handwriting") => new File([gzipSync(JSON.stringify({ handwriting, work }))], name);
const settle = () => vi.waitFor(() => expect(store.now().saved).toBe("saved"));

describe("a backup", () => {
  it("is opened, packed or not", async () => {
    expect(await save.restore(file(good()))).toBe("");
    expect(store.now().work).toMatchObject({ text: "Hello", changed: 5, project: { id: "one", main: { a: "a1" }, letters: [{ id: "a1", tweak: { scale: 1.1 } }] } });
    expect(await store.now().work!.pages[0].scan.text()).toBe("x");
    await settle();
    const plain = new File([gunzipSync(Buffer.from(await file(good()).arrayBuffer()))], "Mia.handwriting");
    expect(await save.restore(plain)).toBe("");
  });
  it("opened twice is the same font, and one that has moved on since gets company", async () => {
    await save.restore(file(good()));
    await settle();
    await save.restore(file(good()));
    expect(store.now().work!.project.id).toBe("one");
    store.leaveOut(["a1"]);
    await settle();
    await save.restore(file(good()));
    expect(store.now().work!.project.id).not.toBe("one");
    await settle();
  });
  it("from a newer app, another file and a finished font each get their own answer", async () => {
    expect(await save.restore(file(good(), 2))).toMatch(/newer version/);
    expect(await save.restore(new File(["hello"], "Mia.handwriting"))).toMatch(/Couldn’t open/);
    expect(await save.restore(new File(["hello"], "Mia.ttf"))).toMatch(/for other apps/);
    expect(store.now().work).toBeNull();
  });
  it("loses what is damaged and keeps the rest", async () => {
    const work = good(), [a] = work.project.letters;
    work.project.letters.push({ ...a, id: "b1", ch: "b", ink: [[[0, null]]] } as never, { ...a, id: "c1", ch: "cc" }, { ...a, id: "d1", ch: "d", sure: 7, tweak: { scale: 900 } });
    Object.assign(work.project, { settings: { ...DEFAULTS, weight: 1e9, spacing: "wide" }, main: { a: "a1", b: "b1" }, rhythm: { pairs: [["a", "a", 3], null], word: 200 } });
    expect(await save.restore(file(work))).toBe("");
    const { project } = store.now().work!;
    expect(project.letters.map((l) => l.id)).toEqual(["a1", "d1"]);
    expect(project.letters[1]).toMatchObject({ sure: 1, tweak: { scale: 3 } });
    expect(project.settings).toMatchObject({ weight: 1, spacing: DEFAULTS.spacing });
    await settle();
  });
});
