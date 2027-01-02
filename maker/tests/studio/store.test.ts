import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PageRead } from "@/lib/studio/ask";
import type { Letter } from "@/lib/types";
import { fakeStorage } from "./indexeddb";

const letter = (id: string, ch = "a", sure = 0.9): Letter => ({ id, ch, source: "photo", sure, ink: [[[0, 0], [10, 0], [10, 10]]] });
const page = (id: string, letters: Letter[]): PageRead => ({ page: { id, kind: "photo", w: 10, h: 10, scan: new Blob([`picture ${id}`], { type: "image/png" }) }, letters, missing: [], advice: [] });
let storage: ReturnType<typeof fakeStorage>, store: typeof import("@/lib/studio/store"), shelf: typeof import("@/lib/studio/shelf");
const settle = () => vi.waitFor(() => expect(store.now().saved).not.toBe("saving"));
const ids = () => store.now().work!.project.letters.map((l) => l.id);

beforeEach(async () => {
  vi.resetModules();
  storage = fakeStorage();
  store = await import("@/lib/studio/store");
  shelf = await import("@/lib/studio/shelf");
});
afterEach(() => void vi.unstubAllGlobals());

describe("undo and redo", () => {
  it("take changes back and bring them again, until something else is changed", async () => {
    store.addPage(page("p1", [letter("p1-0")]));
    store.leaveOut(["p1-0"]);
    store.adjust({ weight: 0.3 });
    store.adjust({ weight: 0.6 });
    expect(store.now()).toMatchObject({ canUndo: true, canRedo: false });
    // Moving one slider is one step.
    store.undo();
    expect(store.now().work!.project).toMatchObject({ settings: { weight: 0 }, off: ["p1-0"] });
    store.undo();
    expect(store.now().work!.project.off).toBeUndefined();
    store.redo();
    store.redo();
    expect(store.now().work!.project).toMatchObject({ settings: { weight: 0.6 }, off: ["p1-0"] });
    store.undo();
    store.adjust({ neat: 1 });
    expect(store.now().canRedo).toBe(false);
    await settle();
  });
  it("keep what was typed in the meantime", async () => {
    store.addPage(page("p1", [letter("p1-0")]));
    store.leaveOut(["p1-0"]);
    store.type("Dear Anna");
    store.undo();
    expect(store.now().work!.text).toBe("Dear Anna");
    await settle();
  });
});

describe("several pages", () => {
  it("keep a letter that was confirmed when a later page brings another one", async () => {
    store.addPage(page("p1", [letter("p1-0", "a", 0.4)]));
    store.approve(["p1-0"]);
    store.addPage(page("p2", [letter("p2-0", "a", 0.99)]));
    expect(ids()).toEqual(["p1-0", "p2-0"]);
    expect(store.now().work!.project.main).toEqual({ a: "p1-0" });
    await settle();
  });
  it("never mix the example with somebody's own writing", async () => {
    store.addPage(page("p1", [letter("p1-0")]), true);
    const example = store.now().work!;
    expect(example).toMatchObject({ example: true, project: { name: "Example handwriting" } });
    store.addPage(page("p2", [letter("p2-0")]));
    expect(ids()).toEqual(["p2-0"]);
    expect(store.now().work!.project.id).not.toBe(example.project.id);
    expect(store.now().work!.example).toBeUndefined();
    await settle();
  });
});

describe("the storage", () => {
  it("writes the pages once, apart from what changes all the time, and gives both back", async () => {
    store.addPage(page("p1", [letter("p1-0")]));
    await settle();
    const { id } = store.now().work!.project, work = storage.bases.get("handwriting")!.get(id) as { pages: unknown[] };
    expect(work.pages).toEqual([{ id: "p1", apart: true }]);
    expect([...storage.bases.get("handwriting-pages")!.keys()]).toEqual([`${id}/p1`]);
    const back = (await shelf.fetchWork(id))!;
    expect(await back.pages[0].scan.text()).toBe("picture p1");
    expect((await shelf.shelf())[0]).toMatchObject({ project: { id }, pages: [] });
  });
  it("still opens a font from before the pages lay apart", async () => {
    await shelf.shelf();
    const old = { ...store.newWork(), pages: [page("p1", []).page] };
    storage.bases.get("handwriting")!.set(old.project.id, old);
    expect((await shelf.fetchWork(old.project.id))!.pages).toHaveLength(1);
  });
  it("deletes a font with its pages", async () => {
    store.addPage(page("p1", [letter("p1-0")]));
    await settle();
    expect(await shelf.forget(store.now().work!.project.id)).toBe(true);
    expect(storage.bases.get("handwriting")!.size + storage.bases.get("handwriting-pages")!.size).toBe(0);
  });
  it("says when a font could not be saved, and keeps it in the list of this tab", async () => {
    storage.fail(true);
    store.addPage(page("p1", [letter("p1-0")]));
    await settle();
    expect(store.now().saved).toBe("not-saved");
    const { id } = store.now().work!.project;
    expect((await shelf.shelf()).map((w) => w.project.id)).toEqual([id]);
    expect(shelf.unread).toBe(true);
    expect((await shelf.fetchWork(id))!.pages).toHaveLength(1);
    storage.fail(false);
    store.saveAgain();
    await settle();
    expect(store.now().saved).toBe("saved");
    expect(shelf.isLoose(id)).toBe(false);
  });
  it("gives a second font of the same name a number", async () => {
    store.addPage(page("p1", [letter("p1-0")]));
    await settle();
    store.openWork(null);
    store.addPage(page("p2", [letter("p2-0")]));
    await vi.waitFor(() => expect(store.now().work!.project.name).toBe("My handwriting 2"));
    await settle();
  });
});
