import { clamp } from "../pen/geom";
import type { Vec } from "../types";
import { closest, sidesOf, widen } from "./gap";
import type { Kit } from "./kit";
import { markOf } from "./marks";
import { beside, boxOf, merged, mirrored, place, put, resized, stretched, turned, type Shape } from "./shape";

type Recipe = (k: Kit) => Shape | null | undefined;

const unit = (k: Kit) => k.lines.x / 440;
const right = (s: Shape) => { const b = boxOf(s); return b.x + b.w; };
const middle = (s: Shape) => { const b = boxOf(s); return b.x + b.w / 2; };
/** Puts shapes next to each other, `gap` apart. */
const row = (gap: number, ...shapes: Shape[]): Shape => shapes.slice(1).reduce((all, s) => beside(all, place(s, { x: right(all) + gap, atX: 0 })), shapes[0]);
/** Moves a sign to the height that + and = are centred on. */
const onAxis = (k: Kit, s: Shape): Shape => { const plus = k.own("+"); return place(s, { y: plus ? boxOf(plus).y + boxOf(plus).h / 2 : k.lines.digit * 0.46, atY: 0.5 }); };
/** What to do with one letter of theirs, or with two. Nothing comes of it if one is missing. */
const from = (ch: string, make: (k: Kit, s: Shape) => Shape): Recipe => (k) => { const s = k.own(ch); return s && make(k, s); };
const both = (a: string, b: string, make: (k: Kit, a: Shape, b: Shape) => Shape): Recipe => (k) => { const s = k.own(a), t = k.own(b); return s && t && make(k, s, t); };
/** Drawn with their pen, and leaning as their letters do. */
const drawn = (key: string, strokes: Vec[][]): Recipe => (k) => k.draw(key, strokes.map((s) => s.map(([x, y]): Vec => [x + y * k.lean, y])));
/** A sign that hangs from the height of the capitals. */
const atTop = (key: string, strokes: Vec[][]): Recipe => (k) => place(k.draw(key, strokes), { y: k.lines.cap * 1.02, atY: 1 });

/** Left and right edge of what a level line at `y` crosses: of the first stroke, of the last one, or of all of them. */
export function cut(s: Shape, y: number, which: "first" | "last" | "all"): [number, number] {
  const xs: number[] = [];
  for (const r of s.ink) r.forEach(([x0, y0], i) => { const [x1, y1] = r[(i + 1) % r.length]; if (y0 > y !== y1 > y) xs.push(x0 + ((x1 - x0) * (y - y0)) / (y1 - y0)); });
  if (xs.length < 2) return [boxOf(s).x, right(s)];
  xs.sort((a, b) => a - b);
  return [xs[which === "last" ? xs.length - 2 : 0], xs[which === "first" ? 1 : xs.length - 1]];
}
/** Two letters pushed together until their strokes meet, as in æ. */
function fused(k: Kit, a: Shape, b: Shape): Shape {
  let gap = Infinity;
  for (let y = k.lines.x * 0.1; y < k.lines.x * 0.95; y += 14) gap = Math.min(gap, cut(b, y, "first")[0] - cut(a, y, "last")[1]);
  return merged(a, put(b, { dx: Math.round(-gap - k.pen * 0.75) }));
}
/** One or two level bars at shares of a height `h`: where they go and how thick they are. A thick pen needs them further apart, or they would run together. */
function bars(k: Kit, heights: number[], h: number): { ys: number[]; pen: number } {
  const pen = k.pen * 0.88, [low, high] = heights;
  if (heights.length < 2) return { ys: [low * h], pen };
  const middle = ((low + high) / 2) * h, half = clamp(pen * 0.68, ((high - low) / 2) * h, 0.15 * h);
  return { ys: [middle - half, middle + half], pen: Math.min(pen, half * 1.35) };
}
/** Bars through a stem, reaching `before` and `after` units from its middle and rising by `tilt`. Heights are shares of the letter's height above the line. */
const barred = (ch: string, heights: number[], before: number, after: number, tilt = 0.04, which: "first" | "all" = "all"): Recipe => from(ch, (k, s) => {
  const b = boxOf(s), u = unit(k), { ys, pen } = bars(k, heights, b.y + b.h);
  return merged(s, ...ys.map((y, i) => {
    const [x0, x1] = cut(s, y, which), x = (x0 + x1) / 2;
    return k.trace(`${ch}${i}`, [[x - before * u, y - before * u * tilt], [x + after * u, y + after * u * tilt]], pen);
  }));
});
/** Level bars across a whole letter, as in €. Heights and ends are shares of its box. */
const crossed = (ch: string, heights: number[], start: number, end: number): Recipe => from(ch, (k, s) => {
  const { x, y, w, h } = boxOf(s), { ys, pen } = bars(k, heights, h);
  return merged(s, ...ys.map((up, i) => k.trace(`${ch}${i}`, [[x + w * start, y + up], [x + w * end, y + up + 6]], pen)));
});
/** A slanting stroke through the middle of a sign, reaching `out` beyond it. */
const slashed = (k: Kit, s: Shape, wide: number, out: number): Shape => {
  const { x, y, w, h } = boxOf(s), m = x + w / 2, u = unit(k);
  return merged(s, k.trace("slash", [[m - (w * wide) / 2, y - out * u], [m + 4, y + h / 2], [m + (w * wide) / 2, y + h + out * u]], k.pen * 0.88));
};

const tick = (k: Kit): Shape => k.own("'") ?? (k.own(",") ? place(k.own(",")!, { y: k.lines.cap, atY: 1 }) : k.draw("'", [[[8, 700], [0, 560]]]));
const ticks = (k: Kit): Shape => k.own("\"") ?? row(k.pen * 0.9, tick(k), tick(k));
const comma = (k: Kit): Shape => k.own(",") ?? place(tick(k), { y: 50 * unit(k), atY: 1 });
const stop = (k: Kit): Shape => k.own(".") ?? k.dot;
const plus = (k: Kit): Shape => k.own("+") ?? onAxis(k, k.draw("+", [[[0, 140], [280, 146]], [[138, 284], [142, 0]]]));
const minus = (k: Kit): Shape => onAxis(k, stretched(k.dash, boxOf(plus(k)).w));
const equals = (k: Kit): Shape => { const bar = minus(k), up = Math.round(Math.max(54 * unit(k), boxOf(bar).h * 0.5 + 30 * unit(k))); return k.own("=") ?? beside(put(bar, { dy: up }), put(bar, { dy: -up })); };
const wave = (k: Kit): Shape => k.own("~") ?? onAxis(k, k.draw("~", [[[0, 18], [58, 74], [118, 70], [186, 24], [248, 20], [306, 78]]]));
const less = (k: Kit): Shape => k.own("<") ?? onAxis(k, k.draw("<", [[[270, 300], [0, 152], [0, 152], [264, 0]]]));
const more = (k: Kit): Shape => k.own(">") ?? onAxis(k, k.draw(">", [[[0, 300], [270, 154], [270, 154], [6, 0]]]));
/** A single angle quote: their own < made small. */
const angle = (sign: (k: Kit) => Shape) => (k: Kit): Shape => { const s = sign(k); return place(resized(s, (230 * unit(k)) / boxOf(s).h, k.pen * 0.92), { x: 0, atX: 0, y: k.lines.x * 0.47, atY: 0.5 }); };
const [open, close] = [angle(less), angle(more)];
const orEqual = (sign: (k: Kit) => Shape): Recipe => (k) => {
  const s = put(sign(k), { dy: Math.round(k.pen * 0.8) }), b = boxOf(s);
  return beside(s, place(stretched(k.dash, b.w), { x: middle(s), y: b.y - k.pen * 0.9, atY: 1 }));
};

/** A digit or letter made small, its foot at `y` of the capital height. Its strokes stay nearly as heavy as the rest. */
const small = (k: Kit, ch: string, size: number, y: number): Shape | undefined => { const s = k.own(ch); return s && place(resized(s, size, k.pen * 0.84), { x: 0, atX: 0, y: k.lines.cap * y }); };
const raised = (ch: string): Recipe => (k) => small(k, ch, 0.58, 0.48);
const bar = (k: Kit): Shape => k.draw("⁄", [[[0, -10], [130, 340], [262, 700]]], k.pen * 0.84);
const fraction = (over: string, under: string): Recipe => (k) => {
  const a = small(k, over, 0.56, 0.46), b = small(k, under, 0.56, 0), slash = bar(k), lap = boxOf(slash).w * 0.16;
  return a && b && beside(a, place(slash, { x: right(a) - lap, atX: 0 }), place(b, { x: right(a) + boxOf(slash).w - 2 * lap, atX: 0 }));
};
/** A small letter hung at capital height, as in 1º. */
const hung = (ch: string, size: number): Recipe => from(ch, (k, s) => place(resized(s, (size * unit(k)) / boxOf(s).h, k.pen * 0.82), { y: k.lines.cap * 1.01, atY: 1 }));
const circled = (ch: string): Recipe => from(ch, (k, s) => {
  const turn = [70, 110, 150, 190, 230, 270, 310, 350, 390, 430, 446].map((deg, i): Vec => { const r = 290 + i * 1.5, a = (deg * Math.PI) / 180; return [300 + r * Math.cos(a), 300 + r * Math.sin(a)]; });
  const round = place(k.draw("circle", [turn], k.pen * 0.8), { x: 0, y: k.lines.cap * 0.45, atY: 0.5 }), { w, h } = boxOf(s);
  return beside(round, place(resized(s, (270 * unit(k)) / Math.max(h, w), k.pen * 0.8), { x: 0, y: k.lines.cap * 0.45, atY: 0.5 }));
});
/** A stroke that carries on from a stem of the letter, up or down to `to`. */
const lengthened = (ch: string, grip: number, to: (k: Kit) => number): Recipe => from(ch, (k, s) => {
  // Where the round of the letter has filled up, only its left edge is the stem.
  const y = k.lines.x * grip, [a, b] = cut(s, y, "first"), pen = Math.min(b - a, k.pen * 1.15), x = a + pen / 2;
  return merged(s, k.trace(`${ch}stem`, [[x, y], [x + 0.05 * (to(k) - y), to(k)]], pen));
});
const hooked = (ch: string, grip: number): Recipe => from(ch, (k, s) => {
  const u = unit(k), [a, b] = cut(s, grip * u, "last"), x = (a + b) / 2;
  return merged(s, k.trace("ŋ", [[x, grip * u], [x + 6 * u, -40 * u], [x - 26 * u, -164 * u], [x - 124 * u, -198 * u]], k.pen));
});
/** Puts a dot after a letter, clear of its stem and also of a loop or a foot. */
const dotted = (ch: string): Recipe => from(ch, (k, s) => {
  const { x, w } = boxOf(s), white = k.pen * 0.9, dot = place(k.dot, { x: 0, atX: 0, y: k.lines.x * 0.55 });
  const gap = closest(widen(sidesOf(s.ink, 0, x, w).right, white), sidesOf(dot.ink, 0, 0, 0).left, white);
  return beside(s, put(dot, { dx: x + w + (Number.isFinite(gap) ? gap : white) }));
});
/** An accent alone, as it shows while someone types one before its letter. */
const accent = (code: string): Recipe => (k) => { const m = markOf(code, k); return m && place(m.shape, { x: 0, atX: 0, y: m.side === "top" ? k.lines.x + k.lines.float : undefined }); };
const upsideDown = (ch: string): Recipe => from(ch, (k, s) => place(turned(s), { y: k.lines.x * 1.1, atY: 1 }));

/** Characters that are not a letter with accents, and how to make each from the person's own ink or with their pen. */
export const RECIPES: Record<string, Recipe> = {
  // Quotes, dashes and dots
  "'": tick, "\"": ticks, ",": comma, ".": stop, "-": (k) => k.dash, "’": tick, "‘": (k) => turned(tick(k)), "”": ticks, "“": (k) => turned(ticks(k)), "‚": comma, "„": (k) => row(k.pen * 0.9, comma(k), comma(k)),
  "–": (k) => stretched(k.dash, 400 * unit(k)), "—": (k) => stretched(k.dash, 760 * unit(k)), "_": (k) => place(stretched(k.dash, 460 * unit(k)), { y: k.lines.tail * 0.55, atY: 0.5 }), "…": (k) => row(k.pen * 1.7, stop(k), stop(k), stop(k)),
  ":": (k) => beside(stop(k), place(k.dot, { x: middle(stop(k)), y: k.lines.x * 0.72 })), ";": (k) => beside(comma(k), place(k.dot, { x: right(comma(k)) - k.pen * 0.4, y: k.lines.x * 0.72 })),
  "•": (k) => place(put(k.dot, { sx: (170 * unit(k)) / Math.max(boxOf(k.dot).w, boxOf(k.dot).h) }), { y: k.lines.x * 0.56, atY: 0.5 }), "·": (k) => place(k.dot, { y: k.lines.x * 0.52, atY: 0.5 }),
  "¡": upsideDown("!"), "¿": upsideDown("?"), "‹": open, "›": close, "«": (k) => row(k.pen * 0.2, open(k), open(k)), "»": (k) => row(k.pen * 0.2, close(k), close(k)),
  "´": accent("\u0301"), "¨": accent("\u0308"), "¯": accent("\u0304"), "¸": accent("\u0327"), "ˆ": accent("\u0302"), "˜": accent("\u0303"), "ˇ": accent("\u030c"), "˘": accent("\u0306"), "˙": accent("\u0307"), "˚": accent("\u030a"), "˛": accent("\u0328"), "˝": accent("\u030b"),
  // Letters
  "ı": (k) => k.body("i"), "ȷ": (k) => k.body("j"), "æ": both("a", "e", fused), "œ": both("o", "e", fused), "Œ": both("O", "E", fused),
  "Æ": from("E", (k, s) => {
    const { x, y, w, h } = boxOf(s), at = y + h * 0.36, stem = cut(s, at, "first");
    return merged(s, k.trace("Æ", [[x - w * 0.62, y], [x - w * 0.26, y + h * 0.52], [cut(s, y + h * 0.9, "first")[1], y + h - k.pen / 2]], k.pen), k.trace("Æbar", [[x - w * 0.38, at], [stem[1], at + 8]]));
  }),
  "ø": from("o", (k, s) => slashed(k, s, 0.86, 46)), "Ø": from("O", (k, s) => slashed(k, s, 0.8, 50)), "đ": barred("d", [0.8], 130, 100), "ħ": barred("h", [0.8], 100, 130), "Đ": barred("D", [0.52], 90, 130, 0.04, "first"), "Ħ": crossed("H", [0.76], -0.08, 1.06),
  "ŧ": barred("t", [0.36], 90, 110), "Ŧ": barred("T", [0.45], 110, 120), "ł": barred("l", [0.52], 86, 96, 0.55), "Ł": barred("L", [0.48], 84, 120, 0.5), "ŋ": hooked("n", 60), "Ŋ": hooked("N", 200), "ŀ": dotted("l"), "Ŀ": dotted("L"),
  "ß": drawn("ß", [[[6, -8], [14, 220], [22, 440], [46, 610], [118, 700], [204, 676], [232, 590], [196, 498], [128, 434], [138, 392], [214, 320], [262, 210], [234, 80], [152, 6], [92, 22]]]),
  "ẞ": drawn("ẞ", [[[0, 0], [4, 300], [22, 540], [96, 674], [220, 706], [364, 694], [364, 694], [190, 452], [190, 452], [318, 402], [388, 280], [366, 120], [262, 14], [150, 6], [116, 30]]]),
  "ð": from("o", (k, s) => {
    const l = k.lines, up = l.cap - l.x, [x0, x1] = cut(s, l.x * 0.45, "all"), w = x1 - x0, x = x1 - k.pen / 2;
    return merged(s, k.trace("ð", [[x, l.x * 0.45], [x - w * 0.04, l.x * 0.86], [x - w * 0.24, l.x + up * 0.42], [x - w * 0.72, l.x + up]], k.pen), k.trace("ðbar", [[x - w * 0.62, l.x + up * 0.34], [x + w * 0.1, l.x + up * 0.78]]));
  }),
  "þ": lengthened("p", 0.3, (k) => k.lines.tall), "Þ": drawn("Þ", [[[4, 700], [10, 350], [0, 0]], [[10, 548], [150, 566], [270, 520], [306, 400], [250, 268], [130, 206], [8, 200]]]), "µ": lengthened("u", 0.45, (k) => k.lines.tail * 0.9),
  "ə": from("e", (_, s) => turned(s)), "Ə": from("e", (k, s) => place(resized(turned(s), k.lines.cap / boxOf(s).h, k.pen), { y: 0 })), "ĳ": both("i", "j", (k, a, b) => row(k.pen * 0.9, a, b)), "Ĳ": both("I", "J", (k, a, b) => row(k.pen * 0.9, a, b)),
  // Money
  "€": crossed("C", [0.4, 0.57], -0.12, 0.62), "¥": barred("Y", [0.2, 0.37], 130, 130), "₽": barred("P", [0.24], 100, 130), "₩": crossed("W", [0.42, 0.58], -0.06, 1.06), "₦": crossed("N", [0.4, 0.58], -0.12, 1.12), "₱": barred("P", [0.6, 0.78], 210, 190),
  "¢": from("c", (k, s) => slashed(k, s, 0.22, 90)), "$": from("S", (k, s) => slashed(k, s, 0.1, 74)),
  "¤": (k) => onAxis(k, k.draw("¤", [[[150, 270], [70, 230], [50, 140], [110, 60], [200, 60], [250, 140], [230, 230], [150, 270]], [[0, 320], [74, 240]], [[300, 320], [228, 238]], [[4, 0], [78, 82]], [[300, 4], [222, 84]]])),
  "£": drawn("£", [[[318, 584], [276, 680], [186, 700], [118, 620], [112, 480], [132, 330], [112, 160], [14, 14], [14, 14], [120, 42], [230, 4], [344, 46]], [[10, 330], [140, 342], [262, 336]]]),
  "₹": drawn("₹", [[[0, 692], [170, 700], [330, 696]], [[4, 520], [160, 530], [322, 526]], [[70, 696], [186, 684], [236, 606], [196, 484], [112, 418], [24, 408], [24, 408], [140, 200], [250, 0]]]),
  "₺": drawn("₺", [[[116, 700], [108, 380], [112, 40], [150, 4], [250, 60], [320, 230]], [[0, 366], [130, 430], [262, 508]], [[0, 236], [130, 300], [262, 378]]]),
  // Sums
  "+": plus, "−": minus, "=": equals, "~": wave, "<": less, ">": more, "×": (k) => onAxis(k, k.draw("×", [[[4, 0], [206, 214]], [[0, 210], [212, 4]]])),
  "÷": (k) => { const m = minus(k), { y, h } = boxOf(m), gap = k.pen * 0.9; return beside(m, place(k.dot, { x: middle(m), y: y + h + gap }), place(k.dot, { x: middle(m), y: y - gap, atY: 1 })); },
  "±": (k) => { const p = put(plus(k), { dy: Math.round(k.pen * 0.8) }); return beside(p, place(minus(k), { x: middle(p), y: boxOf(p).y - k.pen * 0.7, atY: 1 })); },
  "≠": (k) => slashed(k, equals(k), 0.34, 70), "≈": (k) => { const s = wave(k), up = Math.round(boxOf(s).h * 0.5 + k.pen * 0.5); return onAxis(k, beside(put(s, { dy: up }), put(s, { dy: -up }))); }, "≤": orEqual(less), "≥": orEqual(more), "¬": (k) => onAxis(k, k.draw("¬", [[[0, 120], [290, 126], [290, 126], [286, 0]]])),
  "°": hung("o", 180), "ª": hung("a", 264), "º": hung("o", 264), "¹": raised("1"), "²": raised("2"), "³": raised("3"), "⁰": raised("0"), "⁴": raised("4"), "⁵": raised("5"), "⁶": raised("6"), "⁷": raised("7"), "⁸": raised("8"), "⁹": raised("9"),
  "⁄": bar, "½": fraction("1", "2"), "¼": fraction("1", "4"), "¾": fraction("3", "4"), "⅓": fraction("1", "3"), "⅔": fraction("2", "3"),
  // Signs
  "©": circled("C"), "®": circled("R"), "™": (k) => { const t = small(k, "T", 0.5, 0.52), m = small(k, "M", 0.5, 0.52); return t && m && row(k.pen * 0.7, t, m); },
  "(": drawn("(", [[[116, 760], [34, 610], [0, 400], [10, 180], [60, 0], [124, -104]]]), ")": drawn(")", [[[0, 760], [84, 620], [122, 410], [110, 190], [62, 10], [-6, -104]]]),
  "[": drawn("[", [[[132, 756], [6, 750], [6, 750], [10, 330], [0, -100], [0, -100], [128, -96]]]), "]": drawn("]", [[[0, 754], [126, 758], [126, 758], [122, 330], [130, -98], [130, -98], [4, -104]]]),
  "{": drawn("{", [[[164, 758], [96, 738], [74, 640], [84, 470], [62, 372], [0, 330], [0, 330], [64, 290], [84, 190], [72, 20], [98, -84], [168, -104]]]),
  "}": drawn("}", [[[0, 758], [70, 738], [92, 640], [80, 470], [104, 372], [166, 330], [166, 330], [102, 290], [82, 190], [94, 20], [68, -84], [-4, -104]]]),
  "/": (k) => { const s = k.own("\\"); return s ? mirrored(s) : k.draw("/", [[[0, -60], [140, 330], [290, 760]]]); }, "\\": (k) => { const s = k.own("/"); return s ? mirrored(s) : k.draw("\\", [[[0, 760], [146, 330], [290, -60]]]); },
  "|": drawn("|", [[[4, 780], [0, 330], [6, -130]]]), "¦": drawn("¦", [[[4, 780], [0, 400]], [[2, 250], [6, -130]]]), "^": atTop("^", [[[0, 0], [104, 200], [104, 200], [212, 6]]]), "`": atTop("`", [[[0, 128], [52, 74], [110, 0]]]),
  "*": atTop("*", [[[120, 268], [116, 0]], [[8, 200], [230, 66]], [[4, 72], [234, 194]]]), "#": drawn("#", [[[150, 660], [70, 10]], [[330, 664], [252, 14]], [[24, 440], [396, 452]], [[0, 226], [372, 238]]]),
  "&": drawn("&", [[[400, 12], [250, 190], [130, 420], [112, 590], [190, 700], [270, 640], [252, 520], [120, 380], [20, 220], [40, 70], [150, 4], [280, 60], [388, 262]]]),
  "%": drawn("%", [[[100, 660], [20, 610], [14, 500], [90, 430], [170, 490], [172, 600], [110, 662]], [[430, 700], [240, 340], [60, -10]], [[400, 236], [320, 190], [312, 80], [388, 6], [470, 70], [474, 180], [410, 238]]]),
  "@": from("a", (k, s) => {
    const u = unit(k), a = place(resized(s, (230 * u) / boxOf(s).h, k.pen * 0.88), { x: 290 * u, y: 170 * u });
    return merged(a, k.draw("@", [[[380, 250], [392, 180], [460, 170], [536, 260], [540, 420], [440, 560], [280, 590], [110, 510], [20, 330], [50, 130], [190, 0], [370, -14], [490, 40]]], k.pen * 0.9));
  }),
  "§": drawn("§", [[[230, 640], [160, 704], [60, 670], [44, 560], [130, 470], [230, 380], [246, 270], [160, 210]], [[110, 470], [36, 380], [56, 270], [150, 190], [222, 100], [190, -10], [100, -40], [18, 20]]]),
  "¶": drawn("¶", [[[190, 696], [70, 670], [6, 560], [40, 430], [176, 380]], [[330, 700], [180, 696], [180, 696], [184, -60]], [[300, 696], [304, -60]]]),
  "ƒ": drawn("ƒ", [[[330, 640], [270, 706], [200, 640], [160, 400], [130, 100], [80, -120], [0, -170]], [[60, 420], [290, 432]]]),
  "‰": (k) => { const p = k.own("%") ?? (RECIPES["%"](k) as Shape), o = small(k, "0", 0.45, 0) ?? small(k, "o", 0.6, 0); return o && row(k.pen * 0.5, p, o); },
  "†": drawn("†", [[[104, 710], [100, 300], [106, -40]], [[0, 486], [212, 494]]]), "‡": drawn("‡", [[[104, 710], [100, 300], [106, -40]], [[0, 510], [212, 518]], [[2, 170], [210, 176]]]),
};
