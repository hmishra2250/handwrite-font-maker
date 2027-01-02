import type { Vec } from "../types";
import type { Kit } from "./kit";
import { NOT_ABOVE } from "./measure";
import { beside, boxOf, levelled, mirrored, place, put, resized, stretched, turned, type Shape } from "./shape";

/** An accent with its near edge at y = 0 and its middle at x = 0. `joined` ones grow out of the letter. */
type Mark = { side: "top" | "bottom"; shape: Shape; joined?: boolean };

/** Accents as a hand draws them, for small letters 440 high. A repeated point is a sharp corner. */
const PATHS: Record<string, Vec[][]> = {
  "\u0300": [[[-58, 124], [-14, 72], [44, 0]]],
  "\u0301": [[[62, 130], [18, 74], [-48, 0]]],
  "\u0302": [[[-94, 0], [-50, 48], [-2, 104], [-2, 104], [44, 50], [90, 6]]],
  "\u0303": [[[-126, 16], [-86, 58], [-38, 60], [22, 24], [70, 16], [124, 66]]],
  "\u0306": [[[-92, 86], [-60, 22], [0, 0], [62, 22], [94, 90]]],
  "\u0309": [[[-46, 122], [-4, 156], [48, 128], [34, 80], [0, 50], [-2, 0]]],
  "\u030a": [[[12, 112], [-38, 96], [-54, 48], [-20, 2], [36, 10], [54, 58], [30, 104], [4, 114]]],
  "\u030b": [[[-10, 128], [-44, 68], [-88, 0]], [[104, 132], [68, 72], [22, 2]]],
  "\u030c": [[[-92, 104], [-46, 50], [0, 0], [0, 0], [42, 56], [90, 110]]],
  "\u0326": [[[12, 0], [8, -46], [-32, -104]]],
  "\u0327": [[[8, 34], [-8, -20], [38, -40], [44, -92], [4, -122], [-52, -106]]],
  "\u0328": [[[26, 22], [-22, -34], [-26, -88], [24, -112], [66, -92]]],
};
const JOINED = "\u0327\u0328";

/** An accent in this person's hand: made from their own dots, dashes and commas where they have them. */
export function markOf(code: string, kit: Kit): Mark | null {
  // A thick pen needs more room to show a small shape.
  const side = NOT_ABOVE.includes(code) ? "bottom" : "top", room = Math.max(1, (kit.pen / (kit.lines.x * 0.11)) ** 0.7);
  const made = fromOwn(code, kit) ?? (PATHS[code] && kit.draw(code, PATHS[code].map((s) => s.map(([x, y]): Vec => [x * room, y * room]))));
  if (!made) return null;
  return { side, shape: JOINED.includes(code) ? made : place(made, { x: 0, y: 0, atY: side === "top" ? 0 : 1 }), joined: JOINED.includes(code) };
}

function fromOwn(code: string, kit: Kit): Shape | undefined {
  const { x } = kit.lines, unit = x / 440;
  switch (code) {
    case "\u0307": case "\u0323": return kit.dot;
    case "\u0308": {
      const w = boxOf(kit.dot).w / 2, apart = Math.max(64 * unit, w + kit.pen * 0.45);
      return beside(place(kit.dot, { x: -apart, y: 0 }), place(kit.dot, { x: apart, y: Math.round(kit.pen * 0.1) }));
    }
    // A hyphen may slope, but a sloping line over a letter is another accent.
    case "\u0304": return stretched(levelled(kit.dash), 230 * unit);
    case "\u0303": { const wave = kit.own("~"); return wave && resized(wave, (250 * unit) / boxOf(wave).w, kit.pen); }
    case "\u0326": { const comma = kit.own(","); return comma && resized(comma, Math.min(1, (120 * unit) / boxOf(comma).h), kit.pen * 0.9); }
    case "\u0312": { const comma = kit.own(","); return comma && turned(resized(comma, Math.min(1, (120 * unit) / boxOf(comma).h), kit.pen * 0.9)); }
    // A person who has written é has shown us their ´, and with it the ` that mirrors it.
    case "\u0301": return kit.written(code);
    case "\u0300": { const acute = kit.written("\u0301"); return kit.written(code) ?? (acute && mirrored(acute)); }
    case "\u030c": { const roof = kit.written("\u0302"); return kit.written(code) ?? (roof && put(roof, { sx: 1, sy: -1 })); }
    default: return kit.written(code);
  }
}
