"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { availableDesign, CARDS, type Design } from "@/lib/cards/options";
import { BASIC } from "@/lib/studio/chars";
import { warmUp } from "@/lib/studio/client";
import { outcome, stopReading } from "@/lib/studio/reading";
import { fetchWork } from "@/lib/studio/shelf";
import { now, openWork, useStudio, type Work } from "@/lib/studio/store";
import { SiteHeader } from "../site/Chrome";
import { CardComposer } from "./CardComposer";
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

const CARD_MARKER = "handwritingCard";
/** Keep the router's state when a card temporarily adds a Back entry. */
function withoutCard(state: unknown): Record<string, unknown> {
  const clean = state && typeof state === "object" ? { ...state } : {};
  delete (clean as Record<string, unknown>)[CARD_MARKER];
  return clean;
}

/**
 * The app: start, reading a photo, writing on screen, or the finished font. The address says which, so the back button and
 * reloading work: nothing for the start, `#write` for a new font on screen, `#id` for a font, `#id/write` for more of its letters.
 */
export function Studio() {
  const id = useStudio((s) => s.work?.project.id), at = useReading(), [writing, setWriting] = useState<string[] | null>(null), [ready, setReady] = useState(false);
  const [cardId, setCardId] = useState<string | null>(null), [backRequest, setBackRequest] = useState(0), [cardIntent, setCardIntent] = useState(false);
  const card = useRef<{ id: string; marker: string; url: string; state: Record<string, unknown> } | null>(null), pendingCard = useRef<string | null>(null), intent = useRef(false), previousReading = useRef(at), previousFocus = useRef<HTMLElement | null>(null), closing = useRef(false);
  const requested = useRef<Design | undefined>(undefined);
  const [initialDesign, setInitialDesign] = useState<Design>();
  const clearIntent = useCallback(() => { intent.current = false; setCardIntent(false); }, []);
  const requestCard = useCallback((project = now().work?.project.id) => {
    if (!CARDS || !project || card.current || closing.current) return;
    setInitialDesign(intent.current ? requested.current : undefined);
    pendingCard.current = project;
    previousFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    clearIntent();
    setBackRequest(0);
    setCardId(project);
  }, [clearIntent]);
  useEffect(() => {
    warmUp();
    // A refresh never restores a card or its private draft.
    if (history.state?.[CARD_MARKER]) history.replaceState(withoutCard(history.state), "");
    const entry = new URL(location.href);
    if (entry.searchParams.has("card")) {
      const wantsCard = CARDS && entry.searchParams.get("card") === "1" && !entry.hash;
      requested.current = wantsCard ? availableDesign(entry.searchParams.get("design")) : undefined;
      entry.searchParams.delete("design");
      entry.searchParams.delete("card");
      history.replaceState(history.state, "", entry.pathname + entry.search + entry.hash);
      intent.current = wantsCard;
    }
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
      setCardIntent(intent.current);
      setReady(true);
    };
    void follow(true);
    const back = () => {
      const active = card.current;
      if (active) {
        // Restore one temporary entry before the composer asks whether to discard.
        history.pushState({ ...active.state, [CARD_MARKER]: active.marker }, "", active.url);
        setBackRequest((n) => n + 1);
        return;
      }
      if (history.state?.[CARD_MARKER]) history.replaceState(withoutCard(history.state), "");
      if (closing.current) { closing.current = false; return; }
      intent.current = false;
      setCardIntent(false);
      void follow(false);
    };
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
  useEffect(() => {
    const before = previousReading.current;
    previousReading.current = at;
    if (!intent.current) return;
    if (before && !at) {
      if (before.letters && outcome.get()?.work === id && id) requestCard(id);
      else clearIntent();
    } else if (id && !at && !writing && !pendingCard.current) {
      // Importing a project is a regular font operation, not an unfinished card request.
      clearIntent();
    }
  }, [at, id, writing, clearIntent, requestCard]);
  useEffect(() => {
    if (card.current && card.current.id !== id) {
      card.current = null;
      pendingCard.current = null;
      if (history.state?.[CARD_MARKER]) history.replaceState(withoutCard(history.state), "");
      return;
    }
    if (!cardId || !id || id !== cardId || at || writing || !ready || pendingCard.current !== id) return;
    pendingCard.current = null;
    const marker = crypto.randomUUID?.() ?? String(Date.now()), base = withoutCard(history.state);
    const url = location.pathname + location.search + location.hash;
    card.current = { id, marker, url, state: base };
    history.pushState({ ...base, [CARD_MARKER]: marker }, "", url);
  }, [cardId, id, at, writing, ready]);
  const closeCard = () => {
    const active = card.current;
    card.current = null;
    pendingCard.current = null;
    setCardId(null);
    if (active && history.state?.[CARD_MARKER] === active.marker) {
      closing.current = true;
      history.back();
    }
    requestAnimationFrame(() => {
      const focus = previousFocus.current?.isConnected ? previousFocus.current : document.getElementById("make-card");
      focus?.focus({ preventScroll: true });
    });
  };
  const screen = at ? "photo" : writing ? "pad" : id;
  // Every screen starts at its top, however far down the one before it was scrolled.
  useEffect(() => void scrollTo(0, 0), [screen]);
  useEffect(() => {
    // Some people tap everything twice. When the first tap has made its own button go away, the second must not hit what took its place.
    let first: MouseEvent | undefined, scroll = 0;
    const tap = (e: MouseEvent) => {
      const top = (e.target as Element).closest?.(".card-editor")?.scrollTop ?? window.scrollY;
      if (first && top === scroll && !(first.target as Node).isConnected && e.timeStamp - first.timeStamp < 500 && Math.hypot(e.clientX - first.clientX, e.clientY - first.clientY) < 24) return void (e.preventDefault(), e.stopPropagation());
      first = e; scroll = top;
    };
    window.addEventListener("click", tap, true);
    return () => window.removeEventListener("click", tap, true);
  }, []);
  const write = (chars: string[]) => (setWriting(chars), history.pushState({ pad: true }, "", id ? `#${id}/write` : "#write"));
  const done = () => {
    setWriting(null);
    if (intent.current && now().work?.project.id) {
      // Finishing the pad consumes its entry before the card adds a temporary one.
      history.replaceState(withoutCard(history.state), "", location.pathname + `#${now().work!.project.id}`);
      requestCard(now().work!.project.id);
      return;
    }
    if (intent.current) clearIntent();
    // The very last letter began a font: the effect above puts it in the place of the pad.
    if (now().work && !id) return;
    if (history.state?.pad) history.back();
    else history.replaceState(null, "", location.pathname + (id ? `#${id}` : ""));
  };

  /** Back to the start, with everything written so far kept in its font. */
  const start = () => (clearIntent(), stopReading(), setWriting(null), openWork(null), history.pushState(null, "", location.pathname));
  if (at) return <><SiteHeader onMake={start} /><Reading at={at} /></>;
  if (writing) return <><SiteHeader onMake={start} /><Write chars={writing} onDone={done} /></>;
  if (id) {
    const cardOpen = CARDS && cardId === id;
    return <><Desk onWrite={write} onCard={CARDS ? () => requestCard(id) : undefined} cardOpen={cardOpen} />{cardOpen && <CardComposer initialDesign={initialDesign} key={id} onClose={closeCard} backRequest={backRequest} />}</>;
  }
  // The start is in the page before the program runs, for search engines and slow connections. If the address names a saved
  // font, it stays hidden until we know whether that one opens (globals.css), so that the start does not flash.
  return <><SiteHeader /><OtherApp className="mx-4 mt-6 sm:mx-8" /><div className={ready ? undefined : "until-ready"}><Start onWrite={() => write([...BASIC])} cardIntent={cardIntent} onOpen={(work: Work, note = false) => { if (note || intent.current) requestCard(work.project.id); else clearIntent(); openWork(work); }} /></div></>;
}
