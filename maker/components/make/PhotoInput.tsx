"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { systemHere } from "./install";

const never = () => () => {}, COMPUTER = "image/*,.heic,.heif,application/pdf";
/** iPhones hand over HEIC instead of JPEG as soon as it is in this list. Android offers the camera only if something besides pictures is. */
const kindsHere = () => {
  const here = systemHere();
  return here === "iphone" ? "image/*" : here === "android" ? "image/*,application/pdf" : COMPUTER;
};
/** Phones do not know the ending of our own files and would not let anyone choose one, so there every file can be chosen. */
export const useOurFiles = () => useSyncExternalStore(never, () => (/iphone|android/.test(systemHere()) ? undefined : ".handwriting"), () => ".handwriting");

type Props = { onFile: (f: File) => void; children: React.ReactNode; quiet?: boolean; className?: string; /** Opens the camera straight away. */ camera?: boolean; /** Looks like a link. */ link?: boolean; accept?: string; disabled?: boolean };
/** A button for a photo. A computer opens its file picker; a phone asks for camera or photos, unless `camera` or `accept` say which. */
export function PhotoButton({ onFile, children, quiet = false, className = "", camera = false, link = false, accept, disabled = false }: Props) {
  const kinds = useSyncExternalStore(never, kindsHere, () => COMPUTER), input = useRef<HTMLInputElement>(null), latest = useRef(onFile);
  useEffect(() => {
    latest.current = onFile;
  });
  useEffect(() => {
    // On a slow line someone can choose a photo before the program of the page runs. It is still in the box then.
    const el = input.current!, early = el.files?.[0];
    el.value = "";
    if (early) latest.current(early);
  }, []);
  return (
    <label className={`${link ? "link inline-flex items-center" : `button ${quiet ? "button-quiet" : ""}`} relative cursor-pointer focus-within:outline-3 focus-within:outline-offset-3 focus-within:outline-ink ${disabled ? "opacity-50" : ""} ${className}`}>
      <input
        ref={input} disabled={disabled} type="file" accept={accept ?? (camera ? "image/*" : kinds)} capture={camera ? "environment" : undefined} className="sr-only"
        onChange={(e) => {
          const f = e.target.files?.[0];
          // Choosing the same file again must work too.
          e.target.value = "";
          if (f) onFile(f);
        }}
      />
      {children}
    </label>
  );
}
/** The buttons of the start: a phone has one for its camera and one for its photos, a computer has one for its files. */
export function PhotoButtons({ onFile }: { onFile: (f: File) => void }) {
  return (
    <>
      <PhotoButton onFile={onFile} camera className="hidden w-full pointer-coarse:flex">Take a photo</PhotoButton>
      <PhotoButton onFile={onFile} accept="image/*" quiet className="mt-3 hidden w-full pointer-coarse:flex">Choose a photo</PhotoButton>
      <PhotoButton onFile={onFile} className="w-full pointer-coarse:hidden">Choose a photo</PhotoButton>
    </>
  );
}

/** Lets a picture be dropped or pasted anywhere on the page. Gives back whether something is being dragged over it. */
export function useDrop(onFile: (f: File) => void, enabled = true): boolean {
  const [over, setOver] = useState(false), latest = useRef(onFile);
  useEffect(() => {
    latest.current = onFile;
  });
  useEffect(() => {
    if (!enabled) return;
    let depth = 0;
    const has = (e: DragEvent) => !!e.dataTransfer?.types.includes("Files"), take = (list?: FileList | null) => [...(list ?? [])].find((f) => /^image\/|pdf$/.test(f.type) || /\.(heic|heif)$/i.test(f.name));
    const on = {
      dragenter: (e: DragEvent) => has(e) && (depth++, setOver(true)),
      dragleave: (e: DragEvent) => has(e) && --depth <= 0 && ((depth = 0), setOver(false)),
      dragover: (e: DragEvent) => has(e) && e.preventDefault(),
      drop: (e: DragEvent) => {
        if (!has(e)) return;
        e.preventDefault();
        depth = 0;
        setOver(false);
        // A file of another kind goes through as well, because then the visitor is told what is wrong with it.
        const f = take(e.dataTransfer?.files) ?? e.dataTransfer?.files[0];
        if (f) latest.current(f);
      },
      paste: (e: ClipboardEvent) => {
        // Word puts a picture of the text next to the text itself. In a text box the text is meant.
        if (e.clipboardData?.types.includes("text/plain") && (e.target as Element).matches("textarea, input")) return;
        const f = take(e.clipboardData?.files);
        if (f) latest.current(f);
      },
    };
    const all = Object.entries(on) as [string, EventListener][];
    all.forEach(([t, l]) => window.addEventListener(t, l));
    return () => all.forEach(([t, l]) => window.removeEventListener(t, l));
  }, [enabled]);
  return enabled && over;
}
