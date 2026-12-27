"use client";

import { useEffect, useRef, useState } from "react";
import type { Page } from "@/lib/studio/ask";
import type { Box } from "@/lib/types";

const scans = new Map<string, Promise<ImageBitmap>>();
/** The picture of a page, opened once. */
export const scanOf = (p: Page) => scans.get(p.id) ?? scans.set(p.id, createImageBitmap(p.scan)).get(p.id)!;

/** The place of a letter on its page with some of what is around it. */
const around = (page: Page, b: Box, room: number) => {
  const side = Math.round(Math.max(b.w, b.h, (page.bits?.pen ?? 4) * 8) + 2 * room), x = Math.round(b.x + b.w / 2 - side / 2), y = Math.round(b.y + b.h / 2 - side / 2);
  return { x, y, side };
};

/**
 * A letter as it is on the page. The bits of ink that belong to it are violet, the rest is pale. With `onChange`, a tap on
 * a bit adds it or takes it away.
 */
export function OnPage({ page, box, ids, onChange, label }: { page: Page; box: Box; ids?: number[]; onChange?: (ids: number[]) => void; label: string }) {
  const canvas = useRef<HTMLCanvasElement>(null), [start] = useState(box), room = page.kind === "sheet" ? 6 : Math.max(start.w, start.h) * (onChange ? 0.5 : 0.3), view = around(page, start, room), key = ids?.join();
  useEffect(() => {
    let gone = false;
    void scanOf(page).then((scan) => {
      const c = canvas.current, g = c?.getContext("2d");
      if (gone || !c || !g) return;
      const small = new OffscreenCanvas(view.side, view.side), s = small.getContext("2d", { willReadFrequently: true })!;
      s.drawImage(scan, -view.x, -view.y);
      if (page.bits && ids) {
        const data = s.getImageData(0, 0, view.side, view.side), d = data.data, { map } = page.bits, mine = new Set(ids);
        for (let y = 0; y < view.side; y++) for (let x = 0; x < view.side; x++) {
          const X = x + view.x, Y = y + view.y, i = (y * view.side + x) * 4, at = X >= 0 && Y >= 0 && X < page.w && Y < page.h ? Y * page.w + X : -1;
          if (at < 0 || !d[i + 3]) continue;
          // Soft edges belong to the bit next to them.
          const id = map[at] || map[at - 1] || map[at + 1] || map[at - page.w] || map[at + page.w];
          const [r, G, b] = mine.has(id) ? [64, 41, 159] : [190, 187, 214];
          d[i] = r, d[i + 1] = G, d[i + 2] = b;
        }
        s.putImageData(data, 0, 0);
      }
      c.width = c.height = 480;
      g.imageSmoothingQuality = "high";
      g.clearRect(0, 0, 480, 480);
      g.drawImage(small, 0, 0, 480, 480);
    });
    return () => void (gone = true);
    // The box stays as it was when the editor opened, so that the picture does not jump while bits are changed.
  }, [page, key, view.side, view.x, view.y, ids]);

  const tap = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!onChange || !page.bits || !ids) return;
    const r = e.currentTarget.getBoundingClientRect(), x = Math.floor(view.x + ((e.clientX - r.left) / r.width) * view.side), y = Math.floor(view.y + ((e.clientY - r.top) / r.height) * view.side), { map } = page.bits, reach = Math.ceil(view.side * 0.06);
    let best = 0, near = Infinity;
    for (let v = -reach; v <= reach; v++) for (let u = -reach; u <= reach; u++) {
      const X = x + u, Y = y + v, id = X >= 0 && Y >= 0 && X < page.w && Y < page.h ? map[Y * page.w + X] : 0, d = u * u + v * v;
      if (id && d < near) (best = id), (near = d);
    }
    if (best) turn(best);
  };
  const turn = (id: number) => onChange?.(ids!.includes(id) ? ids!.filter((i) => i !== id) : [...ids!, id]);
  // The same bits as buttons, for the keyboard only: a finger hits the ink itself better than a box around it.
  const near = (onChange && page.bits?.list.map(({ box: [x0, y0, x1, y1] }, i) => ({ id: i + 1, x: x0 - view.x, y: y0 - view.y, w: x1 - x0 + 1, h: y1 - y0 + 1 })).filter((b) => b.x + b.w > 0 && b.y + b.h > 0 && b.x < view.side && b.y < view.side).sort((a, b) => a.x - b.x)) || [], part = (v: number) => `${(100 * v) / view.side}%`;
  return (
    <div className="relative overflow-hidden rounded-sheet border border-rule">
      <canvas ref={canvas} role="img" aria-label={label} onClick={tap} className={`block aspect-square w-full bg-paper ${onChange ? "cursor-pointer" : ""}`} />
      {near.map((b, i) => <button key={b.id} aria-pressed={ids!.includes(b.id)} aria-label={`Part ${i + 1} of ${near.length}`} onClick={() => turn(b.id)} className="pointer-events-none absolute" style={{ left: part(b.x), top: part(b.y), width: part(b.w), height: part(b.h) }} />)}
    </div>
  );
}
