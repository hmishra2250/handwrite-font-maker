"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { CARDS, clearDesign } from "@/lib/cards/options";
import { plural } from "@/lib/studio/cells";
import { readFile } from "@/lib/studio/reading";
import { deleted, fetchWork, forget, hear, isLoose, keep, shelf, tell, unread } from "@/lib/studio/shelf";
import { openWork, type Work } from "@/lib/studio/store";
import type { Letter } from "@/lib/types";
import { Glyph, once } from "./bits";
import { useDrop, useOurFiles } from "./PhotoInput";
import { isOurs, restore as openBackup } from "./save";
import { Steps } from "./Steps";

/** The start of a new font: the lines to copy, the photo button, other ways in, and the fonts already kept in this browser. */
export function Start({ onWrite, onOpen = openWork, card }: { onWrite: () => void; onOpen?: (work: Work, card?: boolean) => void; /** What to say about the card that was chosen on the home page. */ card?: string }) {
  const [saved, setSaved] = useState<Work[]>([]), [shut, setShut] = useState(false), [wrong, setWrong] = useState(""), [opening, setOpening] = useState(false);
  const file = useRef<HTMLInputElement>(null), accept = useOurFiles();
  async function restore(f: File) {
    setWrong("");
    setOpening(true);
    setWrong(await openBackup(f));
    setOpening(false);
  }
  const over = useDrop((f) => void (isOurs(f) ? restore(f) : readFile(f)), !opening);
  // Deleted ones stay in the list, to be brought back, until the page is closed.
  const refresh = useCallback(() => shelf().then((all) => {
    for (const w of all) deleted.delete(w.project.id);
    setShut(unread);
    setSaved([...all, ...deleted.values()].sort((a, b) => b.changed - a.changed));
  }), []);
  useEffect(() => {
    void refresh();
    // Another tab may have made, changed or deleted one in the meantime.
    const back = () => void (document.hidden || refresh()), stop = hear(back);
    document.addEventListener("visibilitychange", back);
    window.addEventListener("pageshow", back);
    return () => (stop(), document.removeEventListener("visibilitychange", back), window.removeEventListener("pageshow", back));
  }, [refresh]);
  /** The list knows the fonts without their pages, and perhaps not as they are now. */
  const open = async (w: Work, card?: boolean) => {
    const whole = await fetchWork(w.project.id);
    if (whole) onOpen(whole, card);
    else void refresh();
  };
  return (
    <main className="mx-auto max-w-5xl px-4 py-8 sm:px-8 md:py-12">
      {over && <div className="pointer-events-none fixed inset-3 z-20 grid place-items-center rounded-control border-4 border-dashed border-ink bg-paper/90 text-title">Drop your photo here</div>}
      {card && <p className="mb-6 rounded-control bg-wash p-4">{saved.length ? `Choose a saved handwriting or make one below, then ${card} opens.` : `First make your handwriting from a photo, then ${card} opens.`}</p>}
      <section className="mb-8">
        <div className="flex flex-wrap items-center justify-between gap-x-5">
          <h2 className="text-title">Saved fonts</h2>
          <button className="link" disabled={opening} onClick={() => file.current?.click()}>{opening ? "Opening…" : "Open a backup"}</button>
        </div>
        {wrong && <p className="text-bad" role="alert">{wrong}</p>}
        {shut && <p role="status" className="my-2 rounded-control bg-mark/45 p-3">This browser did not open its storage, so fonts you saved here cannot be shown. Reload the page, or open a backup.</p>}
        {(!card || saved.length > 0) && <p className="text-small text-soft">{saved.length ? "Choose a font to use it again." : "Fonts you make are saved in this browser."} On a different device? Open your .handwriting file.</p>}
        {saved.length > 0 && (
          <ul className="mt-3 divide-y divide-fine border-y border-fine">
            {saved.map((w) => <Kept key={w.project.id} work={w} onOpen={(w, card) => void open(w, card)} />)}
          </ul>
        )}
      </section>
      <h1 tabIndex={-1} className="text-large outline-none">{saved.length ? "Make another font" : "Make your font"}</h1>
      <Steps onWrite={onWrite} />
      <input ref={file} type="file" hidden accept={accept} onChange={e => {
        const picked = e.target.files?.[0];
        e.target.value = "";
        if (picked) void restore(picked);
      }} />
    </main>
  );
}
/** A few letters of a font as they were written, the surest writing of each, to know it by. */
function Look({ letters }: { letters: Letter[] }) {
  const best = new Map([...letters].filter((l) => l.source !== "suggested").sort((a, b) => a.sure - b.sure).map((l) => [l.ch, l])), some = [...new Set([..."Love", ...best.keys()])].flatMap((ch) => best.get(ch) ?? []).slice(0, 4);
  return <span aria-hidden="true" className="flex shrink-0 text-ink">{some.map((l) => <Glyph key={l.id} ink={l.ink} tweak={l.tweak} className="-mr-1.5 h-11 w-8" />)}</span>;
}
/** One font of the list. A deleted one is gone from the browser at once, but can be put back as long as the page is open. */
function Kept({ work, onOpen }: { work: Work; onOpen: (work: Work, card?: boolean) => void }) {
  const { id, name: given, letters } = work.project, name = given || "Font without a name", [touched, setTouched] = useState<"gone" | "back">(), gone = deleted.has(id);
  const drop = async () => {
    const whole = await fetchWork(id) ?? work, ok = await forget(id);
    if (ok) (deleted.set(id, whole), clearDesign(id));
    setTouched(ok ? "gone" : "back");
  }, back = () => void keep(deleted.get(id) ?? work).then(() => (deleted.delete(id), tell(id), setTouched("back")));
  return (
    <li className="flex min-h-15 flex-wrap items-center justify-between gap-x-6 py-2">
      {gone
        ? <span id={`gone-${id}`} className="min-w-0 wrap-anywhere">{name} is deleted.</span>
        : <button autoFocus={touched === "back"} className="link flex min-w-0 items-center gap-4 text-left text-lead" onClick={() => onOpen(work)}><Look letters={letters} /><span className="min-w-0 wrap-anywhere">{name}</span></button>}
      <span className="flex w-full flex-wrap items-center gap-x-6 text-soft sm:w-auto">
        {!gone && isLoose(id) && <span className="text-bad">Only in this tab. Open to save a backup.</span>}
        {!gone && CARDS && <button className="link" aria-label={`Write a note with ${name}`} onClick={() => onOpen(work, true)}>Write a note</button>}
        {!gone && <span className="text-small max-sm:order-first max-sm:w-full">{plural(new Set(letters.map((l) => l.ch)).size, "character")} by hand · {new Date(work.changed).toLocaleDateString(undefined, { day: "numeric", month: "long" })}</span>}
        {gone
          ? <button key="back" autoFocus={touched === "gone"} aria-describedby={`gone-${id}`} className="link ml-auto" onClick={once(back)}>Bring it back</button>
          : <button key="delete" aria-label={`Delete ${name}`} className="link ml-auto" onClick={once(() => void drop())}>Delete</button>}
      </span>
    </li>
  );
}
