import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Step } from "@/lib/photo";

const asked = vi.hoisted(() => ({ step: null as ((s: string) => void) | null, stop: null as AbortSignal | null }));
vi.mock("@/lib/studio/client", () => ({
  // A worker that never answers.
  ask: (_: string, __: unknown, step: (s: Step) => void, stop: AbortSignal) => ((asked.step = step as (s: string) => void), (asked.stop = stop), new Promise(() => {})),
  pack: (p: unknown) => p, warmUp: () => {},
}));

describe("a photo that never gets read", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());
  it("is given up after a while, and says so", async () => {
    const { PATIENCE, readFile, reading } = await import("@/lib/studio/reading");
    void readFile(new Blob(["x"]));
    await vi.advanceTimersByTimeAsync((PATIENCE - 1) * 1000);
    expect(reading.get()?.problem).toBeUndefined();
    // News from the worker starts the count again.
    asked.step?.("reading");
    await vi.advanceTimersByTimeAsync((PATIENCE - 1) * 1000);
    expect(reading.get()).toMatchObject({ step: "reading" });
    expect(reading.get()?.problem).toBeUndefined();
    await vi.advanceTimersByTimeAsync(1000);
    expect(reading.get()?.problem).toBe("too-long");
    expect(asked.stop?.aborted).toBe(true);
  });
});
