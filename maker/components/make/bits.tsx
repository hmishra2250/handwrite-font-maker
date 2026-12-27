import type { MouseEvent } from "react";
import type { Ink, Letter } from "@/lib/types";

/** For people who double-click everything: the second click must not hit what the first one has just brought up. */
export const once = (go: () => void) => (e: MouseEvent) => void (e.detail < 2 && go());

/** Ink as the outline of an SVG path, with y pointing down as on screen. */
export const inkPath = (ink: Ink) => ink.map((r) => "M" + r.map(([x, y]) => `${x.toFixed(1)} ${(-y).toFixed(1)}`).join("L") + "Z").join("");

/** One writing of a letter, standing on its line. `tweak` moves and scales it the way the font does. */
export function Glyph({ ink, tweak, lines = false, className = "", label }: { ink: Ink; tweak?: Letter["tweak"]; lines?: boolean; className?: string; label?: string }) {
  const by = tweak?.scale ?? 1, up = tweak?.dy ?? 0, all = ink.flat(), room = lines ? 120 : 40, right = Math.max(1, ...all.map((p) => p[0])) * by;
  // The same frame for every letter, so that small ones look small, unless a tail or a tall stroke would be cut off.
  const top = Math.max(830, ...all.map((p) => p[1] * by + up + room)), side = top - Math.min(-300, ...all.map((p) => p[1] * by + up - room)), w = Math.max(lines ? side : side * 0.62, right + room * 2), x = (right - w) / 2;
  return (
    <svg viewBox={`${x} ${-top} ${w} ${side}`} className={className} role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      {lines && [0, 440, 700, -220].map((y) => <line key={y} x1={x - 2000} x2={x + w + 2000} y1={-y} y2={-y} stroke={y ? "var(--color-rule)" : "var(--color-ink)"} strokeWidth={y ? 5 : 7} />)}
      <path d={inkPath(ink)} fill="currentColor" transform={tweak && `translate(0 ${-up}) scale(${by})`} />
    </svg>
  );
}
