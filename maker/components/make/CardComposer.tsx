"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { checkMessage, LIMIT } from "@/lib/cards/message";
import { LAYERS, CREDIT, designs, firstDesign, PHOTO, PRINT, rememberDesign, STORY, type Design, type Shape } from "@/lib/cards/options";
import { exportCardLayers } from "@/lib/cards/exports";
import { CardGallery } from "./CardGallery";
import { NAME, SITE } from "@/lib/site";
import { hand, readyForCard } from "@/lib/studio/hand";
import { HELLO, useStudio } from "@/lib/studio/store";
import { CardPhoto, useCardPhoto } from "./CardPhoto";
import { FontStatus } from "./FontBackup";
import { saveFile } from "./save";
import { useCardImage } from "./useCardImage";

function Copy({ text, label }: { text: string; label: string }) {
  const [status, setStatus] = useState<"done" | "manual">();
  async function copy() {
    try { await navigator.clipboard.writeText(text); setStatus("done"); }
    catch { setStatus("manual"); }
  }
  return <div>
    <button className="link" onClick={copy}>{label}</button>
    {status === "done" && <span role="status"> Copied</span>}
    {status === "manual" && <textarea className="field w-full px-2" aria-label="Select and copy" readOnly onFocus={e => e.target.select()} value={text} />}
  </div>;
}

function canShare(file?: File) {
  try { return !!file && !!navigator.canShare?.({ files: [file] }); }
  catch { return false; }
}

type Props = { initialDesign?: Design; onClose: () => void; backRequest: number };
export function CardComposer({ initialDesign, onClose, backRequest }: Props) {
  const { project, text } = useStudio(s => s.work!);
  const font = hand.use(), ready = readyForCard(font, project.id);
  const dialog = useRef<HTMLDialogElement>(null), confirm = useRef<HTMLDialogElement>(null);
  const lastSave = useRef(-Infinity);
  const field = useRef<HTMLTextAreaElement>(null), back = useRef(backRequest);
  const [design, setDesign] = useState(() => initialDesign ?? firstDesign(project.id));
  const [shape, setShape] = useState<Shape>("post"), [words, setWords] = useState("");
  const [credit, setCredit] = useState(false), [composing, setComposing] = useState(false);
  const [prompt, setPrompt] = useState<"close" | "again">(), [working, setWorking] = useState(false);
  const [status, setStatus] = useState<{ file: File; message: string; done: boolean }>();
  const [dropHint, setDropHint] = useState(false);
  const source = useCardPhoto(), count = designs[design].photos;
  const photos = useMemo(() => source.photos.slice(0, count), [source.photos, count]);
  const missing = count - photos.filter(Boolean).length;
  const check = checkMessage(words, font.made, project);
  // Android keyboards send every word as a composition. The words are drawn all the same: only the complaint about a missing character waits.
  const wrong = font.broken ? "Your font couldn’t load. Go back and try again." :
    !ready ? "Preparing your handwriting…" : check.error;
  const problem = composing ? "" : wrong;
  const unfinished = missing ? count === 1 ? "Choose a photo to finish the card." : `Add ${missing} more to finish your collage.` : "";
  const drawable = !wrong, valid = drawable && !unfinished && !source.loading;
  const { preview, print, file, error, retry, isCurrent } = useCardImage({
    id: project.id, design, shape, message: check.message, photos, font, words: drawable, valid,
    credit: credit ? `Made with ${NAME}` : undefined,
  });
  const result = status?.file === file ? status : undefined;
  const dirty = !!(words || source.dirty);
  const confirmClose = () => dirty ? setPrompt("close") : onClose();

  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);
  useEffect(() => {
    if (!dirty) return;
    const leave = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", leave);
    return () => window.removeEventListener("beforeunload", leave);
  }, [dirty]);
  useEffect(() => {
    if (back.current === backRequest) return;
    back.current = backRequest;
    const active = confirm.current?.open ? confirm.current : dialog.current;
    active?.dispatchEvent(new Event("cancel", { cancelable: true }));
  }, [backRequest]);
  useEffect(() => {
    const el = confirm.current!;
    if (prompt) el.showModal();
    else el.close();
  }, [prompt]);

  function startAnother() {
    setWords("");
    setCredit(false);
    setDropHint(false);
    setStatus(undefined);
    setPrompt(undefined);
    source.remove();
    requestAnimationFrame(() => {
      if (count) dialog.current?.querySelector<HTMLInputElement>("[data-photo] input")?.focus();
      else field.current?.focus();
    });
  }
  async function send(share: boolean) {
    if (!file || working || !isCurrent()) return;
    setWorking(true);
    try {
      if (share) await navigator.share({ files: [file] });
      else saveFile(file, file.name, file.type);
      rememberDesign(project.id, design);
      setStatus({ file, done: true, message: share ? "Share sheet closed." : "Save requested. Check your downloads." });
    } catch (e) {
      if (!(e instanceof Error && e.name === "AbortError")) setStatus({ file, done: false,
        message: share ? "Couldn’t share. Save the image instead." : "Couldn’t save the image. Try again." });
    } finally { setWorking(false); }
  }
  async function saveParts(kind: "ink" | "pdf") {
    if (!file || working || !isCurrent()) return;
    setWorking(true);
    try {
      const part = await exportCardLayers({ design, shape, message: check.message, family: font.family, photos }, kind);
      if (!isCurrent()) return;
      saveFile(part, part.name, part.type);
      rememberDesign(project.id, design);
      setStatus({ file, done: true, message: "Save requested. Check your downloads." });
    } catch {
      if (isCurrent()) setStatus({ file, done: false, message: "Couldn’t prepare that file. Try saving the finished image." });
    } finally { setWorking(false); }
  }
  const printable = PRINT && !!file;
  return <>
    <dialog ref={dialog} className="card-editor no-print" aria-labelledby="card-title"
      onCancel={e => { e.preventDefault(); if (e.cancelable) confirmClose(); }}
      onClose={e => {
        // After Escape was pressed a few times the browser closes the card without asking. A draft is not lost that way.
        const el = e.currentTarget;
        if (e.target !== el || el.open || !el.isConnected) return;
        setPrompt(undefined);
        if (dirty) el.showModal(); else onClose();
      }}
      onDragOver={e => e.preventDefault()}
      onDrop={e => {
        e.preventDefault();
        const files = e.dataTransfer.files;
        if (!PHOTO || !files.length) return;
        if (!count || !(e.target as HTMLElement).closest("[data-photo]")) {
          setDropHint(true);
          return;
        }
        setDropHint(false);
        void source.choose(files, count);
      }}>
      <header className="flex items-center justify-between gap-3 border-b border-rule px-4 py-2 sm:px-8">
        <h1 id="card-title" className="text-lead font-bold sm:text-title">Make a card</h1>
        <button className="link" onClick={confirmClose}>Back to font</button>
      </header>
      <div className="card-workspace">
        <div className="card-preview ruled" data-photo={count ? "" : undefined}>
          <button type="button" aria-label="Edit your message" onClick={() => field.current?.focus()}>
            <canvas ref={preview} role="img" aria-label={`Card preview · ${designs[design].title}. ${drawable && !error ? check.message : ""}`} />
          </button>
        </div>
        <div className="card-controls">
          <FontStatus inCard />
          <CardGallery design={design} select={d => { setDesign(d); setDropHint(false); }} />
          {dropHint && <p className="text-small" role="status">{count ? "Drop photos on the preview or choose them below." : "Choose a photo design to add pictures."}</p>}
          {PHOTO && <CardPhoto source={source} count={count} />}
          <div>
            <div className="flex items-center justify-between">
              <label className="font-bold" htmlFor="card-message">Your message</label>
              <span className="text-small text-soft">{check.count} / {LIMIT}</span>
            </div>
            <textarea id="card-message" ref={field} rows={3} className="field mt-1 block w-full resize-y px-3 py-2 leading-6"
              value={words} placeholder={designs[design].example} onChange={e => setWords(e.target.value)}
              onCompositionStart={() => setComposing(true)} onCompositionEnd={() => setComposing(false)}
              aria-describedby="card-status" aria-invalid={!!words && !!(error || (ready && check.error))} />
            {!words.trim() && <div className="flex flex-wrap gap-x-5 text-small">
              <button className="link" onClick={() => setWords(designs[design].example)}>Use example</button>
              {text.trim() && text !== HELLO && <button className="link" onClick={() => setWords(text)}>Use text from paper</button>}
            </div>}
            <div id="card-status" role="status" className={`text-small wrap-anywhere ${error || (ready && words && check.error) ? "text-bad" : "text-soft"}`}>
              {problem || error}
              {!problem && unfinished && <p className="text-soft">{unfinished}</p>}
              {ready && check.inferred && !composing && <p>Made in your style: {check.inferred}</p>}
            </div>
            {retry && <button className="link" onClick={retry}>Retry</button>}
            {words && (error || (ready && check.error) || font.broken) && <Copy key={words} label="Copy message" text={words} />}
          </div>
          {STORY && <fieldset className="flex flex-wrap items-center gap-x-6">
            <legend className="sr-only">Picture size</legend>
            {(["post", "story"] as const).map(s => <label key={s} className="inline-flex min-h-11 cursor-pointer items-center gap-2">
              <input type="radio" name="shape" checked={shape === s} onChange={() => setShape(s)} className="size-5 accent-ink" aria-label={s === "post" ? "Post" : "Story"} />
              {s === "post" ? "Post · 4 × 5" : "Story · 9 × 16"}
            </label>)}
          </fieldset>}
          {CREDIT && <label className="flex min-h-11 cursor-pointer items-center gap-2 text-small">
            <input type="checkbox" className="size-5 shrink-0 accent-ink" checked={credit} onChange={e => setCredit(e.target.checked)} />
            Add “Made with {NAME}” to this image
          </label>}
          <div className="flex flex-wrap items-center gap-3">
            <button className="button" disabled={!file || working} onClick={e => {
              if (e.detail > 1 && e.timeStamp - lastSave.current < 500) return;
              lastSave.current = e.timeStamp;
              void send(false);
            }}>Save image</button>
            {canShare(file) && <button className="button button-quiet" disabled={working} onClick={() => void send(true)}>Share</button>}
            {PRINT && <button className="link px-2" disabled={!printable || working} onClick={() => { if (isCurrent()) window.print(); }}>Print</button>}
          </div>
          {LAYERS && <details className="text-small">
            <summary className="cursor-pointer font-bold">Use in Canva or another editor</summary>
            <p className="my-2">Save the image above for a finished card. For just the writing, upload a transparent PNG. To type new words, go back to your font and choose Use in Canva.</p>
            <button className="link" disabled={working || !file} onClick={() => void saveParts("ink")}>Save transparent words</button>
            <p className="my-2">The experimental PDF separates the art, photos and handwriting into images. Editors may flatten or move them. The words stay a picture. Both downloads omit the credit.</p>
            <button className="link" disabled={working || !file} onClick={() => void saveParts("pdf")}>Save layered PDF</button>
          </details>}
          {result && <div role="status" className="text-small">
            <p>{result.message}</p>
            {result.done && <div className="flex flex-wrap gap-x-5">
              <button className="link" onClick={() => setPrompt("again")}>Write another</button>
              {location.origin === SITE && <Copy label="Copy link to the maker" text={SITE + "/make/"} />}
            </div>}
          </div>}
          <p className="text-small text-soft">Save your image before leaving. Card drafts are temporary.</p>
        </div>
      </div>
      <dialog ref={confirm} aria-labelledby="discard-title" className="card m-auto w-[min(90%,25rem)] rounded-control bg-paper p-6 text-text"
        onCancel={e => { e.preventDefault(); e.stopPropagation(); setPrompt(undefined); }}
        onClose={e => { e.stopPropagation(); if (!e.currentTarget.open) setPrompt(undefined); }}>
        <h2 id="discard-title" className="text-lead">{prompt === "again" && result?.done ? "Saved a copy? Starting another clears this card." : "Discard this card?"}</h2>
        <div className="mt-5 flex flex-wrap items-center gap-5">
          <button className="button" onClick={() => setPrompt(undefined)}>Keep editing</button>
          <button className="link" onClick={prompt === "again" ? startAnother : onClose}>{prompt === "again" ? "Start another" : "Discard"}</button>
        </div>
      </dialog>
    </dialog>
    <div id="card-print">
      <canvas ref={print} hidden={!printable} />
      {!printable && <p>Save the image to print this card.</p>}
    </div>
  </>;
}
