"use client";

import { useMemo, useRef, useState } from "react";
import { cellsOf, listed, type Cell } from "@/lib/studio/cells";
import { BASIC, called } from "@/lib/studio/chars";
import { hand } from "@/lib/studio/hand";
import { askText, outcome, readFile } from "@/lib/studio/reading";
import { approve, useStudio } from "@/lib/studio/store";
import { Glyph, once } from "./bits";
import { LetterCard } from "./LetterCard";
import { PhotoButton } from "./PhotoInput";

const LOOK: Record<Cell["state"], string> = { good: "bg-paper text-ink", check: "bg-paper text-ink", "made-up": "bg-wash text-soft", none: "bg-paper text-soft" };
const SAYS: Record<Cell["state"], string> = { good: "", check: ", please check", "made-up": ", made up in your style", none: ", not in your font" };
const GRID = "grid grid-cols-[repeat(auto-fill,minmax(3.25rem,1fr))] gap-1.5", CELL = "grid w-full place-items-center rounded-[6px] shadow-[inset_0_0_0_1px_var(--color-rule)] hover:shadow-[inset_0_0_0_2px_var(--color-ink)]";

/** One question about all letters we are not sure of, and below it every character of the font. A tap opens any of them. */
export function Letters({ onWrite }: { onWrite: (chars: string[]) => void }) {
  const work = useStudio((s) => s.work)!, h = hand.use(), last = outcome.use(), good = useRef<HTMLParagraphElement>(null), [open, setOpen] = useState<{ ch: string; /** What "Next" goes through. */ among: string[] } | null>(null);
  const groups = useMemo(() => cellsOf(work, h), [work, h]), cells = groups.flatMap((g) => g.cells), check = cells.filter((c) => c.state === "check"), madeUp = cells.filter((c) => c.state === "made-up" && BASIC.includes(c.ch)), none = cells.filter((c) => c.state === "none");
  const here = last?.work === work.project.id ? last : null, unread = [...madeUp, ...none].filter((c) => here?.missing.includes(c.ch)), hard = !!here && unread.length + check.length >= 12;
  const gaps = [...madeUp, ...none], one = check.length === 1, more = [...h.made].length - cells.length, names = (some: Cell[]) => (some.length > 12 ? `${some.length} characters` : listed(some.map((c) => c.ch)));
  const show = (ch: string, among: Cell[]) => setOpen({ ch, among: among.map((c) => c.ch) }), go = (by: number) => setOpen((o) => o && { ...o, ch: o.among[(o.among.indexOf(o.ch) + by + o.among.length) % o.among.length] });
  return (
    <div className="space-y-6">
      {here && (hard || here.advice.length > 0) && (
        <div className="border-l-4 border-margin pl-4">
          {hard && <p className="font-bold">Many letters were hard to read in this photo.</p>}
          <p>{hard && "Write the lines once more with plenty of space between them, so that no letter touches the line above or below. A new photo is added to this font and helps more than mending letter by letter. "}{here.advice.slice(0, hard ? 1 : 2).map((a) => ADVICE[a]).join(" ")}{!hard && " You can add a better photo at any time."}</p>
          {hard && <PhotoButton onFile={(f) => void readFile(f)} quiet className="mt-3">Add another photo</PhotoButton>}
        </div>
      )}
      {check.length > 0 ? (
        <section className="rounded-control bg-mark/45 p-4">
          <h3>{one ? "Is this letter right?" : `Are these ${check.length} letters right?`}</h3>
          <p>{one ? "We are not sure about it. If it looks wrong, tap it." : "We are not sure about them. Tap any that looks wrong."}</p>
          <ul className={`mt-3 ${GRID}`}>
            {check.map((c) => (
              <li key={c.ch}>
                <button onClick={once(() => show(c.ch, check))} aria-label={`${called(c.ch)}${SAYS.check}`} className={`${CELL} gap-1 bg-paper py-1 text-ink`}>
                  <Glyph ink={c.letter!.ink} tweak={c.letter!.tweak} className="h-14 w-full" />
                  <span className="text-small leading-none text-soft">{c.ch}</span>
                </button>
              </li>
            ))}
          </ul>
          <button className="button mt-4" onClick={() => (approve(check.map((c) => c.letter!.id)), setTimeout(() => good.current?.focus()))}>{one ? "Yes, it is right" : "Yes, they are right"}</button>
        </section>
      ) : work.pages.length > 0 && <p ref={good} tabIndex={-1} className="outline-none"><strong>Your letters look good.</strong> Tap any of them to change it. <span className="sm:hidden">Your font is saved in this browser.</span></p>}
      {gaps.length > 0 && (
        <div>
          <p>{unread.length === gaps.length ? `We could not read ${names(gaps)} in your photo` : `${names(gaps)} ${gaps.length === 1 ? "is" : "are"} still missing`}{work.project.settings.fill && madeUp.length > 0 && `, so we made ${gaps.length === 1 ? "it" : "them"} up in your style${none.length ? `, except ${names(none)}` : ""}`}.</p>
          <button className="link" onClick={() => onWrite(gaps.map((c) => c.ch))}>Write {gaps.length === 1 ? "it" : "them"} yourself</button>
        </div>
      )}
      {groups.map((g) => (
        <section key={g.name}>
          <h3 className="text-small text-soft">{g.name}</h3>
          <ul className={`mt-1 ${GRID}`}>
            {g.cells.map((c) => (
              <li key={c.ch}>
                <button onClick={once(() => show(c.ch, cells))} aria-label={`${called(c.ch)}${SAYS[c.state]}`} className={`${CELL} h-16 pb-1 ${LOOK[c.state]}`}><Face cell={c} family={h.family} /></button>
              </li>
            ))}
          </ul>
        </section>
      ))}
      {more > 50 && <p className="text-soft">Accents such as é, ü, ñ and ş are made from your letters, together with quotes, dashes, currency signs and fractions: {more} more characters in all.</p>}
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
        <PhotoButton onFile={(f) => void readFile(f)} quiet>Add another photo</PhotoButton>
        <PhotoButton link onFile={askText}>Add a page that says something else</PhotoButton>
      </div>
      {open && <LetterCard ch={open.ch} onClose={() => setOpen(null)} onGo={go} />}
    </div>
  );
}

/** A character in the person's font, or as it stands on their page while the font is still being made. */
function Face({ cell: { ch, state, letter }, family }: { cell: Cell; family: string }) {
  if (family && state !== "none") return <span className="text-[2rem] leading-[3rem]" style={{ fontFamily: `"${family}"` }}>{ch}</span>;
  return letter ? <Glyph ink={letter.ink} className="h-9 w-full" /> : <span className="text-lead opacity-60">{ch}</span>;
}

const ADVICE = {
  blurry: "The photo is a little blurry. Hold the phone still or rest your elbows on the table.", small: "The writing is small in the photo. Go closer, so that the writing fills the picture.", faint: "The writing is faint. A darker pen gives smoother letters.",
  "cut-off": "Some letters are cut off at the edge of the photo.", crowded: "Many letters touch their neighbours. A little more space between them helps.",
};
