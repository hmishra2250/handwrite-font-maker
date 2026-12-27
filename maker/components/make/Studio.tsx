"use client";

import { useEffect, useState } from "react";
import { BASIC } from "@/lib/studio/chars";
import { warmUp } from "@/lib/studio/client";
import { stopReading } from "@/lib/studio/reading";
import { fetchWork } from "@/lib/studio/shelf";
import { now, openWork, useStudio } from "@/lib/studio/store";
import { SiteHeader } from "../site/Chrome";
import { Desk } from "./Desk";
import { OtherApp } from "./OtherApp";
import { Reading, useReading } from "./Reading";
import { Start } from "./Start";
import { Write } from "./Write";

/** The characters the open font has no writing of yet. */
const unwritten = () => {
  const { letters = [], off = [] } = now().work?.project ?? {}, has = new Set(letters.filter((l) => !off.includes(l.id)).map((l) => l.ch));
  return [...BASIC].filter((c) => !has.has(c));
};

/**
 * The app: start, reading a photo, writing on screen, or the finished font. The address says which, so the back button and
 * reloading work: nothing for the start, `#write` for a new font on screen, `#id` for a font, `#id/write` for more of its letters.
 */
export function Studio() {
  const id = useStudio((s) => s.work?.project.id), at = useReading(), [writing, setWriting] = useState<string[] | null>(null), [ready, setReady] = useState(false);
  useEffect(() => {
    warmUp();
    let turn = 0;
    const follow = async (first: boolean) => {
      const mine = ++turn, [wanted, pad] = location.hash.slice(1).split("/");
      if (!wanted || wanted === "write") {
        // A photo chosen on the home page may already have made a font on the way here: that one stays open.
        if (!first && now().work) openWork(null);
      } else if (now().work?.project.id !== wanted) {
        const work = await fetchWork(wanted);
        // Back and forward pressed quickly: only the last address counts.
        if (mine !== turn) return;
        if (work) openWork(work);
        else history.replaceState(null, "", location.pathname);
      }
      // Pages of the pad are not in the address. After a reload it goes on with what is still missing.
      const rest = wanted === "write" || (pad && now().work) ? unwritten() : [];
      setWriting((open) => (rest.length ? open ?? rest : null));
      setReady(true);
    };
    void follow(true);
    const back = () => void follow(false);
    window.addEventListener("popstate", back);
    return () => window.removeEventListener("popstate", back);
  }, []);
  useEffect(() => {
    if (!ready) return;
    const here = location.hash.slice(1).split("/")[0], pad = writing ? "/write" : "";
    // The pad and the reading of a photo have a place in the history of their own. The font that comes of them takes it over.
    if (id && here !== id) history[here === "write" || history.state?.over ? "replaceState" : "pushState"](null, "", `#${id}${pad}`);
    if (!id && here && here !== "write") history.replaceState(null, "", location.pathname);
  }, [id, ready, writing]);
  const screen = at ? "photo" : writing ? "pad" : id;
  // Every screen starts at its top, however far down the one before it was scrolled.
  useEffect(() => void scrollTo(0, 0), [screen]);
  useEffect(() => {
    // Some people tap everything twice. When the first tap has made its own button go away, the second must not hit what took its place.
    let first: MouseEvent | undefined;
    const tap = (e: MouseEvent) => {
      if (first && !(first.target as Node).isConnected && e.timeStamp - first.timeStamp < 500 && Math.hypot(e.clientX - first.clientX, e.clientY - first.clientY) < 24) return void (e.preventDefault(), e.stopPropagation());
      first = e;
    };
    window.addEventListener("click", tap, true);
    return () => window.removeEventListener("click", tap, true);
  }, []);
  const write = (chars: string[]) => (setWriting(chars), history.pushState({ pad: true }, "", id ? `#${id}/write` : "#write"));
  const done = () => {
    setWriting(null);
    // The very last letter began a font: the effect above puts it in the place of the pad.
    if (now().work && !id) return;
    if (history.state?.pad) history.back();
    else history.replaceState(null, "", location.pathname + (id ? `#${id}` : ""));
  };

  /** Back to the start, with everything written so far kept in its font. */
  const start = () => (stopReading(), setWriting(null), openWork(null), history.pushState(null, "", location.pathname));
  if (at) return <><SiteHeader onMake={start} /><Reading at={at} /></>;
  if (writing) return <><SiteHeader onMake={start} /><Write chars={writing} onDone={done} /></>;
  if (id) return <Desk onWrite={write} />;
  // The start is in the page before the program runs, for search engines and slow connections. If the address names a saved
  // font, it stays hidden until we know whether that one opens (globals.css), so that the start does not flash.
  return <><SiteHeader /><OtherApp className="mx-4 mt-6 sm:mx-8" /><div className={ready ? undefined : "until-ready"}><Start onWrite={() => write([...BASIC])} /></div></>;
}
