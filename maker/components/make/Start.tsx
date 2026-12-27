"use client";

import { useEffect, useState } from "react";
import { CARDS, clearDesign } from "@/lib/cards/options";
import { plural } from "@/lib/studio/cells";
import { readFile } from "@/lib/studio/reading";
import { deleted, forget, keep, shelf } from "@/lib/studio/shelf";
import { openWork, type Work } from "@/lib/studio/store";
import type { Letter } from "@/lib/types";
import { Glyph, once } from "./bits";
import { useDrop } from "./PhotoInput";
import { openFile } from "./save";
import { Steps } from "./Steps";

/** The start of a new font: the lines to copy, the photo button, other ways in, and the fonts already kept in this browser. */
export function Start({ onWrite, onOpen = openWork, cardIntent = false }: { onWrite: () => void; onOpen?: (work: Work, card?: boolean) => void; cardIntent?: boolean }) {
  const [saved, setSaved] = useState<Work[]>([]), over = useDrop((f) => void (f.name.endsWith(".handwriting") ? openFile(f) : readFile(f)));
  // Deleted ones stay in the list, to be brought back, until the page is closed.
  useEffect(() => void shelf().then((all) => setSaved([...all, ...deleted.values()].sort((a, b) => b.changed - a.changed))), []);
  return (
    <main className="mx-auto max-w-5xl px-4 py-8 sm:px-8 md:py-12">
      {over && <div className="pointer-events-none fixed inset-3 z-20 grid place-items-center rounded-control border-4 border-dashed border-ink bg-paper/90 text-title">Drop your photo here</div>}
      {cardIntent && <p className="mb-6 rounded-control bg-wash p-4">Choose a saved handwriting or make one below.</p>}
      {saved.length > 0 && (
        <section className="mb-12">
          <h2 className="text-title">Your fonts in this browser</h2>
          <ul className="mt-3 divide-y divide-fine border-y border-fine">
            {saved.map((w) => <Kept key={w.project.id} work={w} onOpen={onOpen} />)}
          </ul>
        </section>
      )}
      <h1 className="text-large">{saved.length ? "Make another font" : "Make your font"}</h1>
      <Steps onWrite={onWrite} />
    </main>
  );
}
/** A few letters of a font as they were written, the surest writing of each, to know it by. */
function Look({ letters }: { letters: Letter[] }) {
  const best = new Map([...letters].filter((l) => l.source !== "suggested").sort((a, b) => a.sure - b.sure).map((l) => [l.ch, l])), some = [...new Set([..."Handwritg", ...best.keys()])].flatMap((ch) => best.get(ch) ?? []).slice(0, 7);
  return <span aria-hidden="true" className="flex shrink-0 text-ink">{some.map((l) => <Glyph key={l.id} ink={l.ink} tweak={l.tweak} className="-mr-1.5 h-11 w-8" />)}</span>;
}
/** One font of the list. A deleted one is gone from the browser at once, but can be put back as long as the page is open. */
function Kept({ work, onOpen }: { work: Work; onOpen: (work: Work, card?: boolean) => void }) {
  const { id, name: given, letters } = work.project, name = given || "Font without a name", [gone, setGone] = useState<boolean | undefined>(deleted.has(id) || undefined);
  const drop = () => void forget(id).then((ok) => { if (ok) { deleted.set(id, work); clearDesign(id); } setGone(ok); }), back = () => void (deleted.delete(id), keep(work).then(() => setGone(false)));
  return (
    <li className="flex min-h-15 flex-wrap items-center justify-between gap-x-6 py-2">
      {gone
        ? <span id={`gone-${id}`} className="min-w-0 wrap-anywhere">{name} is deleted.</span>
        : <span className="flex min-w-0 items-center gap-4"><Look letters={letters} /><button autoFocus={gone === false} className="link min-w-0 text-left text-lead wrap-anywhere" onClick={() => onOpen(work)}>{name}</button></span>}
      <span className="flex grow flex-wrap items-center gap-6 text-soft sm:grow-0">
        {!gone && CARDS && <button className="link" aria-label={`Write a note with ${name}`} onClick={() => onOpen(work, true)}>Write a note</button>}
        {!gone && `${plural(new Set(letters.map((l) => l.ch)).size, "character")} by hand, ${new Date(work.changed).toLocaleDateString(undefined, { day: "numeric", month: "long" })}`}
        {gone
          ? <button key="back" autoFocus aria-describedby={`gone-${id}`} className="link ml-auto" onClick={once(back)}>Bring it back</button>
          : <button key="delete" aria-label={`Delete ${name}`} className="link ml-auto" onClick={once(drop)}>Delete</button>}
      </span>
    </li>
  );
}
