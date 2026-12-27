// @vitest-environment jsdom
import { act, cleanup, render, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { CardPhoto, useCardPhoto } from "@/components/make/CardPhoto";
import { readCardPhoto } from "@/lib/cards/photo";

vi.mock("@/lib/cards/photo", () => ({ readCardPhoto: vi.fn() }));
const decode = vi.mocked(readCardPhoto);
const file = (name = "photo.png") => new File(["picture"], name, { type: "image/png" });
const picture = () => Object.assign(document.createElement("canvas"), { width: 120, height: 80 });
function deferred() {
  let resolve!: (canvas: HTMLCanvasElement) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<HTMLCanvasElement>((done, fail) => { resolve = done; reject = fail; });
  return { promise, resolve, reject };
}
beforeEach(() => decode.mockReset());
afterEach(() => cleanup());

describe("a bounded private photo collection", () => {
  it("reads a bulk selection sequentially into exactly the visible slots", async () => {
    const first = deferred(), second = deferred(), a = picture(), b = picture();
    decode.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
    const { result } = renderHook(() => useCardPhoto());
    let pending!: Promise<void>;
    act(() => { pending = result.current.choose([file("a"), file("b"), file("unused")], 2); });
    expect(decode).toHaveBeenCalledTimes(1);
    expect(result.current.loading).toBe(true);
    await act(async () => { first.resolve(a); await Promise.resolve(); });
    expect(decode).toHaveBeenCalledTimes(2);
    await act(async () => { second.resolve(b); await pending; });
    expect(result.current.photos).toHaveLength(6);
    expect(result.current.photos.slice(0, 2)).toEqual([{ canvas: a, x: .5, y: .5 }, { canvas: b, x: .5, y: .5 }]);
    expect(result.current.photos.slice(2).every(photo => !photo)).toBe(true);
    expect(result.current.problem).toMatch(/first 2/);
    expect(result.current.loading).toBe(false);
  });

  it("keeps a good photo and its crop after a rejected replacement", async () => {
    const a = picture();
    decode.mockResolvedValueOnce(a).mockRejectedValueOnce(new Error("Broken photo"));
    const { result } = renderHook(() => useCardPhoto());
    await act(async () => { await result.current.choose([file()], 1); });
    act(() => result.current.crop(0, "x", .15));
    const before = result.current.photos;
    await act(async () => { await result.current.replace(0, file()); });
    expect(result.current.photos).toBe(before);
    expect(result.current.photos[0]).toMatchObject({ canvas: a, x: .15 });
    expect(result.current.problem).toContain("Broken photo");
    expect(a.width).toBe(120);
  });

  it("moves crop settings with an image and resets them on successful replacement", async () => {
    const a = picture(), b = picture(), c = picture();
    decode.mockResolvedValueOnce(a).mockResolvedValueOnce(b).mockResolvedValueOnce(c);
    const { result } = renderHook(() => useCardPhoto());
    await act(async () => { await result.current.choose([file(), file()], 2); });
    const original = result.current.photos;
    act(() => result.current.crop(0, "y", .8));
    expect(result.current.photos).not.toBe(original);
    act(() => result.current.move(0, 1));
    expect(result.current.photos[1]).toMatchObject({ canvas: a, y: .8 });
    expect(result.current.photos[0]?.canvas).toBe(b);
    await act(async () => { await result.current.replace(1, file()); });
    expect(result.current.photos[1]).toEqual({ canvas: c, x: .5, y: .5 });
    expect(a.width).toBe(1);
    expect(b.width).toBe(120);
  });

  it("preserves hidden photos during a smaller selection and releases every buffer on reset", async () => {
    const pictures = Array.from({ length: 6 }, picture), replacement = picture();
    pictures.forEach(canvas => decode.mockResolvedValueOnce(canvas));
    decode.mockResolvedValueOnce(replacement);
    const { result } = renderHook(() => useCardPhoto());
    await act(async () => { await result.current.choose(Array.from({ length: 6 }, () => file()), 6); });
    await act(async () => { await result.current.choose([file()], 1); });
    expect(result.current.photos.slice(1).map(photo => photo?.canvas)).toEqual(pictures.slice(1));
    expect(result.current.dirty).toBe(true);
    act(() => result.current.remove(0));
    expect(result.current.photos[0]).toBeUndefined();
    expect(result.current.dirty).toBe(true);
    act(() => result.current.remove());
    expect(result.current.photos.every(photo => !photo)).toBe(true);
    expect(result.current.dirty).toBe(false);
    for (const canvas of [...pictures, replacement]) expect(canvas.width).toBe(1);
  });

  it("cancels pending decode on design-count changes while retaining stored photos", async () => {
    const late = deferred(), a = picture(), b = picture();
    decode.mockResolvedValueOnce(a).mockReturnValueOnce(late.promise);
    let source!: ReturnType<typeof useCardPhoto>;
    function Editor({ count }: { count: number }) {
      source = useCardPhoto();
      return createElement(CardPhoto, { source, count });
    }
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({ clearRect: vi.fn(), drawImage: vi.fn() } as unknown as CanvasRenderingContext2D);
    const editor = render(createElement(Editor, { count: 2 }));
    await act(async () => { await source.replace(0, file()); });
    let pending!: Promise<void> | undefined;
    act(() => { pending = source.replace(1, file()); });
    editor.rerender(createElement(Editor, { count: 0 }));
    expect(source.loading).toBe(false);
    expect(editor.getByRole("status").textContent).toMatch(/1 photo is kept/);
    await act(async () => { late.resolve(b); await pending; });
    expect(source.photos[0]?.canvas).toBe(a);
    expect(source.photos[1]).toBeUndefined();
    expect(b.width).toBe(1);
    vi.restoreAllMocks();
  });

  it("cancels obsolete replacements without letting them change a newer photo", async () => {
    const old = deferred(), a = picture(), b = picture();
    decode.mockReturnValueOnce(old.promise).mockResolvedValueOnce(b);
    const { result } = renderHook(() => useCardPhoto());
    let pending!: Promise<void> | undefined;
    act(() => { pending = result.current.replace(0, file("old")); });
    await act(async () => { await result.current.replace(0, file("new")); });
    await act(async () => { old.resolve(a); await pending; });
    expect(result.current.photos[0]?.canvas).toBe(b);
    expect(a.width).toBe(1);
    expect(result.current.loading).toBe(false);
  });

  it("cancels the rest of a bulk read on removal and releases late results after unmount", async () => {
    const late = deferred(), a = picture(), b = picture();
    decode.mockResolvedValueOnce(a).mockReturnValueOnce(late.promise);
    const { result, unmount } = renderHook(() => useCardPhoto());
    let pending!: Promise<void>;
    await act(async () => { pending = result.current.choose([file(), file(), file()], 3); await Promise.resolve(); });
    expect(decode).toHaveBeenCalledTimes(2);
    act(() => result.current.remove());
    unmount();
    await act(async () => { late.resolve(b); await pending; });
    expect(decode).toHaveBeenCalledTimes(2);
    expect(a.width).toBe(1);
    expect(b.width).toBe(1);
  });
});
