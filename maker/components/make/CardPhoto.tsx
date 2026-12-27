import { useEffect, useRef, useState } from "react";
import { readCardPhoto } from "@/lib/cards/photo";
import { PhotoButton } from "./PhotoInput";

export function useCardPhoto() {
  const [photo, setPhoto] = useState<HTMLCanvasElement>(), [loading, setLoading] = useState(false);
  const [problem, setProblem] = useState("");
  const request = useRef(0);
  useEffect(() => () => { request.current++; }, []);
  useEffect(() => () => {
    if (photo) photo.width = photo.height = 1;
  }, [photo]);
  function remove() {
    request.current++;
    setPhoto(undefined);
    setProblem("");
    setLoading(false);
  }
  async function choose(file: File) {
    const ticket = ++request.current;
    setLoading(true);
    setProblem("");
    try {
      const source = await readCardPhoto(file);
      if (ticket === request.current) setPhoto(source);
      else source.width = source.height = 1;
    } catch (e) {
      if (ticket === request.current) setProblem(e instanceof Error ? e.message : "Couldn’t open this photo.");
    } finally {
      if (ticket === request.current) setLoading(false);
    }
  }
  return { photo, loading, problem, choose, remove, setProblem };
}

export function CardPhoto({ source }: { source: ReturnType<typeof useCardPhoto> }) {
  return <div className="rounded-control border border-rule bg-paper p-3" data-photo="">
    <div className="flex flex-wrap items-center gap-3">
      <PhotoButton onFile={source.choose} accept="image/jpeg,image/png,image/webp" quiet>
        {source.photo ? "Replace photo" : "Choose photo"}
      </PhotoButton>
      {(source.photo || source.loading) && <button className="link" onClick={source.remove}>Remove photo</button>}
    </div>
    <p className="mt-1 text-small text-soft">Your photo stays on this device. Check the crop before saving.</p>
    {source.loading && <p role="status">Opening photo…</p>}
    {source.problem && <p role="alert" className="text-bad">{source.problem}</p>}
  </div>;
}
