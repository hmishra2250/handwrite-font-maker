"use client";

import { useState } from "react";
import { HANDS } from "@/lib/hands";

const FIRST = "Dear Anna,\nthis font was made here,\nfrom a real person's handwriting.\nType something of your own!";

/** Paper to type on in somebody's handwriting, with six people to choose from. */
export function TryIt() {
  const [who, setWho] = useState<number>(HANDS[0]), [text, setText] = useState(FIRST), style = { fontFamily: `"Hand ${who}"` };
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1fr)_12rem]">
      <div className="ruled relative overflow-hidden rounded-sheet has-[textarea:focus-visible]:outline-3 has-[textarea:focus-visible]:outline-ink has-[textarea:focus-visible]:outline-offset-3 shadow-[0_1px_2px_rgb(44_26_120/.12),0_8px_24px_rgb(44_26_120/.1)]" style={{ "--drop": "14px", backgroundColor: "var(--color-paper)" } as React.CSSProperties}>
        <div aria-hidden="true" className="absolute inset-y-0 left-5 w-px bg-margin sm:left-16" />
        <div className="grid grid-cols-[minmax(0,1fr)] py-8 pr-4 pl-8 text-[1.75rem] leading-[4rem] text-ink sm:pr-10 sm:pl-24 sm:text-[2.75rem]">
          <textarea value={text} onChange={(e) => setText(e.target.value)} aria-label="Type here to try this handwriting" placeholder="Type here" spellCheck={false} className="paper-text col-start-1 row-start-1 h-full w-full resize-none overflow-hidden bg-transparent outline-none" style={style} />
          <div aria-hidden="true" className="paper-text invisible col-start-1 row-start-1" style={style}>{text + "\n\u200b"}</div>
        </div>
      </div>
      <fieldset className="min-w-0">
        <legend className="font-bold">Whose handwriting?</legend>
        <div className="mt-2 flex gap-2 overflow-x-auto pb-2 lg:block lg:space-y-1 lg:overflow-visible">
          {HANDS.map((h, i) => (
            <label key={h} className="relative block shrink-0 cursor-pointer">
              <input type="radio" name="hand" checked={who === h} onChange={() => setWho(h)} className="peer sr-only" aria-label={`Person ${i + 1}`} />
              <span className="block rounded-[6px] px-4 text-[1.75rem] leading-[3rem] text-soft peer-checked:bg-wash peer-checked:text-ink peer-checked:shadow-[inset_0_0_0_2px_var(--color-ink)] peer-focus-visible:outline-3 hover:text-ink" style={{ fontFamily: `"Hand ${h}"` }}>Person {i + 1}</span>
            </label>
          ))}
        </div>
      </fieldset>
    </div>
  );
}
