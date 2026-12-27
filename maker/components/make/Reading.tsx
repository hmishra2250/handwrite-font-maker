"use client";

import { useState } from "react";
import { COPY_LINES } from "@/lib/lines";
import { askText, draft, readFile, reading, stopReading, type Reading as At } from "@/lib/studio/reading";
import { BASIC } from "@/lib/studio/chars";
import type { Letter } from "@/lib/types";
import { Back } from "./Back";
import { Glyph } from "./bits";
import { PhotoButton } from "./PhotoInput";

/** What to say at each step, how far that is, and how far the bar may creep until the next one. */
const STEPS: Record<At["step"], [text: string, from: number, to: number]> = {
  opening: ["Opening your photo", 3, 10], paper: ["Finding the page and taking out shadows and lines", 10, 24], ink: ["Taking out shadows and lines", 18, 24], pieces: ["Finding the letters", 26, 32],
  reading: ["Reading the letters", 34, 74], matching: ["Matching them to the lines", 76, 86], tracing: ["Drawing smooth outlines", 87, 91], font: ["Making your font", 92, 99],
};
const PROBLEMS: Record<NonNullable<At["problem"]>, [title: string, help: string]> = {
  "own-text": ["What does this page say?", "Type it line by line, just as it is written, mistakes too. The first three lines are enough, but more lines give you more letters of your own. Only one page should be in the photo."],
  "no-writing": ["No writing found in this photo", "Take it from straight above in good light, with the whole page in view and nothing else written around it."],
  "other-text": ["This does not look like the six lines", "If the page says something else, type it line by line, just as it is written, mistakes too."],
  "not-a-picture": ["This file did not open as a picture", "Choose a photo or a scan of your page. A scan saved as PDF works too."],
  heic: ["This browser cannot open photos that end in .heic", "Take a screenshot of the photo and use that. Or open this page on the iPhone the photo comes from and choose it there."],
  "pdf-without-picture": ["There is no photo in this PDF", "Take a screenshot of the page and use that instead."],
  "too-small": ["This picture is too small", "Use the original photo instead of a thumbnail or preview."],
  "corner-missing": ["A corner of the sheet is out of view", "All four round marks must be in the photo. Take it again from a little higher up."],
  "unclear-sheet": ["The sheet is hard to read in this photo", "Take it again in better light, holding still, with the sheet filling the picture. A scan works too."],
  "empty-sheet": ["The boxes on this sheet are empty", "Write one character in each box, then take the photo again."],
  "too-long": ["This photo takes too long to read", "Crop it so that only the writing is in view, or take it again in even light. Plain paper is the easiest to read."],
  failed: ["Something went wrong while reading this photo", "Try it once more. If that does not help, close other tabs, because your device may be short of memory."],
};

/** Shows the photo while it is being read, and what to do if that did not work. */
export function Reading({ at }: { at: At }) {
  const [text, setText] = useState(draft.get), own = at.lines !== COPY_LINES, other = at.problem === "other-text", canType = other || at.problem === "own-text";
  const [title, help] = !at.problem ? [] : other && own ? ["This does not look like that text", "Check that every line below is on the page and spelled the same way."] : PROBLEMS[at.problem];
  const [says, from, to] = STEPS[at.step], pdf = /pdf$/.test(at.file.type);
  return (
    <section className="mx-auto grid max-w-5xl items-start gap-8 px-4 py-8 sm:px-8 md:grid-cols-[minmax(0,22rem)_1fr] md:py-16" aria-live="polite">
      <Back onBack={stopReading} />
      {/* A picture that does not open is not worth typing its text: reading it says at once what is wrong. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img key={at.url} src={at.url} alt="Your photo" className={`w-full rounded-sheet bg-wash object-contain md:max-h-[70vh] ${canType ? "z-10 max-h-[38svh] max-md:sticky max-md:top-0" : "max-h-[50svh]"} ${at.problem ? "" : "reading"}`} onError={(e) => ((e.currentTarget.style.display = "none"), at.problem === "own-text" && !pdf && void readFile(at.file))} />
      {title ? (
        <div className="max-w-xl md:col-start-2">
          <h1 className="text-title">{title}</h1>
          <p id="how" className="mt-2">{help}</p>
          {canType && (
            <form className="mt-4" onSubmit={(e) => (e.preventDefault(), void readFile(at.file, text.split("\n").filter((l) => l.trim())))}>
              <textarea rows={6} value={text} onChange={(e) => (setText(e.target.value), draft.set(e.target.value))} aria-label="What the page says, line by line" aria-describedby="how" className="field w-full" spellCheck={false} autoCapitalize="off" autoCorrect="off" />
              <button className="button mt-3" disabled={text.trim().length < 3}>{at.problem === "own-text" ? "Read the page" : "Read it again"}</button>
            </form>
          )}
          <div className="mt-6 flex flex-wrap gap-3">
            <PhotoButton onFile={(f) => (at.problem === "own-text" ? askText(f) : void readFile(f, at.lines))} quiet={canType}>Use another photo</PhotoButton>
            {other && <button className="button button-quiet" onClick={() => void readFile(at.file, at.lines, true)}>{own ? "It is that text, read it anyway" : "These are the six lines, read it anyway"}</button>}
            {at.problem === "failed" && <button className="button button-quiet" onClick={() => void readFile(at.file, at.lines)}>Try again</button>}
            <button className="link px-3" onClick={stopReading}>Go back</button>
          </div>
        </div>
      ) : (
        <div className="max-w-xl md:col-start-2">
          <h1 className="text-title">{at.letters ? "Here are your letters" : "Reading your handwriting"}</h1>
          <p className="mt-2">{says}</p>
          <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-fine" role="progressbar" aria-label="Progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={from}>
            {/* It keeps moving inside a step, more and more slowly, so that a slow phone never looks stuck. */}
            <div className="h-full rounded-full bg-ink transition-[width] duration-[12s] ease-[cubic-bezier(.05,.5,.3,1)]" style={{ width: `${to}%` }} />
          </div>
          {at.letters ? <Found letters={at.letters} /> : (
            <>
              <p className="mt-4 text-small text-soft">This happens on your device. The photo is not sent anywhere.</p>
              <button className="link mt-4" onClick={stopReading}>Stop</button>
            </>
          )}
        </div>
      )}
    </section>
  );
}
/** The surest writing of every character, as the first thing to see of the font. */
function Found({ letters }: { letters: Letter[] }) {
  const best = new Map([...letters].sort((a, b) => a.sure - b.sure).map((l) => [l.ch, l])), place = (ch: string) => (BASIC.includes(ch) ? BASIC.indexOf(ch) : BASIC.length);
  return (
    <ul aria-hidden="true" className="mt-5 flex flex-wrap gap-1 text-ink">
      {[...best.values()].sort((a, b) => place(a.ch) - place(b.ch)).map((l) => <li key={l.id} className="h-14 w-10"><Glyph ink={l.ink} className="size-full" /></li>)}
    </ul>
  );
}
export const useReading = reading.use;
