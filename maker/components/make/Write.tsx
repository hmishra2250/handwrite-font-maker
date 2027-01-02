"use client";

import { useEffect, useRef, useState } from "react";
import { called } from "@/lib/studio/chars";
import { plural } from "@/lib/studio/cells";
import { addLetters, dropLetter, now, useStudio } from "@/lib/studio/store";
import type { Letter, Vec } from "@/lib/types";
import { Glyph } from "./bits";
import { drawnLetter, usualPen } from "./drawn";
import { FontStatus } from "./FontBackup";
import { Pad } from "./Pad";

/** Fewer letters than this say too little about someone's style to make up the rest. */
const ENOUGH = 5;

/** Puts what is on the pad into the font. For whoever closes the pad from outside, before the font is closed too. */
export const pad = { keep: () => {} };
/** So long after the last stroke the letter is saved, in milliseconds. */
const PAUSE = 900;

/** Writing one character after another on screen. Every finished one is saved at once, so stopping or closing the page loses nothing. */
export function Write({ chars, onDone }: { chars: string[]; onDone: () => void }) {
  const before = useStudio((s) => new Set(s.work?.project.letters.map((l) => l.ch)).size), saved = useStudio((s) => s.saved), font = useStudio((s) => s.work?.project.id), [{ sitting, pen }] = useState(() => ({ sitting: `pad ${Date.now()}`, pen: usualPen(now().work?.project.letters ?? []) }));
  const [at, setAt] = useState(0), [strokes, setStrokes] = useState<Vec[][]>([]), [made, show] = useState<Letter[]>([]), latest = useRef<Letter[]>([]), ch = chars[at], drawn = strokes.length > 0, own = made.some((l) => l.ch === ch);
  const count = made.length + (drawn && !own ? 1 : 0), few = before + (drawn && !own ? 1 : 0) < ENOUGH;
  const setMade = (all: Letter[]) => (show((latest.current = all)), all), written = useRef<Vec[][] | null>(null);
  /** Keeps the letter on the pad, in the place of one written earlier in this sitting. An emptied pad takes that one away. */
  const put = () => {
    const made = latest.current, old = made.find((l) => l.ch === ch);
    if (written.current === strokes || (!drawn && !old)) return made;
    written.current = strokes;
    if (!drawn) return dropLetter(old!.id, sitting), setMade(made.filter((l) => l !== old));
    const fresh = drawnLetter(ch, strokes, pen);
    addLetters([fresh], sitting, old && [old.id]);
    return setMade(old ? made.map((l) => (l === old ? fresh : l)) : [...made, fresh]);
  };
  // A first try on the pad that is given up does not leave a font behind.
  const trying = few && !made.length, latestPut = useRef(put);
  useEffect(() => {
    latestPut.current = put;
    pad.keep = trying ? () => {} : put;
  });
  useEffect(() => {
    const away = () => document.hidden && pad.keep(), leave = () => pad.keep();
    document.addEventListener("visibilitychange", away);
    window.addEventListener("pagehide", leave);
    return () => {
      document.removeEventListener("visibilitychange", away);
      window.removeEventListener("pagehide", leave);
      pad.keep = () => {};
    };
  }, []);
  // Safari saves nothing any more when a page is closed, so the letter is saved as soon as the hand rests.
  useEffect(() => {
    if (trying || !font) return;
    const rest = setTimeout(() => latestPut.current(), PAUSE);
    return () => clearTimeout(rest);
  }, [strokes, trying, font]);
  const open = (i: number, all = put()) => {
    const there = all.find((l) => l.ch === chars[i])?.strokes ?? [];
    written.current = there;
    setAt(i);
    setStrokes(there);
  };
  const finish = () => (put(), onDone());
  const next = () => (at + 1 < chars.length ? open(at + 1) : finish());
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "Enter" && !(e.target instanceof HTMLButtonElement)) next();
      if ((e.key === "z" && (e.metaKey || e.ctrlKey)) || e.key === "Backspace") (e.preventDefault(), setStrokes((s) => s.slice(0, -1)));
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  return (
    <main className="mx-auto grid max-w-4xl gap-6 px-4 py-4 sm:px-8 sm:py-8 md:grid-cols-[minmax(0,26rem)_1fr]">
      <div className="mx-auto w-full max-w-[min(26rem,58svh)]"><Pad key={ch} pen={pen} hint={ch} label={`Writing area for ${called(ch)}`} strokes={strokes} onStroke={(s) => setStrokes((v) => [...v, s])} /></div>
      <div className="flex flex-col items-start gap-3">
        <h1 tabIndex={-1} aria-live="polite" className="text-title outline-none">Write {called(ch)}</h1>
        <p className="text-soft">{at + 1} of {chars.length}</p>
        <div className="flex flex-wrap gap-3">
          <button className="button min-w-32" onClick={next}>{drawn ? "Next" : "Skip"}</button>
          <button className="button button-quiet" disabled={!drawn} onClick={() => setStrokes((s) => s.slice(0, -1))}>Undo</button>
          {at > 0 && <button className="link px-2" onClick={() => open(at - 1)}>Back</button>}
        </div>
        {made.length > 0 && <ul aria-label="Written so far" className="flex flex-wrap gap-1 text-ink">{made.slice(-14).map((l) => <li key={l.id} className="h-14 w-10"><Glyph ink={l.ink} label={l.ch} className="size-full overflow-visible" /></li>)}</ul>}
        {!made.length && before > 0 && <p className="text-soft">Your font has {plural(before, "character")} so far{saved === "saved" ? ", and all are saved" : ""}.</p>}
        {font && saved === "not-saved" && <FontStatus />}
        {few && <p className="text-soft">We make up the letters you leave out. That needs at least {ENOUGH} of yours to look like you.</p>}
        <button className="link" onClick={trying ? onDone : finish}>{count && !trying ? `Stop here and use ${plural(count, "letter")}` : "Go back"}</button>
      </div>
    </main>
  );
}
