"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { asks, writingsOf } from "@/lib/studio/cells";
import { called } from "@/lib/studio/chars";
import { ask } from "@/lib/studio/client";
import { fontsOf, hand } from "@/lib/studio/hand";
import { addLetters, approve, leaveOut, now, putFirst, replaceLetter, setBits, useStudio } from "@/lib/studio/store";
import { COPY_LINES } from "@/lib/lines";
import type { Letter, Vec } from "@/lib/types";
import { Back } from "./Back";
import { Glyph, once } from "./bits";
import { OnPage } from "./BitsEditor";
import { drawnLetter, usualPen } from "./drawn";
import { Pad } from "./Pad";

const FRAME = "aspect-square w-full rounded-sheet text-ink shadow-[inset_0_0_0_1px_var(--color-rule)]";
/** Everything about one character: how it looks on the page and in the font, other writings of it, and ways to change it. */
export function LetterCard({ ch, onClose, onGo }: { ch: string; onClose: () => void; onGo: (by: number) => void }) {
  const work = useStudio((s) => s.work)!, h = hand.use(), box = useRef<HTMLDialogElement>(null), title = useRef<HTMLHeadingElement>(null), yes = useRef<HTMLButtonElement>(null), [mode, setMode] = useState<"look" | "ink" | "write">("look"), [strokes, setStrokes] = useState<Vec[][]>([]);
  const { project } = work, off = project.off ?? [], letter = writingsOf(project, ch, h.used[ch]).find((l) => !off.includes(l.id)) ?? h.suggested.find((l) => l.ch === ch), mine = !!letter && letter.source !== "suggested";
  // In the order they were written, so that they stay where they are when another one is chosen.
  const all = project.letters.filter((l) => l.ch === ch);
  const page = work.pages.find((p) => p.id === letter?.from?.page), check = !!letter && asks(work, letter), name = called(ch), ids = letter && page?.bits?.of[letter.id], drawn = !letter && h.made.includes(ch), pen = useMemo(() => usualPen(project.letters), [project.letters]);
  useEffect(() => {
    if (!box.current!.open) box.current!.showModal();
    // The button that was pressed to get here may be gone.
    (yes.current ?? title.current)?.focus();
  }, [mode]);
  const changeInk = async (next: number[]) => {
    if (!page || !letter || !next.length) return;
    setBits(page.id, letter.id, next);
    const traced = await ask("retrace", { page, letter, bits: next }).catch(() => null);
    // Only the latest tap counts.
    const latest = now().work?.pages.find((p) => p.id === page.id)?.bits?.of[letter.id];
    if (traced && latest?.join() === next.join()) replaceLetter(traced, `bits ${letter.id}`);
  };
  return (
    <dialog ref={box} onClose={onClose} onClick={(e) => e.target === box.current && e.detail < 2 && box.current.close()} aria-label={name} className="card m-auto w-full max-w-2xl rounded-control bg-paper p-0 text-text shadow-2xl max-sm:mb-0 max-sm:max-h-[92svh] max-sm:max-w-full max-sm:rounded-b-none">
      <Back onBack={onClose} />
      <div className="p-5 sm:p-8">
        <div className="flex items-center justify-between gap-4">
          <h2 ref={title} tabIndex={-1} className="text-title outline-none first-letter:uppercase">{name}</h2>
          <button className="link px-2" onClick={() => box.current?.close()}>Close</button>
        </div>
        {mode === "write" ? (
          <div className="mt-3 grid gap-5 sm:grid-cols-[minmax(0,20rem)_1fr]">
            <Pad hint={ch} label={`Writing area for ${name}`} strokes={strokes} pen={pen} onStroke={(s) => setStrokes((v) => [...v, s])} />
            <div className="flex flex-col items-start gap-3">
              <p>Write it between the lines, with your finger, a pen or the mouse.</p>
              <div className="flex flex-wrap gap-3">
                <button className="button" disabled={!strokes.length} onClick={() => (addLetters([drawnLetter(ch, strokes, pen)]), setMode("look"), setStrokes([]))}>Use this</button>
                <button className="button button-quiet" disabled={!strokes.length} onClick={() => setStrokes((v) => v.slice(0, -1))}>Undo last stroke</button>
              </div>
              <button className="link" onClick={() => (setMode("look"), setStrokes([]))}>Go back</button>
            </div>
          </div>
        ) : (
          <>
            <div className="mt-3 grid grid-cols-2 gap-4">
              {page && letter?.from ? (
                <figure>
                  <OnPage key={letter.id} page={page} box={letter.from.box} ids={ids} onChange={mode === "ink" ? (v) => void changeInk(v) : undefined} label={`${name} on your page`} />
                  <figcaption className="mt-1 text-small text-soft">{mode === "ink" ? "Tap a dark part to rub it out, a pale one to add it" : "On your page"}</figcaption>
                </figure>
              ) : <p className="self-center">{mine ? "You wrote this one on screen." : letter || drawn ? "You have not written this one. We made it up in your style." : "You have not written this one yet."}</p>}
              {(letter || drawn) && (
                <figure>
                  {letter ? <Glyph ink={letter.ink} tweak={letter.tweak} lines label={`${name} in your font`} className={FRAME} /> : <div role="img" aria-label={`${name} in your font`} className={`${FRAME} grid place-items-center text-[6rem] leading-none`} style={{ fontFamily: `"${h.family}"` }}>{ch}</div>}
                  <figcaption className="mt-1 text-small text-soft">In your font</figcaption>
                </figure>
              )}
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-3">
              {mode === "ink" ? <button className="button" onClick={() => setMode("look")}>Done</button> : (
                <>
                  {check && <button ref={yes} className="button" onClick={() => (approve([letter.id]), box.current?.close())}>Looks right</button>}
                  <button className={`button ${mine ? "button-quiet" : ""}`} onClick={() => setMode("write")}>Write it on screen</button>
                  {ids && <button className="button button-quiet" onClick={() => setMode("ink")}>Rub out or add parts</button>}
                  {mine && <button className="link px-2" onClick={once(() => leaveOut([letter.id]))}>{check ? "This is wrong, leave it out" : "Leave it out"}</button>}
                </>
              )}
            </div>
            {mode === "look" && all.length > 1 && (
              <fieldset className="mt-5">
                <legend className="font-bold">You wrote it {all.length} times. Which one do you like best?</legend>
                <div className="mt-2 flex flex-wrap gap-2">
                  {all.map((l, i) => {
                    const gone = off.includes(l.id), first = l.id === letter?.id;
                    return (
                      <span key={l.id} className="flex flex-col items-center">
                      <button aria-pressed={first} aria-label={first ? "In use" : gone ? "Left out, use it again" : "Use this one"} onClick={() => putFirst(ch, l.id)} className={`h-20 w-16 rounded-[6px] ${first ? "text-ink shadow-[inset_0_0_0_3px_var(--color-ink)]" : `shadow-[inset_0_0_0_1px_var(--color-rule)] hover:shadow-[inset_0_0_0_2px_var(--color-ink)] ${gone ? "text-soft/40" : "text-soft"}`}`}>
                        <Glyph ink={l.ink} tweak={l.tweak} className="h-full w-full" />
                      </button>
                      {!first && !gone && <button className="link text-small" aria-label={`Leave out writing ${i + 1}`} onClick={once(() => leaveOut([l.id]))}>Leave out</button>}
                      </span>
                    );
                  })}
                </div>
              </fieldset>
            )}
            {mode === "look" && mine && <Tune letter={letter} family={fontsOf(h)} />}
          </>
        )}
        {mode === "look" && (
          <div className="mt-5 flex justify-between border-t border-fine pt-3">
            <button className="link px-2" onClick={() => onGo(-1)}>Previous</button>
            <button className="link px-2" onClick={() => onGo(1)}>Next</button>
          </div>
        )}
      </div>
    </dialog>
  );
}

const WORDS = COPY_LINES.slice(0, 2).join(" ").split(" ");
/** A word or two with this character, to judge its size and the space around it. */
const wordsWith = (ch: string) => WORDS.filter((w) => w.includes(ch)).slice(0, 2).join(" ") || (/\p{L}/u.test(ch) ? `${ch}an` : /\p{N}/u.test(ch) ? `1${ch}0` : `an${ch}no`);

function Tune({ letter, family }: { letter: Letter; family: string }) {
  const t = letter.tweak ?? {}, set = (k: keyof NonNullable<Letter["tweak"]>, v: number) => replaceLetter({ ...letter, tweak: { ...t, [k]: v } }, `tweak ${letter.id} ${k}`, true);
  const dial = (k: keyof NonNullable<Letter["tweak"]>, name: string, min: number, max: number, step: number, usual: number) => (
    <label className="block"><span className="text-small">{name}</span><input type="range" min={min} max={max} step={step} value={t[k] ?? usual} onChange={(e) => set(k, Number(e.target.value))} /></label>
  );
  return (
    <details className="mt-5">
      <summary className="link w-fit cursor-pointer">Size and position</summary>
      <p className="mt-1 text-[2.75rem] leading-[4rem] text-ink" style={{ fontFamily: family }}>{wordsWith(letter.ch)}</p>
      <div className="mt-2 grid grid-cols-2 gap-x-6 gap-y-2">
        {dial("scale", "Smaller or larger", 0.7, 1.4, 0.01, 1)}
        {dial("dy", "Lower or higher", -200, 200, 5, 0)}
        {dial("before", "Space before", -120, 200, 5, 0)}
        {dial("after", "Space after", -120, 200, 5, 0)}
      </div>
      {letter.tweak && <button className="link" onClick={() => replaceLetter({ ...letter, tweak: undefined }, `reset ${letter.id}`)}>Back to how it was</button>}
    </details>
  );
}
