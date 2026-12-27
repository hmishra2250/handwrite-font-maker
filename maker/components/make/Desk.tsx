"use client";

import { useEffect, useRef, useState } from "react";
import Link from "@/components/site/Link";
import { doubtful } from "@/lib/studio/cells";
import { hand } from "@/lib/studio/hand";
import { readFile } from "@/lib/studio/reading";
import { openWork, rename, undo, useStudio } from "@/lib/studio/store";
import { Adjust } from "./Adjust";
import { Download } from "./Download";
import { Letters } from "./Letters";
import { Paper } from "./Paper";
import { useDrop } from "./PhotoInput";
import { openFile, saveWork } from "./save";

const TABS = { letters: "Letters", adjust: "Adjust", download: "Download" } as const;
type Tab = keyof typeof TABS;

/** The finished font: type with it on the left, change it on the right. */
export function Desk({ onWrite, onCard, cardOpen = false }: { onWrite: (chars: string[]) => void; onCard?: () => void; cardOpen?: boolean }) {
  const name = useStudio((s) => s.work!.project.name), saved = useStudio((s) => s.saved), canUndo = useStudio((s) => s.canUndo), work = useStudio((s) => s.work)!, { used } = hand.use(), [tab, setTab] = useState<Tab>("letters"), tabs = useRef<HTMLDivElement>(null), panel = useRef<HTMLDivElement>(null), title = useRef<HTMLHeadingElement>(null);
  const check = work.project.letters.filter((l) => used[l.ch]?.[0] === l.id && doubtful(l, work.seen)).length;
  useDrop((f) => void (f.name.endsWith(".handwriting") ? openFile(f) : readFile(f)), !cardOpen);
  // Tells people who cannot see the page that the photo has become a font.
  useEffect(() => title.current!.focus({ preventScroll: true }), []);
  useEffect(() => {
    if (saved !== "not-saved") return;
    const ask = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", ask);
    return () => window.removeEventListener("beforeunload", ask);
  }, [saved]);
  useEffect(() => {
    // A phone that has scrolled far down in one part starts the next one at its top.
    if (panel.current!.getBoundingClientRect().top < tabs.current!.getBoundingClientRect().bottom - 1) panel.current!.scrollIntoView();
  }, [tab]);
  useEffect(() => {
    if (cardOpen) return;
    // Text boxes have an undo of their own.
    const key = (e: KeyboardEvent) => e.key?.toLowerCase() === "z" && (e.metaKey || e.ctrlKey) && !e.shiftKey && !e.defaultPrevented && !document.querySelector("dialog[open]") && !(e.target as Element).matches("textarea, input:not([type=range], [type=checkbox], [type=radio])") && (e.preventDefault(), undo());
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [cardOpen]);
  const turn = (e: React.KeyboardEvent) => {
    const all = Object.keys(TABS) as Tab[], by = { ArrowRight: 1, ArrowLeft: 2 }[e.key];
    if (!by) return;
    const next = all[(all.findIndex((t) => `tab-${t}` === (e.target as Element).id) + by) % 3];
    setTab(next);
    document.getElementById(`tab-${next}`)!.focus();
  };
  return (
    <div inert={cardOpen} aria-hidden={cardOpen || undefined} className={`desk flex min-h-svh flex-col lg:h-svh print:min-h-0 ${cardOpen ? "no-print" : ""}`}>
      <h1 ref={title} tabIndex={-1} className="no-print sr-only">Your font is ready to type with</h1>
      <header className="no-print flex items-center gap-3 border-b border-rule bg-paper px-4 py-2 sm:gap-6 sm:px-6">
        <button className="link shrink-0" onClick={() => openWork(null)}>All fonts</button>
        <input value={name} onChange={(e) => rename(e.target.value)} aria-label="Name of the font" placeholder="Name of the font" maxLength={60} className="min-h-11 min-w-0 flex-1 rounded-[6px] bg-transparent px-2 py-1 text-lead font-bold hover:bg-wash focus:bg-wash" />
        <span role="status" className="text-small text-soft max-sm:sr-only">{saved === "saved" ? "Saved in this browser" : saved === "saving" ? "Saving" : ""}</span>
        <button className="link shrink-0 disabled:text-soft disabled:no-underline" disabled={!canUndo} onClick={undo}>Undo</button>
        <button className={`button shrink-0 max-lg:hidden ${tab === "download" ? "invisible" : ""}`} onClick={() => (setTab("download"), setTimeout(() => document.getElementById("font-name")?.focus()))}>Download font</button>
      </header>
      {saved === "not-saved" && <p role="alert" className="no-print border-b border-rule bg-mark/45 px-4 py-1 sm:px-6">This browser could not save your font. <button className="link" onClick={() => void saveWork()}>Save your work as a file</button> before you close this page.</p>}
      <div className="min-h-0 flex-1 lg:grid lg:grid-cols-[minmax(0,1fr)_28rem] print:block">
        <div className="max-lg:contents lg:flex lg:min-h-0 lg:flex-col print:block">
          {onCard && <div className="no-print border-b border-rule px-4 py-2 sm:px-6"><button id="make-card" className="link" onClick={onCard}>Make a card</button><span className="ml-3 text-small text-soft">A note in your own handwriting</span></div>}
          <Paper onWrite={onWrite} cardOpen={cardOpen} />
        </div>
        <aside aria-label="Change your font" className="no-print flex min-h-0 flex-col border-rule bg-paper lg:border-l">
          <div ref={tabs} role="tablist" aria-label="Change your font" onKeyDown={turn} className="grid grid-cols-3 border-b border-rule bg-paper max-lg:sticky max-lg:top-[36svh] max-lg:z-10 max-lg:border-t">
            {(Object.keys(TABS) as Tab[]).map((t) => (
              <button key={t} role="tab" id={`tab-${t}`} aria-selected={tab === t} aria-controls="panel" onClick={() => setTab(t)} className={`min-h-12 font-bold ${tab === t ? "text-ink shadow-[inset_0_-3px_0_var(--color-ink)]" : `text-soft hover:text-ink ${t === "download" ? "max-lg:bg-ink max-lg:text-paper max-lg:hover:text-paper" : ""}`}`}>
                {TABS[t]}{t === "letters" && check > 0 && <span className="ml-2 rounded-full bg-mark px-2 text-small text-ink-deep">{check}<span className="sr-only"> to check</span></span>}
              </button>
            ))}
          </div>
          <div key={tab} ref={panel} role="tabpanel" id="panel" aria-labelledby={`tab-${tab}`} className="min-h-0 flex-1 scroll-mt-[calc(36svh+3rem)] overflow-y-auto px-4 py-6 sm:px-6">
            {tab === "letters" ? <Letters onWrite={onWrite} /> : tab === "adjust" ? <Adjust /> : <Download />}
          </div>
        </aside>
      </div>
      <Link href="/" className="no-print sr-only focus:not-sr-only focus:px-6">Home page</Link>
    </div>
  );
}
