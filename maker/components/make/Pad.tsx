"use client";

import { useEffect, useRef, useState } from "react";
import { strokeRing } from "@/lib/pen";
import { LINES, type Vec } from "@/lib/types";

/** What the pad shows, in font units: tails and tall letters both fit, with room to write large. */
export const VIEW = { x: -350, y: -330, w: 1300, h: 1300 } as const;
export const PEN = 54;

/** A square with the lines of a school book to write one letter on, with a finger, a pen or a mouse. Points are in font units. */
export function Pad({ hint, label, strokes, onStroke, pen = PEN }: { /** Shown faintly until the pen lands. */ hint: string; label: string; strokes: Vec[][]; onStroke: (s: Vec[]) => void; pen?: number }) {
  const box = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), live = useRef<{ id: number; type: string; rect: DOMRect; points: Vec[] } | null>(null);
  const lastPen = useRef(0), frame = useRef(0), done = useRef({ strokes, pen }), [drawing, setDrawing] = useState(false);

  const paint = () => {
    frame.current = 0;
    const c = canvas.current, g = c?.getContext("2d");
    if (!c || !g) return;
    const k = c.width / VIEW.w, { strokes, pen } = done.current;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, c.width, c.height);
    g.setTransform(k, 0, 0, -k, -VIEW.x * k, (VIEW.y + VIEW.h) * k);
    g.fillStyle = "#40299f";
    for (const s of live.current?.points.length ? [...strokes, live.current.points] : strokes) {
      g.beginPath();
      strokeRing(s, pen).forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
      g.fill();
    }
  };
  useEffect(() => {
    done.current = { strokes, pen };
    paint();
  });
  useEffect(() => {
    const c = canvas.current!, size = new ResizeObserver(() => {
      c.width = c.height = Math.max(1, Math.round(c.clientWidth * Math.min(3, window.devicePixelRatio || 1)));
      paint();
    });
    size.observe(c);
    // React's own touch listeners cannot stop the page from scrolling, zooming or showing the magnifier.
    const el = box.current!, stop = (e: Event) => e.cancelable && e.preventDefault(), types = ["touchstart", "touchmove", "touchend", "gesturestart", "dblclick", "dragstart"];
    types.forEach((t) => el.addEventListener(t, stop, { passive: false }));
    return () => {
      size.disconnect();
      types.forEach((t) => el.removeEventListener(t, stop));
    };
  }, []);

  const add = (e: PointerEvent) => {
    const s = live.current;
    if (!s) return;
    const x = VIEW.x + ((e.clientX - s.rect.left) / s.rect.width) * VIEW.w, y = VIEW.y + VIEW.h - ((e.clientY - s.rect.top) / s.rect.height) * VIEW.h, last = s.points[s.points.length - 1];
    if (last && Math.hypot(last[0] - x, last[1] - y) < 2) return;
    s.points.push([x, y]);
    frame.current ||= requestAnimationFrame(paint);
  };
  const finish = (e: React.PointerEvent) => {
    const s = live.current;
    if (!s || s.id !== e.pointerId) return;
    live.current = null;
    setDrawing(false);
    if (s.type === "pen") lastPen.current = e.timeStamp;
    if (s.points.length) onStroke(s.points);
  };
  const line = (y: number, strong = false) => <line key={y} x1={VIEW.x} x2={VIEW.x + VIEW.w} y1={-y} y2={-y} stroke={strong ? "var(--color-ink)" : "var(--color-rule)"} strokeWidth={strong ? 5 : 3} />;
  return (
    <div
      ref={box} data-pad className="relative aspect-square w-full touch-none select-none overflow-hidden rounded-sheet bg-paper shadow-[inset_0_0_0_2px_var(--color-rule)]"
      onContextMenu={(e) => e.preventDefault()}
      onPointerDown={(e) => {
        if (e.pointerType === "mouse" && e.button) return;
        // A hand that rested on the screen before the pen came down was no stroke.
        if (live.current && !(e.pointerType === "pen" && live.current.type === "touch")) return;
        // A resting palm arrives as a touch right after the pen.
        if (e.pointerType === "touch" && lastPen.current && e.timeStamp - lastPen.current < 1500) return;
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        live.current = { id: e.pointerId, type: e.pointerType, rect: e.currentTarget.getBoundingClientRect(), points: [] };
        setDrawing(true);
        add(e.nativeEvent);
      }}
      onPointerMove={(e) => {
        if (live.current?.id !== e.pointerId) return;
        const all = e.nativeEvent.getCoalescedEvents?.() ?? [];
        (all.length ? all : [e.nativeEvent]).forEach(add);
      }}
      onPointerUp={finish}
      // The system cancels a touch that it takes for the palm, or that became a gesture. That is no ink.
      onPointerCancel={(e) => { if (live.current?.id === e.pointerId) (live.current = null, setDrawing(false), paint()); }}
    >
      <svg viewBox={`${VIEW.x} ${-VIEW.y - VIEW.h} ${VIEW.w} ${VIEW.h}`} aria-hidden="true" className="absolute inset-0 size-full">
        {[LINES.cap, LINES.xHeight, LINES.descender].map((y) => line(y))}
        {line(0, true)}
        {/* It goes as soon as the pen lands, so that nobody ends up tracing a printed letter. */}
        <text x={VIEW.x + VIEW.w / 2} y="0" textAnchor="middle" fontSize="1010" fill="var(--color-ink)" opacity={drawing || strokes.length ? 0 : 0.13} className="transition-opacity duration-100">{hint}</text>
      </svg>
      <canvas ref={canvas} role="img" aria-label={`${label}. ${strokes.length ? `${strokes.length} ${strokes.length === 1 ? "stroke" : "strokes"} drawn.` : "Empty."}`} className="absolute inset-0 size-full" />
    </div>
  );
}
