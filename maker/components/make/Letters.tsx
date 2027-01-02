"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Link from "@/components/site/Link";
import type { Advice, Page } from "@/lib/studio/ask";
import { cellsOf, listed, plural, type Cell } from "@/lib/studio/cells";
import { BASIC, called } from "@/lib/studio/chars";
import { hand } from "@/lib/studio/hand";
import { askText, outcome, readFile } from "@/lib/studio/reading";
import { approve, bringBack, leaveOut, useStudio } from "@/lib/studio/store";
import { Glyph, once } from "./bits";
import { LetterCard } from "./LetterCard";
import { PhotoButton } from "./PhotoInput";

const LOOK: Record<Cell["state"], string> = { good: "bg-paper text-ink", check: "bg-paper text-ink", "made-up": "bg-wash text-soft", none: "bg-paper text-soft" };
const SAYS: Record<Cell["state"], string> = { good: "", check: ", please check", "made-up": ", made up in your style", none: ", not in your font" };
const GRID = "grid grid-cols-[repeat(auto-fill,minmax(3.25rem,1fr))] gap-1.5", CELL = "grid w-full place-items-center rounded-[6px] shadow-[inset_0_0_0_1px_var(--color-rule)] hover:shadow-[inset_0_0_0_2px_var(--color-ink)]";

/** One question about all letters we are not sure of, and below it every character of the font. A tap opens any of them. */
export function Letters({ onWrite }: { onWrite: (chars: string[]) => void }) {
  const work = useStudio((s) => s.work)!, saved = useStudio((s) => s.saved), h = hand.use(), last = outcome.use(), good = useRef<HTMLParagraphElement>(null), asked = useRef<HTMLElement>(null), [open, setOpen] = useState<{ ch: string; /** What "Next" goes through. */ among: string[] } | null>(null);
  const groups = useMemo(() => cellsOf(work, h), [work, h]), cells = groups.flatMap((g) => g.cells), check = cells.filter((c) => c.state === "check"), madeUp = cells.filter((c) => c.state === "made-up" && BASIC.includes(c.ch)), none = cells.filter((c) => c.state === "none");
  const here = last?.work === work.project.id && work.pages.some((p) => p.id === last.page) ? last : null, advice = (here?.advice ?? []).filter((a) => !here?.own || (a !== "faint" && a !== "crowded")), unread = [...madeUp, ...none].filter((c) => here?.missing.includes(c.ch)), hard = !!here && unread.length + check.length >= 12, rewrite = hard && !here.own;
  const gaps = [...madeUp, ...none], one = check.length === 1, more = [...h.made].length - cells.length, names = (some: Cell[]) => (some.length > 12 ? `${some.length} characters` : listed(some.map((c) => c.ch)));
  const show = (ch: string, among: Cell[]) => setOpen({ ch, among: among.map((c) => c.ch) }), go = (by: number) => setOpen((o) => o && { ...o, ch: o.among[(o.among.indexOf(o.ch) + by + o.among.length) % o.among.length] });
  const close = () => {
    setOpen(null);
    // The letter that was opened may be gone from the question above. Then its neighbour is next, or the word that all is well.
    setTimeout(() => { if (document.activeElement === document.body) (asked.current?.querySelector("button") ?? good.current)?.focus(); });
  };
  return (
    <div className="space-y-6">
      {here && (hard || advice.length > 0) && (
        <div className="border-l-4 border-margin pl-4">
          {hard && <p className="font-bold">Many letters were hard to read in this photo.</p>}
          <p>{rewrite && "Write the lines once more with plenty of space between them, so that no letter touches the line above or below. A new photo is added to this font and helps more than mending letter by letter. "}{hard && here.own && "Another page by the same person helps most, or the same page with more of its lines typed. "}{advice.slice(0, hard ? 1 : 2).map((a) => <span key={a}>{ADVICE[a]} </span>)}{!hard && advice.some((a) => a !== "one-of-many") && "You can add a better photo at any time."}</p>
          {hard && <PhotoButton onFile={(f) => void (here.own ? askText(f) : readFile(f))} quiet className="mt-3">{here.own ? "Add another page" : "Add another photo"}</PhotoButton>}
        </div>
      )}
      {check.length > 0 ? (
        <section ref={asked} className="rounded-control bg-mark/45 p-4">
          <h2>{one ? "Is this letter right?" : `Are these ${check.length} letters right?`}</h2>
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
      ) : work.pages.length > 0 && <p ref={good} tabIndex={-1} className="outline-none">{!hard && !advice.length && <strong>Your letters look good. </strong>}Tap any letter to change it.{saved === "saved" && <span className="sm:hidden"> Your font is saved in this browser.</span>}</p>}
      {gaps.length > 0 && (
        <div>
          {none.length > madeUp.length
            ? <p>{names(none)} {none.length === 1 ? "is" : "are"} not in your font{work.project.settings.fill && madeUp.length > 0 && `. We made ${names(madeUp)} up in your style`}.</p>
            : <p>{here ? `We did not find ${names(gaps)} in your photo` : `${names(gaps)} ${gaps.length === 1 ? "is" : "are"} still missing`}{work.project.settings.fill && madeUp.length > 0 && `, so we made ${gaps.length === 1 ? "it" : "them"} up in your style${none.length ? `, except ${names(none)}` : ""}`}.</p>}
          <button className="link" onClick={() => onWrite(gaps.map((c) => c.ch))}>Write {gaps.length === 1 ? "it" : "them"} yourself</button>
        </div>
      )}
      {groups.map((g) => (
        <section key={g.name}>
          <h2 className="text-small text-soft">{g.name}</h2>
          <ul className={`mt-1 ${GRID}`}>
            {g.cells.map((c) => (
              <li key={c.ch}>
                <button onClick={once(() => show(c.ch, cells))} aria-label={`${called(c.ch)}${SAYS[c.state]}`} className={`${CELL} h-16 pb-1 ${LOOK[c.state]}`}><Face cell={c} family={h.family} /></button>
              </li>
            ))}
          </ul>
        </section>
      ))}
      {more > 50 && <p className="text-soft">Accents such as é, ü, ñ and ş are made from your letters. Quotes, dashes, currency signs and fractions are made to match. That is {more} more characters in all.</p>}
      {work.pages.length > 1 && <Pages pages={work.pages} />}
      {!work.example && <div>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
          <PhotoButton onFile={(f) => void readFile(f)} quiet>Add another photo</PhotoButton>
          <PhotoButton link onFile={askText}>Add a page that says something else</PhotoButton>
        </div>
        <p className="mt-2 text-small text-soft">The six lines again, or page 2 of the printed sheet. Use the same pen as before.</p>
      </div>}
      {open && <LetterCard ch={open.ch} onClose={close} onGo={go} />}
    </div>
  );
}

/** A character in the person's font, or as it stands on their page while the font is still being made. */
function Face({ cell: { ch, state, letter }, family }: { cell: Cell; family: string }) {
  if (family && state !== "none") return <span className="text-[2rem] leading-[3rem]" style={{ fontFamily: `"${family}"` }}>{ch}</span>;
  return letter ? <Glyph ink={letter.ink} className="h-9 w-full" /> : <span className="text-lead opacity-60">{ch}</span>;
}

/** The pages the letters come from. One that turned out badly can be left out as a whole. */
function Pages({ pages }: { pages: Page[] }) {
  const { letters, off = [] } = useStudio((s) => s.work!.project);
  return (
    <section>
      <h2 className="text-small text-soft">Your pages</h2>
      <ul className="mt-1 divide-y divide-fine border-y border-fine">
        {pages.map((p, i) => {
          const ids = letters.filter((l) => l.from?.page === p.id).map((l) => l.id), used = ids.filter((id) => !off.includes(id)).length;
          return (
            <li key={p.id} className="flex items-center gap-4 py-2">
              <Scan page={p} className={used ? "" : "opacity-40"} />
              <span className="min-w-0 flex-1">Page {i + 1}<span className="block text-small text-soft">{used ? plural(used, "letter") : "Left out"}</span></span>
              {ids.length > 0 && <button className="link" aria-label={`${used ? "Leave out" : "Use"} page ${i + 1}`} onClick={once(() => (used ? leaveOut(ids) : bringBack(ids)))}>{used ? "Leave it out" : "Use it again"}</button>}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
function Scan({ page, className }: { page: Page; className: string }) {
  const img = useRef<HTMLImageElement>(null);
  useEffect(() => {
    const url = URL.createObjectURL(page.scan);
    img.current!.src = url;
    return () => URL.revokeObjectURL(url);
  }, [page.scan]);
  // eslint-disable-next-line @next/next/no-img-element
  return <img ref={img} alt="" className={`h-14 w-20 shrink-0 rounded-sheet bg-paper object-cover object-left-top shadow-[inset_0_0_0_1px_var(--color-rule)] ${className}`} />;
}

const ADVICE: Record<Advice, ReactNode> = {
  blurry: "The photo is a little blurry. Hold the phone still or rest your elbows on the table.", small: "The writing is small in the photo. Go closer, so that the writing fills the picture.", faint: "The writing is faint. A darker pen gives smoother letters.",
  "cut-off": "Some letters are cut off at the edge of the photo.", crowded: <>Many small letters touch their neighbours. Look through them once. If you join your letters, write them one by one on the <Link href="/sheet/">printed sheet</Link>.</>,
  "dark-sheet": "The sheet is dark in this photo, and some strokes came out broken. Take it again in brighter light.", "one-of-many": "This file has several pages, and we read one of them. Add the others as single pictures.",
};
