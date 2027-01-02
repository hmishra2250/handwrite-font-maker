"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import Link from "@/components/site/Link";
import { familyName, freeName, LONGEST_NAME } from "@/lib/font/names";
import { shelf } from "@/lib/studio/shelf";
import { hand } from "@/lib/studio/hand";
import { rename, sign, undo, useStudio } from "@/lib/studio/store";
import { once } from "./bits";
import { guideFor, stepsFor, SYSTEMS, systemHere, wayHere, type System, type Way } from "./install";
import { OtherApp } from "./OtherApp";
import { FontBackup } from "./FontBackup";
import { installOnIphone, saveFamily, saveFont } from "./save";

const never = () => () => {};
export function Download() {
  // A font that the page itself cannot show would not open anywhere else either.
  const { broken } = hand.use();
  const { id, name, author = "" } = useStudio((s) => s.work!.project), [others, setOthers] = useState<string[]>([]), [busy, setBusy] = useState(""), [failed, setFailed] = useState(false), [done, setDone] = useState(false);
  const here = useSyncExternalStore(never, systemHere, () => "windows" as System), [picked, setPicked] = useState<System | null>(null), system = picked ?? here, apple = here === "iphone", shown = familyName(name), free = freeName(name, others);
  const usual = useSyncExternalStore(never, wayHere, () => "away" as Way), [went, setWent] = useState<Way | null>(null), toIphone = () => installOnIphone().then(setWent);
  useEffect(() => void shelf().then((all) => setOthers(all.filter((w) => w.project.id !== id).map((w) => w.project.name))), [id]);
  const run = (key: string, go: () => Promise<void>) => once(async () => {
    setBusy(key);
    setFailed(false);
    await go().then(() => setDone(true), (e) => (console.error(e), setFailed(true)));
    setBusy("");
  });
  const other = (key: string, label: string, help: string, go: () => Promise<void>) => (
    <li className="border-t border-fine py-2"><button className="link" disabled={!!busy || broken} onClick={run(key, go)}>{busy === key ? "Preparing the file" : label}</button><span className="block text-small text-soft">{help}</span></li>
  );
  return (
    <div className="space-y-6">
      <OtherApp />
      {here === "android" && <p className="rounded-control bg-mark/45 p-4">Android has no place for fonts of your own. Type your words on the paper and save them as a picture. You can send that or put it into other apps. Some apps, such as Phonto, also open the font file.</p>}
      <div>
        <label htmlFor="font-name" className="font-bold">Name of the font</label>
        <input id="font-name" value={name} maxLength={60} onChange={(e) => rename(e.target.value)} className="field mt-1 w-full" autoComplete="off" />
        {shown !== name.trim() && <p className="mt-1 text-small text-soft">Programs will list it as “{shown}”.{name.length > LONGEST_NAME ? ` Names can have ${LONGEST_NAME} characters.` : ""}</p>}
        {free !== name && <p className="mt-1 text-small text-soft">Another of your fonts has this name, or one that programs cut to the same. On a computer, one would take the place of the other. <button className="link" onClick={() => rename(free)}>Call this one “{free}”</button></p>}
      </div>
      <div>
        <label htmlFor="author" className="font-bold">Your name <span className="font-medium text-soft">(optional, kept inside the font file)</span></label>
        <input id="author" value={author} maxLength={60} onChange={(e) => sign(e.target.value)} className="field mt-1 w-full" autoComplete="name" />
      </div>
      <div>
        {broken && <p role="alert" className="mb-3 rounded-control bg-mark p-3">The last change broke the font, so it cannot be saved like this. <button className="link" onClick={undo}>Undo it</button></p>}
        {apple ? <button className="button w-full" disabled={!!busy || broken} onClick={run("iphone", toIphone)}>{busy ? "Preparing the font" : "Install on this iPhone or iPad"}</button> : <button className="button w-full" disabled={!!busy || broken} onClick={run("ttf", () => saveFont("ttf"))}>{busy === "ttf" ? "Preparing the font" : "Download font"}</button>}
        {failed && <p role="alert" className="mt-2 text-bad">The file could not be made. Keep this page open, check that you are online, and try again.</p>}
        <p className="mt-2 text-small text-soft">The font is yours. Use it for anything, also in things you sell.</p>
        <p className="mt-2 text-small"><Link href="/guides/use-your-handwriting/">Use your font in Canva, Goodnotes, Procreate and other apps</Link>. The paper also has a <strong>Use in Canva</strong> button for transparent words.</p>
      </div>
      <section aria-live="polite">
        <h2 className="font-bold">{done ? "Downloaded. Now install it" : "How to install it"}</h2>
        <label className="mt-1 flex items-center gap-2">For <select value={system} onChange={(e) => setPicked(e.target.value as System)} className="field h-11 py-0">{Object.entries(SYSTEMS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
        <ol className="mt-2 list-decimal space-y-1 pl-6">{stepsFor(system, went ?? usual).map((s) => <li key={s}>{s}</li>)}</ol>
        {guideFor(system) && <Link className="link inline-flex items-center" href={`/guides/${guideFor(system)}/`}>Read the full guide</Link>}
      </section>
      <section>
        <h2 className="font-bold">Other files</h2>
        <ul className="mt-1">
          {apple && other("ttf", "Font file (.ttf)", "For apps that open font files themselves, such as Procreate.", () => saveFont("ttf"))}
          {other("family", "Light, regular and bold", "Three weights in every format, in one zip file.", saveFamily)}
          {other("otf", "OpenType (.otf)", "The most exact curves, for design programs.", () => saveFont("otf"))}
          {other("woff2", "For websites (.woff2)", "Small and quick to load.", () => saveFont("woff2"))}
          {!apple && other("iphone", "For iPhone and iPad (.mobileconfig)", "Send it to the device, for example with AirDrop or by email, and open it there.", toIphone)}
          <li className="border-t border-fine py-2"><FontBackup label="Your work as a file" /><span className="block text-small text-soft">An editable backup for another device.</span></li>
        </ul>
      </section>
    </div>
  );
}
