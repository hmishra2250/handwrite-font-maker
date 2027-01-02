"use client";

import { useId, useState, useSyncExternalStore } from "react";
import Link from "@/components/site/Link";
import { ask, pack } from "@/lib/studio/client";
import { hand, readyForCard } from "@/lib/studio/hand";
import { now, useStudio } from "@/lib/studio/store";
import { systemHere } from "./install";
import { fileName, saveFile } from "./save";

const never = () => () => {};
const destinations = {
  canva: { title: "Canva", steps: "On Canva Free, upload a transparent words PNG to your design. Canva Pro, Teams, Business, Education and Nonprofits can also take the TTF, under Brand → Fonts." },
  goodnotes: { title: "Goodnotes", steps: "On iPhone, iPad or Mac, install the TTF as a system font, reopen Goodnotes and choose it for a text box. A transparent PNG can also become a reusable Element." },
  procreate: { title: "Procreate", steps: "On iPad, save the TTF to Files. In Procreate, add text, open Edit Style and use Import Font. Insert a transparent PNG to keep these exact words as artwork." },
  figma: { title: "Figma", steps: "On Windows or Mac, install the TTF and reopen Figma. Browser users also need the Figma font installer. You can place a transparent PNG as an image on any supported device." },
  cricut: { title: "Cricut Design Space", steps: "Install the TTF on your supported device, reopen Design Space and select it from System fonts. This font has outlined letters, so a pen follows their edges." },
  office: { title: "Word and PowerPoint", steps: "On Windows or Mac, install the TTF and reopen the desktop app. Choose its name in the font list. A transparent PNG works for a fixed signature or heading when a font cannot be installed." },
  adobe: { title: "Adobe Express", steps: "Eligible Premium, Teams and Enterprise users can upload a TTF through the font picker. On other plans, add a transparent PNG as an image." },
} as const;
type Destination = keyof typeof destinations;

/** A font download belongs to the exact project revision that requested it. */
export async function savePortableFont() {
  const project = now().work?.project, before = hand.get();
  if (!project || !readyForCard(before, project.id)) throw new Error("Wait for your handwriting to finish loading.");
  const { file } = await ask("font", { project: pack(project), format: "ttf", whole: true });
  const after = hand.get();
  if (now().work?.project !== project || !readyForCard(after, project.id) || after.generation !== before.generation) {
    throw new Error("Your font changed while the file was being made. Download it again.");
  }
  saveFile(file, `${fileName(project.name)}.ttf`, "font/ttf");
}

/** Local downloads with destination instructions. Opening this panel sends no files. */
export function Destinations({ picture, imageProblem }: { picture: () => Promise<void>; imageProblem: string }) {
  const [open, setOpen] = useState(false), [destination, setDestination] = useState<Destination>("canva");
  const [busy, setBusy] = useState(false), [status, setStatus] = useState("");
  const projectId = useStudio(s => s.work!.project.id), font = hand.use();
  const device = useSyncExternalStore(never, systemHere, () => "windows" as const), id = useId();
  const ready = readyForCard(font, projectId);
  const save = async (go: () => Promise<void>) => {
    if (busy) return;
    setBusy(true); setStatus("");
    try { await go(); setStatus("Save requested. Find the file in your downloads, then add it in the other app."); }
    catch (e) { setStatus(e instanceof Error ? e.message : "Couldn’t save the file. Please try again."); }
    finally { setBusy(false); }
  };
  return <section className="no-print border-t border-rule bg-paper px-4 py-2 sm:px-6">
    <button className="link min-h-11" aria-expanded={open} aria-controls={id} onClick={() => setOpen(v => !v)}>Use in Canva</button>
    <span className="ml-3 text-small text-soft">Also Goodnotes, Procreate and more</span>
    {open && <div id={id} className="max-w-2xl space-y-3 pb-3">
      <label className="flex flex-wrap items-center gap-2">Use my handwriting in
        <select className="field h-11 py-0" value={destination} onChange={e => { setDestination(e.target.value as Destination); setStatus(""); }}>
          {Object.entries(destinations).map(([value, item]) => <option key={value} value={value}>{item.title}</option>)}
        </select>
      </label>
      <p className="text-small">{destinations[destination].steps}</p>
      {device === "iphone" && <p className="text-small">On iPhone or iPad, downloaded files are in Files → Downloads. Font installation steps are in the <Link href="/guides/iphone-and-ipad/">device guide</Link>.</p>}
      {device === "android" && <p className="text-small">On Android, use the image route when the destination has no font import. Downloaded files are in your Files app.</p>}
      <p className="text-small text-soft">Save here, then upload or import the file yourself. Nothing is sent to another service by these buttons. A PNG keeps these words as a picture. The TTF lets you type new words.</p>
      <div className="flex flex-wrap gap-4">
        <button className="button button-quiet" disabled={busy || !ready} onClick={() => void save(savePortableFont)}>Download editable font (.ttf)</button>
        <button className="link" disabled={busy || !ready || !!imageProblem} onClick={() => void save(picture)}>Save transparent words PNG</button>
      </div>
      {(!ready || imageProblem) && <p className="text-small text-soft">{!ready ? "Preparing your handwriting…" : imageProblem}</p>}
      {status && <p className="text-small" role="status">{status}</p>}
      <Link className="link text-small" href="/guides/use-your-handwriting/">All destination instructions and file choices</Link>
    </div>}
  </section>;
}
