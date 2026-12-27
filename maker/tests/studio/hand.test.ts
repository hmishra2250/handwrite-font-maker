import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULTS, type Project } from "@/lib/types";

const studio = vi.hoisted(() => ({ project: null as Project | null, text: "Hello", follow: () => {} }));
const worker = vi.hoisted(() => ({ ask: vi.fn() }));
vi.mock("@/lib/studio/store", () => ({ now: () => ({ work: studio.project && { project: studio.project, text: studio.text } }), follow: (f: () => void) => (studio.follow = f) }));
vi.mock("@/lib/studio/client", () => ({ ask: worker.ask, pack: (p: Project) => p }));

function deferred<T>() {
  let resolve!: (value: T) => void, reject!: (error: Error) => void;
  const promise = new Promise<T>((done, failed) => { resolve = done; reject = failed; });
  return { promise, resolve, reject };
}
const answer = () => ({ file: new Uint8Array([1]), made: "ABCDE", suggested: [], used: {} });
const project = (id = "first"): Project => ({ v: 1, id, name: "My hand", settings: { ...DEFAULTS }, letters: [{ id: "a", ch: "a", ink: [], source: "drawn", sure: 1 }] });
const change = (p: Project | null) => { studio.project = p; studio.follow(); };
const flush = async () => { for (let n = 0; n < 12; n++) await Promise.resolve(); };

describe("a whole font identifies the handwriting it came from", () => {
  const added = vi.fn(), removed = vi.fn();
  let load: () => Promise<unknown>;
  beforeEach(() => {
    vi.resetModules();
    vi.useFakeTimers();
    studio.project = null;
    studio.text = "Hello";
    added.mockReset(); removed.mockReset();
    worker.ask.mockReset().mockImplementation(async () => answer());
    load = async () => undefined;
    vi.stubGlobal("document", { fonts: { add: added, delete: removed } });
    vi.stubGlobal("FontFace", class { load() { return load(); } });
  });
  afterEach(() => { vi.clearAllTimers(); vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

  it("becomes ready only after the current whole font has loaded", async () => {
    const first = deferred<ReturnType<typeof answer>>();
    worker.ask.mockImplementationOnce(() => first.promise);
    const { hand, readyForCard } = await import("@/lib/studio/hand");
    change(project());
    expect(hand.get()).toMatchObject({ projectId: "first", generation: 1, fullGeneration: 0, busy: true });
    expect(readyForCard(hand.get(), "first")).toBe(false);
    first.resolve(answer());
    await flush();
    expect(hand.get()).toMatchObject({ fullGeneration: 1, generation: 1, busy: false, quick: "", made: "ABCDE" });
    expect(readyForCard(hand.get(), "first")).toBe(true);
    expect(readyForCard(hand.get(), "second")).toBe(false);
    expect(worker.ask).toHaveBeenCalledTimes(2);
  });

  it("ignores an obsolete same-project result before loading its face", async () => {
    const old = deferred<ReturnType<typeof answer>>();
    worker.ask.mockImplementationOnce(() => old.promise);
    const { hand, readyForCard } = await import("@/lib/studio/hand");
    const p = project(); change(p);
    change({ ...p, settings: { ...p.settings, spacing: 20 } });
    expect(hand.get().generation).toBe(2);
    old.resolve(answer());
    await flush();
    expect(added).toHaveBeenCalledTimes(2);
    expect(hand.get()).toMatchObject({ generation: 2, fullGeneration: 2, busy: false });
    expect(readyForCard(hand.get(), p.id)).toBe(true);
    expect(worker.ask).toHaveBeenCalledTimes(3);
    expect(worker.ask.mock.calls[1][1].project.settings.spacing).toBe(20);
  });

  it("discards a face if the project changes while the browser loads it", async () => {
    const pending = deferred<unknown>();
    load = vi.fn().mockImplementationOnce(() => pending.promise).mockResolvedValue(undefined);
    const { hand } = await import("@/lib/studio/hand");
    const p = project(); change(p); await flush();
    change({ ...p, off: ["a"] });
    pending.resolve(undefined); await flush();
    expect(added).toHaveBeenCalledTimes(2);
    expect(hand.get()).toMatchObject({ generation: 2, fullGeneration: 2, broken: false });
  });

  it("ignores a failed obsolete request without marking the new hand broken", async () => {
    const old = deferred<ReturnType<typeof answer>>();
    worker.ask.mockImplementationOnce(() => old.promise);
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const { hand } = await import("@/lib/studio/hand");
    const p = project(); change(p);
    change({ ...p, letters: [...p.letters] });
    old.reject(new Error("old build failed")); await flush();
    expect(error).not.toHaveBeenCalled();
    expect(hand.get()).toMatchObject({ generation: 2, fullGeneration: 2, broken: false, busy: false });
  });

  it("keeps a completed hand ready across typing and renaming", async () => {
    const { hand, readyForCard } = await import("@/lib/studio/hand");
    const p = project(); change(p); await flush();
    const before = hand.get();
    studio.text = "A different note"; studio.follow();
    change({ ...p, name: "Renamed" });
    expect(hand.get()).toBe(before);
    expect(readyForCard(hand.get(), p.id)).toBe(true);
    expect(worker.ask).toHaveBeenCalledTimes(2);
  });

  it("discards a full rebuild when another edit arrives before it finishes", async () => {
    const { hand, readyForCard } = await import("@/lib/studio/hand");
    const p = project(); change(p); await flush();
    change({ ...p, settings: { ...p.settings, spacing: 5 } }); await flush();
    const oldFull = deferred<ReturnType<typeof answer>>();
    worker.ask.mockImplementationOnce(() => oldFull.promise);
    await vi.advanceTimersByTimeAsync(350);
    const before = added.mock.calls.length;
    change({ ...p, settings: { ...p.settings, spacing: 10 } });
    expect(readyForCard(hand.get(), p.id)).toBe(false);
    oldFull.resolve({ ...answer(), made: "obsolete" }); await flush();
    expect(added).toHaveBeenCalledTimes(before + 1);
    expect(hand.get()).toMatchObject({ generation: 3, fullGeneration: 0 });
    await vi.advanceTimersByTimeAsync(350);
    expect(hand.get()).toMatchObject({ generation: 3, fullGeneration: 3, made: "ABCDE" });
    expect(readyForCard(hand.get(), p.id)).toBe(true);
  });

  it("retires the full font immediately on edit and cancels its delayed rebuild on close", async () => {
    const { hand, readyForCard } = await import("@/lib/studio/hand");
    const p = project(); change(p); await flush();
    change({ ...p, settings: { ...p.settings, weight: 0.5 } });
    expect(readyForCard(hand.get(), p.id)).toBe(false);
    await flush();
    expect(hand.get().quick).not.toBe("");
    expect(readyForCard(hand.get(), p.id)).toBe(false);
    change(null);
    await vi.advanceTimersByTimeAsync(1000);
    expect(hand.get()).toMatchObject({ projectId: "", family: "", quick: "", fullGeneration: 0, busy: false });
    expect(worker.ask).toHaveBeenCalledTimes(3);
    expect(removed).toHaveBeenCalled();
  });

  it("uses the new full generation after the quiet rebuild and exposes current failures", async () => {
    const { hand, readyForCard } = await import("@/lib/studio/hand");
    const p = project(); change(p); await flush();
    change({ ...p, main: { a: "a" } }); await flush();
    await vi.advanceTimersByTimeAsync(350);
    expect(readyForCard(hand.get(), p.id)).toBe(true);
    expect(hand.get()).toMatchObject({ generation: 2, fullGeneration: 2, quick: "" });
    vi.spyOn(console, "error").mockImplementation(() => {});
    worker.ask.mockRejectedValueOnce(new Error("current build failed"));
    change({ ...p, letters: [] });
    expect(hand.get().family).toBe("");
    change(p); await flush();
    expect(hand.get()).toMatchObject({ broken: true, busy: false, fullGeneration: 0 });
    expect(readyForCard(hand.get(), p.id)).toBe(false);
  });
});
