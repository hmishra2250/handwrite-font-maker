import { useCallback, useEffect, useRef, useState } from "react";
import type { CardImage } from "@/lib/cards/options";
import { readCardPhoto } from "@/lib/cards/photo";
import { PhotoButton } from "./PhotoInput";
import { Slider } from "./Slider";

const CAPACITY = 6;
const ACCEPT = "image/jpeg,image/png,image/webp";
const release = (canvas: HTMLCanvasElement) => { canvas.width = canvas.height = 1; };

export function useCardPhoto() {
  const [photos, setPhotos] = useState<(CardImage | undefined)[]>(() => Array(CAPACITY).fill(undefined));
  const [loading, setLoading] = useState(false), [problem, setProblem] = useState("");
  const current = useRef(photos), request = useRef(0), busy = useRef(false), retired = useRef<HTMLCanvasElement[]>([]);
  useEffect(() => {
    for (const canvas of retired.current.splice(0)) release(canvas);
  }, [photos]);
  useEffect(() => () => {
    request.current++;
    for (const photo of current.current) if (photo) release(photo.canvas);
    for (const canvas of retired.current.splice(0)) release(canvas);
  }, []);

  function publish(next: (CardImage | undefined)[]) {
    for (const old of current.current) {
      if (old && !next.some(photo => photo?.canvas === old.canvas)) retired.current.push(old.canvas);
    }
    current.current = next;
    setPhotos(next);
  }
  const cancel = useCallback(() => {
    request.current++;
    if (busy.current) setProblem("Opening your photos was stopped. Choose the missing ones again.");
    busy.current = false;
    setLoading(false);
  }, []);
  function remove(index?: number) {
    cancel();
    publish(current.current.map((photo, i) => index === undefined || i === index ? undefined : photo));
    setProblem("");
  }
  async function read(files: File[], slots: number[]) {
    if (!files.length || !slots.length) return;
    const ticket = ++request.current;
    busy.current = true;
    setLoading(true);
    setProblem(files.length > slots.length ? `This design has room for ${slots.length} more photo${slots.length === 1 ? "" : "s"}. Only the first ${slots.length} will be opened.` : "");
    for (let n = 0; n < Math.min(files.length, slots.length); n++) {
      try {
        const canvas = await readCardPhoto(files[n]);
        if (ticket !== request.current) { release(canvas); return; }
        const next = [...current.current];
        next[slots[n]] = { canvas, x: .5, y: .5 };
        publish(next);
      } catch (error) {
        if (ticket !== request.current) return;
        setProblem(error instanceof Error ? error.message : "Couldn’t open this photo.");
      }
      if (ticket !== request.current) return;
    }
    if (ticket === request.current) { busy.current = false; setLoading(false); }
  }
  function choose(files: FileList | File[], count: number) {
    const visible = Math.max(0, Math.min(CAPACITY, Math.trunc(count)));
    const missing = Array.from({ length: visible }, (_, i) => i).filter(i => !current.current[i]);
    return read(Array.from(files), missing.length ? missing : Array.from({ length: visible }, (_, i) => i));
  }
  function replace(index: number, file: File) {
    if (index >= 0 && index < CAPACITY) return read([file], [index]);
  }
  function move(index: number, target: number) {
    if (index < 0 || target < 0 || index >= CAPACITY || target >= CAPACITY) return;
    cancel();
    const next = [...current.current];
    [next[index], next[target]] = [next[target], next[index]];
    publish(next);
  }
  function crop(index: number, axis: "x" | "y", value: number) {
    const photo = current.current[index];
    if (!photo || !Number.isFinite(value)) return;
    const next = [...current.current];
    next[index] = { ...photo, [axis]: Math.max(0, Math.min(1, value)) };
    publish(next);
  }
  return { photos, loading, problem, choose, replace, remove, move, crop, cancel, setProblem,
    dirty: loading || photos.some(Boolean) };
}

function PhotoPreview({ photo }: { photo: CardImage }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current!, g = canvas.getContext("2d");
    if (!g) return;
    const image = photo.canvas, scale = Math.max(120 / image.width, 96 / image.height);
    g.clearRect(0, 0, 120, 96);
    g.drawImage(image, (120 - image.width * scale) * photo.x, (96 - image.height * scale) * photo.y, image.width * scale, image.height * scale);
  }, [photo]);
  return <canvas ref={ref} width={120} height={96} className="h-16 w-20 shrink-0 rounded-sm" aria-hidden="true" />;
}

type Source = ReturnType<typeof useCardPhoto>;
export function CardPhoto({ source, count = 1 }: { source: Source; count?: number }) {
  const visible = Math.max(0, Math.min(CAPACITY, Math.trunc(count)));
  const hidden = source.photos.slice(visible).filter(Boolean).length;
  const cancel = source.cancel;
  useEffect(() => { cancel(); }, [visible, cancel]);
  if (!visible) return hidden ? <p className="text-small text-soft" role="status">Your {hidden} photo{hidden === 1 ? " is" : "s are"} kept while you try this design. They won’t be exported.</p> : null;
  const filled = source.photos.slice(0, visible).filter(Boolean).length;
  return <div className="rounded-control border border-rule bg-paper p-3" data-photo="">
    {visible > 1 && <div className="mb-3 flex flex-wrap items-center gap-3">
      <p className="font-bold">{filled} of {visible} photos</p>
      <label className="link cursor-pointer focus-within:outline-2 focus-within:outline-ink">
        <input type="file" multiple accept={ACCEPT} className="sr-only" onChange={e => {
          const files = Array.from(e.target.files ?? []);
          e.target.value = "";
          void source.choose(files, visible);
        }} />Choose photos
      </label>
    </div>}
    <div className="space-y-3">
      {Array.from({ length: visible }, (_, index) => {
        const photo = source.photos[index], suffix = visible === 1 ? "" : ` ${index + 1}`;
        return <div key={index} className="border-b border-rule pb-3 last:border-0 last:pb-0" data-slot={index}
          onDrop={event => {
            event.stopPropagation();
            event.preventDefault();
            const files = event.dataTransfer.files;
            if (files.length === 1) void source.replace(index, files[0]);
            else source.setProblem("Drop one photo here. Drop several on the card preview.");
          }}>
          <div className="flex flex-wrap items-center gap-3">
            {photo && <PhotoPreview photo={photo} />}
            <PhotoButton onFile={file => void source.replace(index, file)} accept={ACCEPT} quiet disabled={source.loading}>
              {photo ? `Replace photo${suffix}` : `Choose photo${suffix}`}
            </PhotoButton>
            {(photo || (visible === 1 && source.loading)) && <button className="link" disabled={source.loading && visible > 1} onClick={() => source.remove(index)}>Remove photo{suffix}</button>}
          </div>
          {photo && <div className="mt-2 grid grid-cols-2 gap-x-4 gap-y-2 text-small">
            {(["x", "y"] as const).map(axis => <label key={axis}>
              {axis === "x" ? "Left / right" : "Up / down"}
              <Slider min={0} max={100} value={Math.round(photo[axis] * 100)}
                aria-label={`Photo ${index + 1} ${axis === "x" ? "horizontal" : "vertical"} crop`}
                className="block min-h-8 w-full" onChange={v => source.crop(index, axis, v / 100)} />
            </label>)}
            {visible > 1 && <div className="col-span-2 flex flex-wrap gap-4">
              <button className="link" disabled={index === 0 || source.loading} aria-label={`Move photo ${index + 1} earlier`} onClick={() => source.move(index, index - 1)}>Move earlier</button>
              <button className="link" disabled={index === visible - 1 || source.loading} aria-label={`Move photo ${index + 1} later`} onClick={() => source.move(index, index + 1)}>Move later</button>
            </div>}
          </div>}
        </div>;
      })}
    </div>
    <p className="mt-2 text-small text-soft">Your photos stay on this device. Adjust their position and check the card preview before saving.</p>
    {hidden > 0 && <p className="text-small text-soft">{hidden} extra photo{hidden === 1 ? " is" : "s are"} kept for other designs and won’t be exported.</p>}
    {source.loading && <p role="status">Opening photo…</p>}
    {source.problem && <p role="alert" className="text-bad">{source.problem}</p>}
  </div>;
}
