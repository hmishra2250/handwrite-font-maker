"use client";

import { useRef, useState } from "react";

type Props = { id?: string; min: number; max: number; step?: number; value: number; onChange: (v: number) => void; says?: string; className?: string; "aria-label"?: string };
/**
 * A slider that a thumb can scroll across. Browsers move it as soon as it is touched, so a change by touch waits until the
 * finger has moved sideways or was lifted. When the finger scrolls the page instead, the browser cancels the touch and
 * nothing has happened.
 */
export function Slider({ value, onChange, says, ...rest }: Props) {
  const touch = useRef<{ x: number; sure: boolean } | null>(null), waiting = useRef<number | null>(null), [shown, setShown] = useState<number | null>(null);
  const settle = (keep: boolean) => {
    const v = waiting.current;
    touch.current = waiting.current = null;
    setShown(null);
    if (keep && v !== null) onChange(v);
  };
  return (
    <input
      {...rest} type="range" value={shown ?? value} aria-valuetext={says}
      onPointerDown={(e) => { if (e.pointerType === "touch") touch.current = { x: e.clientX, sure: false }; }}
      onPointerMove={(e) => {
        if (!touch.current || touch.current.sure || Math.abs(e.clientX - touch.current.x) < 8) return;
        touch.current.sure = true;
        if (waiting.current !== null) onChange(waiting.current);
        waiting.current = null;
        setShown(null);
      }}
      onPointerUp={() => settle(true)} onPointerCancel={() => settle(false)}
      onChange={(e) => {
        const v = Number(e.target.value);
        if (!touch.current || touch.current.sure) return onChange(v);
        waiting.current = v;
        // Without this React would put the knob back at once, and the browser would lose the finger.
        setShown(v);
      }}
    />
  );
}
