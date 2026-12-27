import { useEffect, useRef, useState } from "react";
import { choices, designs, occasions, PHOTO, photoCount, type Design } from "@/lib/cards/options";
import { drawThumbnail } from "@/lib/cards/render";

function Thumbnail({ design }: { design: Design }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => { drawThumbnail(ref.current!, design); }, [design]);
  return <canvas ref={ref} className="mx-auto w-full max-w-16 rounded-sm shadow-sm" aria-hidden="true" />;
}

export function CardGallery({ design, select }: { design: Design; select: (id: Design) => void }) {
  const [kind, setKind] = useState(""), [occasion, setOccasion] = useState("");
  const [expanded, setExpanded] = useState(false);
  const rail = useRef<HTMLDivElement>(null);
  const matches = choices.filter(id => {
    const { photos, occasions } = designs[id];
    return (!kind || String(Math.min(photos, 2)) === kind) && (!occasion || occasions.includes(occasion));
  });
  useEffect(() => {
    const el = rail.current;
    if (!el) return;
    const current = el.querySelector<HTMLElement>("input:checked")?.parentElement;
    // Scroll only the gallery, keeping the preview and keyboard focus in place.
    el.scrollLeft = current ? current.offsetLeft - (el.clientWidth - current.clientWidth) / 2 : 0;
    el.scrollTop = current ? current.offsetTop - 5 : 0;
  }, [design, expanded, kind, occasion]);
  return <fieldset className="min-w-0">
    <legend className="font-bold">Choose a design</legend>
    {choices.length > 4 && <div className="my-1 flex flex-wrap items-center gap-2 text-small">
      {PHOTO && <select className="field min-h-10 min-w-0 flex-1 px-1" aria-label="Photo layout" value={kind} onChange={e => setKind(e.target.value)}>
        <option value="">All layouts</option>
        <option value="0">No photo</option>
        <option value="1">One photo</option>
        <option value="2">Collage</option>
      </select>}
      <select className="field min-h-10 min-w-0 flex-1 px-1" aria-label="Occasion" value={occasion} onChange={e => setOccasion(e.target.value)}>
        <option value="">All occasions</option>
        {occasions.map(o => <option key={o}>{o}</option>)}
      </select>
      {(occasion || kind) && <button className="link" onClick={() => { setKind(""); setOccasion(""); }}>Reset</button>}
    </div>}
    <div className="flex items-center justify-between gap-2 text-small">
      <span aria-live="polite">{designs[design].title} · {photoCount(designs[design].photos)}</span>
      {(expanded || matches.length > 3) && choices.length > 4 && <button className="link shrink-0" aria-expanded={expanded}
        onClick={() => setExpanded(!expanded)}>{expanded ? "One row" : `View all (${matches.length})`}</button>}
    </div>
    {!matches.length && <p role="status">No designs match. Reset the filters to see the whole collection.</p>}
    <div ref={rail} className={`card-gallery ${expanded ? "expanded" : ""}`}>
      {matches.map(d => <label key={d} className="card-choice relative">
        <input className="absolute inset-0 size-full cursor-pointer opacity-0" type="radio" name="design" aria-label={designs[d].title}
          checked={d === design} onChange={() => select(d)} />
        <Thumbnail design={d} /><span>{designs[d].title}</span>
        {designs[d].photos > 0 && <small>{photoCount(designs[d].photos)}</small>}
      </label>)}
    </div>
  </fieldset>;
}
