"use client";

import { useState } from "react";
import { LABEL_CAPACITY, labelLines, labelOverflow, labelPages, labelsPdf, type LabelPaper } from "@/lib/labels";
import { hand, readyForCard } from "@/lib/studio/hand";
import { now, useStudio } from "@/lib/studio/store";
import { saveFile } from "./save";

function checkSize(ready: boolean, text: string, family: string) {
  if (!ready || typeof document === "undefined") return { index: -1, error: "" };
  try { return { index: labelOverflow(labelLines(text), family), error: "" }; }
  catch { return { index: -1, error: "Couldn’t check the label size. Try downloading again." }; }
}

/** An isolated PDF keeps labels independent of the ordinary paper print view. */
export function Labels() {
  const [open, setOpen] = useState(false);
  return <details className="no-print border-t border-rule px-4 py-2 text-small sm:px-6" onToggle={e => setOpen(e.currentTarget.open)}>
    <summary className="link cursor-pointer font-bold">Print labels</summary>
    {open && <LabelSheet />}
  </details>;
}

// Avoid measuring long documents while someone is just typing on the paper.
function LabelSheet() {
  const work = useStudio(s => s.work), font = hand.use();
  const [paper, setPaper] = useState<LabelPaper>("a4"), [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ text: string; family: string; message: string }>();
  const text = work?.text ?? "", count = labelLines(text).length, pages = labelPages(count);
  const ready = !!work && readyForCard(font, work.project.id);
  const missing = ready ? [...new Set(labelLines(text).join(""))].filter(c => c !== " " && !font.made.includes(c)) : [];
  const checked = checkSize(ready, text, font.family);
  const tooLong = checked.index, status = result?.text === text && result.family === font.family ? result.message : "";

  async function download() {
    if (!work || !ready || busy || missing.length) return;
    setBusy(true); setResult(undefined);
    const snapshot = work, generation = font.generation, family = font.family;
    const report = (message: string) => setResult({ text, family, message });
    try {
      const file = await labelsPdf(text, family, paper), live = hand.get(), current = now().work;
      if (current?.project !== snapshot.project || current.text !== text || !readyForCard(live, snapshot.project.id) || live.generation !== generation || live.family !== family) {
        report("Your text or font changed. Download the labels again."); return;
      }
      saveFile(file, file.name, file.type);
      report("Save requested. Print at actual size or 100%, then cut on the lines.");
    } catch (error) { report(error instanceof Error ? error.message : "Couldn’t prepare labels. Try again."); }
    finally { setBusy(false); }
  }

  return <div className="mt-3 flex max-w-xl flex-col gap-3 pb-2">
      <p>Each non-empty line on your paper becomes one label. Use these for jars, gifts or a thank-you tucked into a parcel.</p>
      <label className="flex flex-wrap items-center gap-2">Sheet size <select aria-label="Label paper size" className="field h-11 py-0" value={paper} disabled={busy} onChange={e => setPaper(e.target.value as LabelPaper)}>
        <option value="a4">A4</option><option value="letter">US Letter</option>
      </select></label>
      <p aria-live="polite">{count} {count === 1 ? "label" : "labels"} · {pages} {pages === 1 ? "page" : "pages"}. Each label is 90 × 35 mm, with {LABEL_CAPACITY} per sheet.</p>
      {count > LABEL_CAPACITY && <p>The remaining labels continue on {pages - 1} more {pages === 2 ? "sheet" : "sheets"}.</p>}
      {tooLong >= 0 && <p role="alert" className="text-bad">Label {tooLong + 1} is too long. Shorten that line on the paper.</p>}
      {!!missing.length && <p role="alert" className="text-bad">Some characters are missing from your font. Replace these on the paper or add them to your font. {missing.slice(0, 8).map(c => /[\p{C}\p{M}]/u.test(c) ? `U+${c.codePointAt(0)!.toString(16).toUpperCase()}` : c).join(" ")}{missing.length > 8 ? " …" : ""}</p>}
      {checked.error && <p role="alert">{checked.error}</p>}
      <p className="text-soft">Use plain paper and print at 100%. Cut along the light lines. Check one sheet before printing more. This layout is for cutting by hand.</p>
      <div><button className="button button-quiet" disabled={!count || !ready || busy || tooLong >= 0 || !!missing.length} onClick={() => void download()}>{busy ? "Preparing labels…" : "Download labels PDF"}</button></div>
      {!ready && <p role="status">{font.broken ? "Your handwriting could not load. Try again from your font." : "Preparing your handwriting…"}</p>}
      {status && <p role="status">{status}</p>}
    </div>;
}
