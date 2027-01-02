"use client";

import { useEffect, useSyncExternalStore } from "react";
import Link from "@/components/site/Link";
import { askText, readExample, readFile } from "@/lib/studio/reading";
import { openWork } from "@/lib/studio/store";
import { systemHere } from "./install";
import { Needs } from "./Needs";
import { OnPhone } from "./OnPhone";
import { PhotoButton, PhotoButtons } from "./PhotoInput";
import { SixLines } from "./SixLines";

const never = () => () => {};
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
  // These steps always begin a new font. One that is still open from before is saved and closed first.
  const start = (go: () => unknown) => (openWork(null), void go(), onAway()), onFile = (f: File) => start(() => readFile(f));
  const android = useSyncExternalStore(never, () => systemHere() === "android", () => false);
  useAwake();
  return (
    <ol className="mt-8 grid gap-10 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] lg:gap-14">
      <li>
        <h2 className="text-lead font-bold">1. Copy these six lines onto paper</h2>
        <SixLines className="mt-4" />
        <p className="mt-4">Any paper will do, lined too. Use a dark pen, write the way you always do and leave a line free between the rows, so that long tails do not touch the next one. In a hurry? The first line alone is enough, and we make up the rest in your style.</p>
      </li>
      <li>
        <h2 className="text-lead font-bold">2. Take a photo of the page</h2>
        <p className="my-4">Hold the phone straight above it, with nothing but the six lines in view.</p>
        <Needs />
        <PhotoButtons onFile={onFile} />
        <p className="mt-3 text-small text-soft">The photo is read on your device and is not sent anywhere.</p>
        {android && <p className="mt-3 text-small text-soft">Android itself cannot install fonts. On this phone you type here and save your words as a picture. The font file works on computers, iPhones and iPads.</p>}
        <OnPhone className="mt-5" />
        <h2 className="mt-10 font-bold">Other ways</h2>
        <ul className="mt-1">
          <li><button className="link" onClick={() => (openWork(null), onWrite())}>Write on this screen</button></li>
          <li><Link className="link inline-flex items-center" href="/sheet/">Print a sheet with a box for each letter</Link></li>
          <li><PhotoButton link onFile={(f) => start(() => askText(f))}>Use a page you have already written</PhotoButton><span className="-mt-1 mb-1 block text-small text-soft">You take a photo of it and type what it says. Its first three lines are enough.</span></li>
          <li><button className="link" onClick={() => start(readExample)}>Try it with an example photo</button></li>
        </ul>
      </li>
    </ol>
  );
}
