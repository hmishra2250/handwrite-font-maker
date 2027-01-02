import { beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULTS, type Project } from "@/lib/types";
import type { Hand } from "@/lib/studio/hand";

const state = vi.hoisted(() => ({ project: null as Project | null, font: {} as Hand, ask: vi.fn(), save: vi.fn() }));
vi.mock("@/lib/studio/store", () => ({ now: () => ({ work: state.project && { project: state.project } }), useStudio: vi.fn(), follow: vi.fn() }));
vi.mock("@/lib/studio/client", () => ({ ask: state.ask, pack: (p: Project) => p }));
vi.mock("../../components/make/save", () => ({ fileName: (name: string) => name, saveFile: state.save }));

vi.mock("@/lib/studio/hand", async importOriginal => ({ ...await importOriginal<typeof import("@/lib/studio/hand")>(), hand: { get: () => state.font } }));

import { savePortableFont } from "../../components/make/Destinations";

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(done => { resolve = done; });
  return { promise, resolve };
}

describe("portable font downloads", () => {
  beforeEach(() => {
    state.project = { v: 1, id: "my-font", name: "My hand", letters: [], settings: { ...DEFAULTS } };
    state.font = { projectId: "my-font", generation: 4, fullGeneration: 4, family: "Hand4", quick: "", made: "abc", suggested: [], used: {}, busy: false, broken: false };
    state.ask.mockReset().mockResolvedValue({ file: new Uint8Array([0, 1, 2]) });
    state.save.mockReset();
  });
  it("exports the requested current handwriting as a TTF", async () => {
    await savePortableFont();
    expect(state.ask).toHaveBeenCalledWith("font", { project: state.project, format: "ttf", whole: true });
    expect(state.save).toHaveBeenCalledWith(new Uint8Array([0, 1, 2]), "My hand.ttf", "font/ttf");
  });
  it("does not request a download before the current whole font is ready", async () => {
    state.font.busy = true;
    await expect(savePortableFont()).rejects.toThrow("finish loading");
    expect(state.ask).not.toHaveBeenCalled();
    expect(state.save).not.toHaveBeenCalled();
  });
  it("retires a result when the project changes while compiling", async () => {
    const pending = deferred<{ file: Uint8Array }>();
    state.ask.mockReturnValueOnce(pending.promise);
    const result = savePortableFont();
    state.project = { ...state.project!, name: "Another revision" };
    pending.resolve({ file: new Uint8Array([5]) });
    await expect(result).rejects.toThrow("font changed");
    expect(state.save).not.toHaveBeenCalled();
  });
  it("retires a result after a new handwriting generation", async () => {
    const pending = deferred<{ file: Uint8Array }>();
    state.ask.mockReturnValueOnce(pending.promise);
    const result = savePortableFont();
    state.font = { ...state.font, generation: 5, fullGeneration: 5, family: "Hand5" };
    pending.resolve({ file: new Uint8Array([5]) });
    await expect(result).rejects.toThrow("font changed");
    expect(state.save).not.toHaveBeenCalled();
  });
  it("reports a worker failure without offering an old file", async () => {
    state.ask.mockRejectedValueOnce(new Error("Cannot compile"));
    await expect(savePortableFont()).rejects.toThrow("Cannot compile");
    expect(state.save).not.toHaveBeenCalled();
  });
});
