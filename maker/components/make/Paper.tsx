"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { isBasic } from "@/lib/studio/chars";
import { plain } from "@/lib/studio/plain";
import { fontsOf, hand, readyForCard } from "@/lib/studio/hand";
import { type as setText, HELLO, useStudio } from "@/lib/studio/store";
import { once } from "./bits";
import { Destinations } from "./Destinations";
import { Labels } from "./Labels";
import { savePicture, type On } from "./save";
import { Slider } from "./Slider";

const SAMPLES: [name: string, text: string][] = [
  ["Greeting", HELLO],
  ["All letters", "The quick brown fox jumps over the lazy dog. Pack my box with five dozen liquor jugs!\nABCDEFGHIJKLM\nNOPQRSTUVWXYZ\n0123456789"],
  ["Letter", "Dear Anna,\n\nthank you for the lovely weekend. The garden was full of flowers, and I still think about that lemon cake.\n\nSee you soon!"],
  ["Shopping list", "6 eggs\nmilk & butter\n1/2 kg flour\nlemons (3)\ncandles for Tom's cake!"],
  ["Other languages", "¿Qué tal? Übung macht den Meister.\nÇa va très bien, merci !\nŻółć, příliš, İstanbul, Århus"],
];
export const INKS = { violet: "#40299f", blue: "#1b3f9c", black: "#23222b", red: "#b3202f", white: "#ffffff" } as const;
/** The usual sign for "nothing here", in a tone on which dark and white ink can both be read. */
const NO_PAPER = { backgroundImage: "repeating-conic-gradient(#8f8ab0 0 25%, #9791b6 0 50%)", backgroundSize: "24px 24px" };

/** The size of the writing to begin with, in pixels. */
const USUAL = 44;

/** Text stands on the strong lines: the line height is a whole number of them, and the ruling is moved to the foot of the letters. */
function written(size: number, fontFamily: string, color: string) {
  const line = Math.ceil((size * 1.15) / 32) * 32;
  return { line, style: { fontFamily, fontSize: size, lineHeight: `${line}px`, color }, ruling: { "--drop": `${(line / 2 + 0.3 * size + 2) % 32}px` } as React.CSSProperties };
}
/** What comes out of a printer, over as many pages as it takes. A text box would end with the first. */
function Printed({ text, ruled, style, ruling }: { text: string; ruled: boolean } & Pick<ReturnType<typeof written>, "style" | "ruling">) {
  return (
    <div aria-hidden="true" className="hidden print:block">
      {/* Browsers print the address and the date into the margin of a page. Without one, the text has to keep its distance itself. */}
      <style>{"@supports (box-decoration-break: clone) { @page { margin: 0 } }"}</style>
      {/* In Chrome and Firefox the ruling is on every page by itself. Safari needs it behind the text (globals.css). */}
      {ruled && <div className="ruled ruled-pages fixed inset-0 [print-color-adjust:exact]" style={ruling}><div className="absolute inset-y-0 left-16 w-px bg-margin" /></div>}
      <div className={`paper-text relative box-decoration-clone py-16 pr-10 pl-24 ${ruled ? "ruled-text" : ""}`} style={{ ...style, ...ruling }}>{text}</div>
    </div>
  );
}
/** Pastes through the browser, so that the undo of the text box still works. */
function paste(e: React.ClipboardEvent) {
  const text = e.clipboardData.getData("text/plain"), clean = plain(text);
  if (clean !== text && document.execCommand("insertText", false, clean)) e.preventDefault();
}
const LINK = "link text-small disabled:text-soft disabled:no-underline";
const never = () => () => {}, canShare = () => matchMedia("(pointer: coarse)").matches && !!navigator.canShare?.({ files: [new File([], "a.png", { type: "image/png" })] });
/** Up to eight characters, and how many more there are. Without commas, because a comma may be one of them. */
const Some = ({ of }: { of: string[] }) => <><b className="text-ink [word-spacing:.3em]">{(of.length > 8 ? of.slice(0, 7) : of).join(" ")}</b>{of.length > 8 && ` and ${of.length - 7} more`}</>;

/** Ruled paper to type on in the person's own handwriting, and the tools for it. On a phone only the paper stays in view. */
export function Paper({ onWrite, cardOpen = false, more }: { onWrite: (chars: string[]) => void; cardOpen?: boolean; /** Where the rarer tools go. */ more: HTMLElement | null }) {
  const { text, project: { id, letters, off = [] } } = useStudio((s) => s.work!), saved = useStudio((s) => s.saved), h = hand.use(), [chosen, setSize] = useState<number>(), [fits, setFits] = useState<number>(), size = chosen ?? fits ?? USUAL, [ink, setInk] = useState<keyof typeof INKS>("violet"), [on, setOn] = useState<On>("lined"), ruled = on === "lined", bare = on === "none", [typed, setTyped] = useState("");
  const { line, style, ruling } = written(size, fontsOf(h), INKS[ink]), column = useRef<HTMLDivElement>(null), shares = useSyncExternalStore(never, canShare, () => false);
  useEffect(() => {
    // The first look at the font must not tear a long word apart on a narrow phone.
    if (fits || !h.family) return;
    const g = document.createElement("canvas").getContext("2d")!, room = column.current!.clientWidth;
    g.font = `${USUAL}px ${fontsOf(h)}`;
    setFits(Math.max(22, Math.floor(USUAL * Math.min(1, (0.98 * room) / Math.max(1, ...text.split(/\s+/).map((w) => g.measureText(w).width))))));
  }, [fits, h, text]);
  // Accents, the parts of an emoji and the like are nothing a person could write by itself.
  const absent = [...new Set(text)].filter((c) => h.made && !h.made.includes(c) && !/[\p{Z}\p{C}\p{M}\p{Emoji_Modifier}]/u.test(c)), madeUp = [...new Set(text.normalize("NFD"))].filter((c) => isBasic(c) && h.made.includes(c) && !letters.some((l) => l.ch === c && !off.includes(l.id)));
  const picture = (e: React.MouseEvent, share: boolean) => void (e.detail < 2 && savePicture(text, { fonts: fontsOf(h), ink: INKS[ink], on, size, line, wide: column.current!.clientWidth }, share));
  const sample = (i: number) => {
    // One's own words must not be gone for having looked at a sample.
    if (!SAMPLES.some(([, t]) => t === text)) setTyped(text);
    setText(SAMPLES[i]?.[1] ?? typed);
  };
  return (
    <>
      <section aria-label="Your font" className={`no-print relative overflow-y-auto bg-paper has-[textarea:focus-visible]:outline-3 has-[textarea:focus-visible]:outline-ink has-[textarea:focus-visible]:-outline-offset-3 max-lg:sticky max-lg:top-0 max-lg:z-10 max-lg:h-[36svh] max-lg:border-b max-lg:border-rule lg:min-h-0 lg:flex-1 ${ruled ? "ruled" : ""}`} style={{ ...ruling, ...(bare && NO_PAPER), backgroundAttachment: "local" }}>
        <div className="relative grid min-h-full grid-cols-[minmax(0,1fr)] py-8 pr-4 pl-9 sm:pr-10 sm:pl-24">
          {ruled && <div aria-hidden="true" className="absolute inset-y-0 left-6 w-px bg-margin sm:left-16" />}
          <textarea
            value={text} onChange={(e) => setText(e.target.value)} onPaste={paste} aria-label="Type here to see your handwriting" placeholder="Type here" spellCheck={false} autoCapitalize="off" autoCorrect="off"
            className={`paper-text col-start-1 row-start-1 h-full w-full resize-none overflow-hidden bg-transparent outline-none transition-opacity duration-300 ${h.family ? "" : "opacity-0"}`} style={style}
          />
          {/* Gives the text box its height. */}
          <div ref={column} aria-hidden="true" className="paper-text invisible col-start-1 row-start-1" style={style}>{text + "\n\u200b"}</div>
        </div>
        {h.broken && <p className="absolute inset-x-4 bottom-4 rounded-control bg-mark p-3 text-center">The last change could not be shown. Undo it{saved === "saved" ? ", or reload the page: your work is saved" : ""}.</p>}
      </section>
      {!cardOpen && <Printed text={text} ruled={ruled} {...written(size * 0.6, fontsOf(h), INKS[ink === "white" ? "black" : ink])} />}
      <div className="no-print flex flex-wrap items-center gap-x-4 gap-y-1 border-rule bg-paper px-4 py-1.5 sm:px-6 lg:border-t">
        <label className="flex items-center gap-2"><span className="sr-only">Sample text</span>
          <select value="" onChange={(e) => sample(Number(e.target.value))} className="field h-11 w-34 py-0">
            <option value="" disabled>Sample text</option>
            {SAMPLES.map(([name], i) => <option key={name} value={i}>{name}</option>)}
            {typed && typed !== text && <option value={-1}>What you typed</option>}
          </select>
        </label>
        <label className="flex min-w-32 flex-1 items-center gap-3 sm:max-w-64"><span className="text-small text-soft">Size</span><Slider className="h-11" min={22} max={110} value={size} onChange={setSize} /></label>
        <fieldset className="flex items-center pointer-coarse:-ml-2"><legend className="sr-only">Colour of the ink</legend>
          {(Object.keys(INKS) as (keyof typeof INKS)[]).filter((k) => bare || k !== "white").map((k) => <label key={k} title={k} className="grid size-9 cursor-pointer place-items-center pointer-coarse:size-11"><input type="radio" name="ink" checked={ink === k} onChange={() => setInk(k)} aria-label={k} className="peer sr-only" /><span className="size-6 rounded-full border border-soft/60 ring-ink ring-offset-2 peer-checked:ring-2 peer-focus-visible:ring-3" style={{ background: INKS[k] }} /></label>)}
        </fieldset>
        <select aria-label="Paper" value={on} onChange={(e) => { setOn(e.target.value as On); if (ink === "white") setInk("violet"); }} className="field h-11 py-0">
          <option value="lined">Lined paper</option>
          <option value="plain">Plain paper</option>
          <option value="none">No paper</option>
        </select>
        {shares && <button className={LINK} disabled={!text.trim() || !h.family} onClick={(e) => picture(e, true)}>Share as picture</button>}
        <button className={LINK} disabled={!text.trim() || !h.family} onClick={(e) => picture(e, false)}>Save as picture</button>
        <button className={LINK} disabled={!text.trim() || !h.family} onClick={once(() => window.print())}>Print</button>
        {madeUp.length + absent.length > 0 && (
          <p className="basis-full text-small text-soft">
            {madeUp.length > 0 && <span className="mr-4">Made up in your style: <Some of={madeUp} /></span>}
            {absent.length > 0 && <span className="mr-4">Not in your font yet: <Some of={absent} /></span>}
            <button className="link" onClick={() => onWrite([...madeUp, ...absent])}>Write {madeUp.length + absent.length === 1 ? "it" : "them"} yourself</button>
          </p>
        )}
      </div>
      {more && createPortal(<><Destinations imageProblem={!text.trim() ? "Type some words on the paper first." : absent.length ? "Replace the missing characters before saving an image." : ""}
        picture={async () => {
          const current = hand.get();
          if (!readyForCard(current, id) || current.generation !== h.generation) throw new Error("Wait for your handwriting to finish loading.");
          await savePicture(text, { fonts: fontsOf(current), ink: INKS[ink], on: "none", size, line, wide: column.current!.clientWidth }, false);
        }} />
      <Labels /></>, more)}
    </>
  );
}
