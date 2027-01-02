"use client";

import { useRouter } from "next/navigation";
import { useDeferredValue, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { Needs } from "@/components/make/Needs";
import { OnPhone } from "@/components/make/OnPhone";
import { PhotoButton, useDrop } from "@/components/make/PhotoInput";
import { saveFile } from "@/components/make/save";
import { customChars, drawLabel, layoutSheet, PAPER, sheetPdf, sheetSvg, type Paper, type SheetSet } from "@/lib/sheet";
import { plural } from "@/lib/studio/cells";
import { readFile } from "@/lib/studio/reading";
import { openWork } from "@/lib/studio/store";

const SETS: [set: SheetSet, name: string, says: string][] = [
  ["basic", "English", "a to z twice, A to Z, numbers and every sign on a keyboard"],
  ["western", "English and accents", "a second page with accented letters, quotes and currency signs"],
  ["custom", "My own characters", "type them below"],
];
const MORE: [name: string, chars: string][] = [["Greek", "0123456789.,!?-:;()\"'@ΑΒΓΔΕΖΗΘΙΚΛΜΝΞΟΠΡΣΤΥΦΧΨΩΆΈΉΊΌΎΏαβγδεζηθικλμνξοπρσςτυφχψωάέήίόύώϊϋ"], ["Russian", "0123456789.,!?-:;()\"'@АБВГДЕЁЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯабвгдеёжзийклмнопрстуфхцчшщъыьэюя"], ["Maths", "±×÷≠≈≤≥∞√∑∏∫∂∆πµΩ∈∉∪∩→←↑↓"]];
/** Countries that print on US Letter. */
const LETTER = /-(US|CA|MX|PH|CO|CL|VE|GT|CR|PA|DO|SV|NI|PR)\b/i;
const never = () => () => {};

/** The printed sheet: what goes on it, how it looks, the file to print, and the photo of it afterwards. */
export function Sheet() {
  const router = useRouter(), browser = useSyncExternalStore(never, () => true, () => false), usual = useSyncExternalStore<Paper>(never, () => (LETTER.test(navigator.language) ? "letter" : "a4"), () => "a4");
  const [set, setSet] = useState<SheetSet>("basic"), [chosen, setChosen] = useState<Paper>(), [typed, setTyped] = useState("é ñ ç ü ₹ ♥"), paper = chosen ?? usual, own = useDeferredValue(typed);
  const pages = useMemo(() => layoutSheet(set, own), [set, own]);
  // The rarer labels are drawn with the fonts of this device, which only exists in the browser.
  const pictures = useMemo(() => (browser ? pages.map((p) => `data:image/svg+xml,${encodeURIComponent(sheetSvg(p, paper, drawLabel))}`) : pages.map(() => "")), [pages, paper, browser]);
  const read = (f: File) => (openWork(null), void readFile(f), router.push("/make/")), over = useDrop(read), name = `handwriting-template-${set === "custom" ? "my-characters" : set === "western" ? "with-accents" : "english"}-${paper}`;
  useEffect(() => router.prefetch("/make/"), [router]);
  const some = pages.length > 0;
  return (
    <div className="mt-8 grid items-start gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-14">
      {over && <div className="pointer-events-none fixed inset-3 z-20 grid place-items-center rounded-control border-4 border-dashed border-ink bg-paper/90 text-title">Drop the photo of your sheet here</div>}
      <ol>
        <li>
          <h2 className="text-lead font-bold">1. Print the sheet</h2>
          <fieldset className="mt-3">
            <legend>Which characters?</legend>
            {SETS.map(([s, title, says]) => (
              <label key={s} className="flex cursor-pointer items-baseline gap-3 py-1.5">
                <input type="radio" name="set" checked={set === s} onChange={() => setSet(s)} className="size-5 shrink-0 translate-y-0.5 accent-ink" />
                <span><strong>{title}</strong>, {says}</span>
              </label>
            ))}
          </fieldset>
          {set === "custom" && (
            <div className="mt-2 ml-8">
              <label htmlFor="own" className="font-bold">Characters</label>
              <textarea id="own" rows={3} value={typed} onChange={(e) => setTyped(e.target.value)} className="field mt-1 w-full" spellCheck={false} autoCapitalize="off" autoCorrect="off" />
              <p className="flex flex-wrap items-center gap-x-5 text-soft">
                <span>{plural(customChars(typed).length, "box", "boxes")}</span>
                {MORE.map(([title, chars]) => <button key={title} className="link" onClick={() => setTyped((t) => customChars(t + chars).join(""))}>Add {title}</button>)}
                <button className="link" onClick={() => setTyped("")}>Clear</button>
              </p>
              <p className="mt-1 text-soft">Your font will have only what is on your sheet. To type English words too, photograph a page of the English sheet or the six lines afterwards.</p>
            </div>
          )}
          <fieldset className="mt-3 flex flex-wrap items-baseline gap-x-6">
            <legend className="float-left mr-6">Paper</legend>
            {(["a4", "letter"] as const).map((p) => <label key={p} className="flex cursor-pointer items-baseline gap-2 py-1.5"><input type="radio" name="paper" checked={paper === p} onChange={() => setChosen(p)} className="size-5 translate-y-0.5 accent-ink" />{p === "a4" ? "A4" : "US Letter"}</label>)}
          </fieldset>
          <div className="mt-4"><Needs /></div>
          <button className="button w-full sm:w-auto" disabled={!some} onClick={() => saveFile(sheetPdf(pages, paper, drawLabel) as BlobPart, `${name}.pdf`, "application/pdf")}>Download the sheet as PDF</button>
          <p className="mt-3">To write on a tablet, open the PDF in your drawing or notes app. For apps that want a picture, take the SVG{pages.length > 1 && " of each page"}: {/* One file for each tap, because Safari saves only the last of several. */}{pages.map((p, i) => <span key={i}>{i > 0 && ", "}<button className="link min-h-0" onClick={() => saveFile(sheetSvg(p, paper, drawLabel), `${name}${pages.length > 1 ? `-${i + 1}` : ""}.svg`, "image/svg+xml")}>{pages.length > 1 ? `page ${i + 1}` : "SVG"}</button></span>)}.</p>
        </li>
        <li className="mt-10">
          <h2 className="text-lead font-bold">2. Write one character in each box</h2>
          <p className="mt-2">Use a dark pen. Small letters fill the darker band, capitals reach the top of the lighter one. Leave out what you do not need: missing letters are made up in your style.</p>
        </li>
        <li className="mt-10">
          <h2 className="text-lead font-bold">3. Take a photo of the sheet</h2>
          <p className="mt-2">All four round marks must be in the picture. It may be tilted, curled or partly in shadow, but it needs good light. A scan or a page exported from your tablet works too.{pages.length > 1 && " A PDF may hold all pages. With photos, start with page 1. When your font is open, choose Add another photo at the end of the Letters tab for page 2."}</p>
          <PhotoButton onFile={read} className="mt-4 w-full sm:w-auto">Take or choose a photo</PhotoButton>
          <p className="mt-3 text-small text-soft">The photo is read on your device and is not sent anywhere.</p>
          <OnPhone className="mt-5" />
        </li>
      </ol>
      <div className="space-y-6 lg:sticky lg:top-6">
        {pictures.map((src, i) => (
          <div key={i} className="overflow-hidden rounded-sheet bg-white shadow-[0_1px_2px_rgb(44_26_120/.12),0_8px_24px_rgb(44_26_120/.1)]" style={{ aspectRatio: `${PAPER[paper].w} / ${PAPER[paper].h}` }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {src && <img src={src} alt={`Page ${i + 1} of ${pages.length}: boxes for ${pages[i].cells.map((c) => c.ch).join(" ")}`} className="block w-full" />}
          </div>
        ))}
        {!some && <p className="text-soft">Type at least one character to see the sheet.</p>}
      </div>
    </div>
  );
}
