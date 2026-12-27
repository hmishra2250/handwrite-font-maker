"use client";

import { useEffect, useRef, useState } from "react";
import { checkMessage, LIMIT } from "@/lib/cards/message";
import { choices, CREDIT, designs, firstDesign, PHOTO, PRINT, rememberDesign, STORY, type Design, type Shape } from "@/lib/cards/options";
import { drawThumbnail } from "@/lib/cards/render";
import { NAME, SITE } from "@/lib/site";
import { hand, readyForCard } from "@/lib/studio/hand";
import { HELLO, useStudio } from "@/lib/studio/store";
import { CardPhoto, useCardPhoto } from "./CardPhoto";
import { saveFile } from "./save";
import { useCardImage } from "./useCardImage";

function Thumbnail({ design }: { design: Design }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => { drawThumbnail(ref.current!, design); }, [design]);
  return <canvas ref={ref} className="mx-auto w-full max-w-16 rounded-sm shadow-sm" aria-hidden="true" />;
}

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

type Props = { onClose: () => void; backRequest: number };
export function CardComposer({ onClose, backRequest }: Props) {
  const { project, text } = useStudio(s => s.work!), saved = useStudio(s => s.saved);
  const font = hand.use(), ready = readyForCard(font, project.id);
  const dialog = useRef<HTMLDialogElement>(null), confirm = useRef<HTMLDialogElement>(null);
  const field = useRef<HTMLTextAreaElement>(null), back = useRef(backRequest);
  const [design, setDesign] = useState(() => firstDesign(project.id));
  const [shape, setShape] = useState<Shape>("post"), [words, setWords] = useState("");
  const [credit, setCredit] = useState(false), [composing, setComposing] = useState(false);
  const [prompt, setPrompt] = useState<"close" | "again">(), [working, setWorking] = useState(false);
  const [status, setStatus] = useState<{ file: File; message: string; done: boolean }>();
  const [dropHint, setDropHint] = useState(false);
  const source = useCardPhoto(), postcard = design === "photo";
  const check = checkMessage(words, font.made, project);
  const photo = postcard ? source.photo : undefined;
  const problem = composing ? "" : font.broken ? "Your font couldn’t load. Go back and try again." :
    !ready ? "Preparing your handwriting…" : check.error ||
    (postcard && !photo ? "Choose a photo to finish the card." : "");
  const valid = !problem && !composing && !(postcard && source.loading);
  const { preview, print, file, error, retry, isCurrent } = useCardImage({
    id: project.id, design, shape, message: check.message, photo, font, valid,
    credit: credit ? `Made with ${NAME}` : undefined,
  });
  const result = status?.file === file ? status : undefined;
  const dirty = !!(words || source.photo || source.loading);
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
      if (postcard) dialog.current?.querySelector<HTMLInputElement>("[data-photo] input")?.focus();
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
  const printable = PRINT && !!file;
  return <>
    <dialog ref={dialog} className="card-editor no-print" aria-labelledby="card-title"
      onCancel={e => { e.preventDefault(); confirmClose(); }}
      onDragOver={e => e.preventDefault()}
      onDrop={e => {
        e.preventDefault();
        const files = e.dataTransfer.files;
        if (!PHOTO || !files.length) return;
        if (!postcard || !(e.target as HTMLElement).closest("[data-photo]")) {
          setDropHint(true);
          return;
        }
        setDropHint(false);
        if (files.length === 1) void source.choose(files[0]);
        else source.setProblem("Choose one JPG, PNG or WebP up to 12 MB and 16 MP.");
      }}>
      <header className="flex items-center justify-between gap-3 border-b border-rule px-4 py-2 sm:px-8">
        <h1 id="card-title" className="text-lead font-bold sm:text-title">Make a card</h1>
        <button className="link" onClick={confirmClose}>Back to font</button>
      </header>
      <div className="card-workspace">
        <div className="card-preview ruled" data-photo={postcard ? "" : undefined}>
          <button type="button" aria-label="Edit your message" onClick={() => field.current?.focus()}>
            <canvas ref={preview} role="img" aria-label={`Card preview · ${designs[design].title}. ${valid && !error ? check.message : ""}`} />
          </button>
        </div>
        <div className="card-controls">
          <fieldset>
            <legend className="font-bold">Choose a design</legend>
            <div className="mt-1 grid grid-cols-[repeat(auto-fit,minmax(4.5rem,1fr))] gap-1">
              {choices.map(d => <label key={d} className="card-choice relative">
                <input className="absolute inset-0 size-full cursor-pointer opacity-0" type="radio" name="design" checked={d === design} onChange={() => { setDesign(d); setDropHint(false); }} />
                <Thumbnail design={d} /><span>{designs[d].title}</span>
              </label>)}
            </div>
          </fieldset>
          {dropHint && <p className="text-small" role="status">{postcard ? "Drop your photo on the preview or choose a photo below." : "Choose Photo postcard to add a photo."}</p>}
          {postcard && <CardPhoto source={source} />}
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
            <button className="button" disabled={!file || working} onClick={e => e.detail < 2 && void send(false)}>Save image</button>
            {canShare(file) && <button className="button button-quiet" disabled={working} onClick={() => void send(true)}>Share</button>}
            {PRINT && <button className="link px-2" disabled={!printable || working} onClick={() => { if (isCurrent()) window.print(); }}>Print</button>}
          </div>
          {result && <div role="status" className="text-small">
            <p>{result.message}</p>
            {result.done && <div className="flex flex-wrap gap-x-5">
              <button className="link" onClick={() => setPrompt("again")}>Write another</button>
              {location.origin === SITE && <Copy label="Copy link to the maker" text={SITE + "/make/"} />}
            </div>}
          </div>}
          <p className="text-small text-soft">{saved === "not-saved" ? "Save a backup of your font before leaving." : "Your font stays in this browser."} Save your card before leaving.</p>
        </div>
      </div>
      <dialog ref={confirm} aria-labelledby="discard-title" className="card m-auto w-[min(90%,25rem)] rounded-control bg-paper p-6 text-text"
        onCancel={e => { e.preventDefault(); e.stopPropagation(); setPrompt(undefined); }}>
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
