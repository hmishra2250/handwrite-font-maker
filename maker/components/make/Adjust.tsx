"use client";

import { adjust, useStudio } from "@/lib/studio/store";
import { DEFAULTS, type Settings } from "@/lib/types";
import { Slider } from "./Slider";

type Dial = { key: "weight" | "neat" | "spacing" | "wordSpace" | "slant"; name: string; from: string; to: string; min: number; max: number; step: number; says: (v: number) => string };
const DIALS: Dial[] = [
  { key: "weight", name: "Thickness", from: "Thin", to: "Thick", min: -1, max: 1, step: 0.05, says: (v) => (v ? `${Math.round(Math.abs(v) * 100)} % ${v < 0 ? "thinner" : "thicker"}` : "As written") },
  { key: "neat", name: "Neatness", from: "As written", to: "Very neat", min: 0, max: 1, step: 0.05, says: (v) => `${Math.round(v * 100)} %` },
  { key: "spacing", name: "Space between letters", from: "Tight", to: "Wide", min: -60, max: 120, step: 2, says: (v) => (v ? `${v > 0 ? "+" : "−"}${Math.abs(v)}` : "As written") },
  { key: "wordSpace", name: "Space between words", from: "Small", to: "Large", min: 0.5, max: 2, step: 0.05, says: (v) => (v === 1 ? "As written" : `${Math.round(v * 100)} %`) },
  { key: "slant", name: "Lean", from: "Left", to: "Right", min: -15, max: 15, step: 1, says: (v) => (v ? `${Math.abs(v)}° to the ${v < 0 ? "left" : "right"}` : "As written") },
];

export function Adjust() {
  const settings = useStudio((s) => s.work!.project.settings), changed = (Object.keys(DEFAULTS) as (keyof Settings)[]).some((k) => settings[k] !== DEFAULTS[k]);
  return (
    <div className="space-y-5">
      {DIALS.map((d) => (
        <div key={d.key}>
          <div className="flex justify-between gap-4">
            <label htmlFor={d.key} className="font-bold">{d.name}</label>
            <span className="text-soft">{d.says(settings[d.key])}</span>
          </div>
          <Slider id={d.key} min={d.min} max={d.max} step={d.step} value={settings[d.key]} says={d.says(settings[d.key])} onChange={(v) => adjust({ [d.key]: v })} />
          <div className="-mt-1 flex justify-between text-small text-soft" aria-hidden="true"><span>{d.from}</span><span>{d.to}</span></div>
        </div>
      ))}
      <Switch checked={settings.vary} onChange={(vary) => adjust({ vary })} name="Vary repeated letters" help="Takes turns between your different writings of a letter, so that text looks written and not typed." />
      <Switch checked={settings.fill} onChange={(fill) => adjust({ fill })} name="Make up missing letters" help="Fills gaps with letters in your style until you write them yourself." />
      <button className="link" disabled={!changed} hidden={!changed} onClick={() => adjust(DEFAULTS)}>Back to how it was</button>
    </div>
  );
}

function Switch({ checked, onChange, name, help }: { checked: boolean; onChange: (v: boolean) => void; name: string; help: string }) {
  return (
    <label className="grid cursor-pointer grid-cols-[1.75rem_1fr] gap-x-3">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="mt-1 size-6 accent-ink" />
      <span><span className="font-bold">{name}</span><span className="block text-small text-soft">{help}</span></span>
    </label>
  );
}
