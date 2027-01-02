"use client";

import { useId, useRef, useState } from "react";
import { saveAgain, useStudio } from "@/lib/studio/store";
import { saveWork } from "./save";

export function FontBackup({ label = "Save a backup" }: { label?: string }) {
  const dialog = useRef<HTMLDialogElement>(null), title = useId();
  const [busy, setBusy] = useState(false), [failed, setFailed] = useState(false);
  async function download() {
    setFailed(false);
    setBusy(true);
    try {
      await saveWork();
      dialog.current?.close();
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }
  return <>
    <button className="link" onClick={() => { setFailed(false); dialog.current?.showModal(); }}>{label}</button>
    <dialog ref={dialog} aria-labelledby={title} className="card no-print m-auto w-[min(90%,26rem)] rounded-control bg-paper p-6 text-left text-base text-text"
      onCancel={e => { e.stopPropagation(); if (busy) e.preventDefault(); }}>
      <h2 id={title} className="text-lead font-bold">Keep an editable copy</h2>
      <p className="mt-3">On another device, choose <strong>Open saved fonts</strong> and then <strong>Open a backup</strong>. Select the .handwriting file to keep editing.</p>
      <p className="mt-3 text-small">Keep this file private. It holds your font, a picture of the ink on your page (or of your printed sheet) and the text you typed. Card photos and messages are left out.</p>
      {failed && <p className="mt-3 text-bad" role="alert">Couldn’t make the backup. Keep this tab open and try again.</p>}
      <div className="mt-5 flex flex-wrap items-center gap-5">
        <button className="button" disabled={busy} onClick={download}>{busy ? "Preparing backup…" : "Download backup"}</button>
        <button className="link" disabled={busy} onClick={() => dialog.current?.close()}>Cancel</button>
      </div>
    </dialog>
  </>;
}

/** A project can survive in memory even when the browser refuses to keep it. */
export function FontStatus({ inCard = false }: { inCard?: boolean }) {
  const saved = useStudio(s => s.saved);
  return <div className={`no-print flex flex-wrap items-center justify-between gap-x-4 text-small ${saved === "not-saved" || saved === "gone" ? "bg-mark/45 text-ink" : "text-soft"}`}>
    {saved === "not-saved"
      ? <span role="alert">This browser could not save your font. Back it up before leaving.</span>
      : saved === "gone" ? <span role="alert">This font was deleted in another tab. <button className="link" onClick={saveAgain}>Keep it</button></span>
      // No announcement: it would interrupt a screen reader after every pause in typing.
      : <span>{saved === "saving" ? "Saving font…" : inCard ? "Font saved in this browser" : "Saved in this browser"}</span>}
    <FontBackup />
  </div>;
}
