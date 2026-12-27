"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import Link from "@/components/site/Link";
import { askText, readFile } from "@/lib/studio/reading";
import { systemHere } from "./install";
import { OnPhone } from "./OnPhone";
import { PhotoButton, PhotoButtons, useOurFiles } from "./PhotoInput";
import { isFinished, openFile } from "./save";
import { SixLines } from "./SixLines";

export const readExample = async () => readFile(await (await fetch("/example.jpg")).blob());

const never = () => () => {};
const FINISHED = "This is the finished font, which cannot be changed any more. To go on with it, open the file that ends in .handwriting. You get that one under Download, Your work as a file.";

/** Keeps a phone from going dark while someone copies the lines from it, for ten minutes at most. */
function useAwake() {
  useEffect(() => {
    if (!matchMedia("(pointer: coarse)").matches) return;
    let lock: WakeLockSentinel | undefined, over = false;
    const end = () => ((over = true), void lock?.release());
    // The browser lets go by itself whenever the page is out of sight.
    const hold = async () => {
      if (!over && document.visibilityState === "visible") lock = await navigator.wakeLock?.request("screen").catch(() => undefined);
      if (over) void lock?.release();
    };
    const limit = setTimeout(end, 600_000);
    void hold();
    document.addEventListener("visibilitychange", hold);
    return () => (end(), clearTimeout(limit), document.removeEventListener("visibilitychange", hold));
  }, []);
}

/** All it takes: the lines to copy and the photo button, with the other ways in below. `onAway` runs when something was opened. */
export function Steps({ onWrite, onAway = () => {} }: { onWrite: () => void; onAway?: () => void }) {
  const [wrong, setWrong] = useState(""), onFile = (f: File) => (void readFile(f), onAway()), onExample = () => (void readExample(), onAway());
  const ours = useOurFiles(), android = useSyncExternalStore(never, () => systemHere() === "android", () => false);
  useAwake();
  return (
    <ol className="mt-8 grid gap-10 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] lg:gap-14">
      <li>
        <h2 className="text-lead font-bold">1. Copy these six lines onto paper</h2>
        <SixLines className="mt-4" />
        <p className="mt-4">Any paper will do, lined too. Use a dark pen, write the way you always do and leave a line free between the rows. In a hurry? The first line alone is enough, and we make up the rest in your style.</p>
      </li>
      <li>
        <h2 className="text-lead font-bold">2. Take a photo of the page</h2>
        <p className="my-4">Hold the phone straight above it, with nothing but the six lines in view.</p>
        <PhotoButtons onFile={onFile} />
        <p className="mt-3 text-small text-soft">The photo is read on your device and is not sent anywhere.</p>
        {android && <p className="mt-3 text-small text-soft">Android itself cannot install fonts. On this phone you type here and save your words as a picture. The font file works on computers, iPhones and iPads.</p>}
        <OnPhone className="mt-5" />
        <h2 className="mt-10 font-bold">Other ways</h2>
        <ul className="mt-1">
          <li><button className="link" onClick={onWrite}>Write on this screen</button></li>
          <li><Link className="link inline-flex items-center" href="/sheet/">Print a sheet with a box for each letter</Link></li>
          <li><PhotoButton link onFile={(f) => (askText(f), onAway())}>Use a page you have already written</PhotoButton><span className="-mt-1 mb-1 block text-small text-soft">You take a photo of it and type what it says. Its first three lines are enough.</span></li>
          <li><button className="link" onClick={onExample}>Try it with an example photo</button></li>
          <li>
            <label className="link inline-flex cursor-pointer items-center focus-within:outline-3">Open a font you saved as a file
              <input type="file" accept={ours} className="sr-only" onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) setWrong((await openFile(f)) ? "" : isFinished(f) ? FINISHED : "This is not a file saved from here. Choose one that ends in .handwriting."); }} />
            </label>
            {wrong && <p key={wrong} ref={(p) => void p?.scrollIntoView({ block: "center" })} role="alert" className="text-bad">{wrong}</p>}
          </li>
        </ul>
      </li>
    </ol>
  );
}
