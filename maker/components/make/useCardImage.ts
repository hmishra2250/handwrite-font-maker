import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { renderCard } from "@/lib/cards/render";
import { PRINT, type CardImage, type Design, type Shape } from "@/lib/cards/options";
import { hand, readyForCard, type Hand } from "@/lib/studio/hand";
import { now } from "@/lib/studio/store";

type Input = {
  id: string;
  design: Design;
  shape: Shape;
  message: string;
  photos: readonly (CardImage | undefined)[];
  credit?: string;
  valid: boolean;
  font: Hand;
};
type Result = { revision: object; error?: string; file?: File; retry?: boolean };

/** The preview is the export canvas. A new input object retires the previous PNG, even if encoding finishes late. */
export function useCardImage({ id, design, shape, message, photos, credit, valid, font }: Input) {
  const preview = useRef<HTMLCanvasElement>(null), print = useRef<HTMLCanvasElement>(null);
  const [result, setResult] = useState<Result>(), [retry, setRetry] = useState(0);
  const { family, generation } = font;
  const revision = useMemo(() => ({ id, design, shape, message, photos, credit, valid, family, generation, retry }),
    [id, design, shape, message, photos, credit, valid, family, generation, retry]);
  const active = useRef<object | null>(null);
  useLayoutEffect(() => {
    active.current = revision;
    const canvas = preview.current!, paper = print.current;
    let retired = false;
    canvas.width = 1080;
    canvas.height = shape === "post" ? 1350 : 1920;
    if (paper) paper.width = 0;
    const failed = () => {
      if (!retired) setResult({ revision, retry: true, error: "Couldn’t prepare the image. Try again." });
    };
    const frame = requestAnimationFrame(() => {
      try {
        const settings = { design, shape, message: valid ? message : "", family, photos, credit };
        if (!renderCard(canvas, settings)) {
          renderCard(canvas, { ...settings, message: "" });
          setResult({ revision, error: design === "note" ? "Shorten your message to fit." : "That’s too much for this card. Shorten it or try Just because." });
          return;
        }
        if (!valid) { setResult(undefined); return; }
        if (PRINT && paper) {
          if (credit) {
            if (!renderCard(paper, { ...settings, credit: undefined })) throw new Error("Print did not fit");
          } else {
            paper.width = canvas.width;
            paper.height = canvas.height;
            paper.getContext("2d")!.drawImage(canvas, 0, 0);
          }
        }
        canvas.toBlob((blob) => {
          if (retired) return;
          if (!blob) return failed();
          const file = new File([blob], `handwriting-${design}-${shape}.png`, { type: "image/png" });
          setResult({ revision, file });
        }, "image/png");
      } catch { failed(); }
    });
    return () => { active.current = null; retired = true; cancelAnimationFrame(frame); };
  }, [revision, design, shape, message, family, valid, photos, credit]);
  const current = result?.revision === revision ? result : undefined;
  const file = current?.file;
  const isCurrent = () => {
    const loaded = hand.get();
    return active.current === revision && now().work?.project.id === id && readyForCard(loaded, id) &&
      loaded.generation === generation && loaded.family === family;
  };
  return {
    preview, print, file, isCurrent, error: current?.error,
    retry: current?.retry ? () => setRetry(n => n + 1) : undefined,
  };
}
