import { draw } from "@/lib/glyphs/draw";
import { bounds } from "@/lib/pen/geom";
import { DEFAULTS, type Ink, type Letter, type Project, type Vec } from "@/lib/types";

/** The path of the pen for each character, small letters 440 and capitals 700 high. Strokes are divided by |. */
const PATHS: Record<string, string> = {
  a: "270,380 150,440 30,330 20,120 110,0 230,80 270,300|272,430 268,120 330,0", b: "20,720 20,20|20,200 120,420 270,330 270,110 140,0 20,90", c: "260,370 150,440 30,320 20,120 120,0 270,70",
  d: "270,330 160,440 30,320 20,110 130,0 260,110|272,720 270,110 320,0", e: "30,230 260,250 240,400 130,440 20,300 30,90 150,0 280,80", f: "250,660 170,710 110,600 110,300 110,0|10,420 230,430",
  g: "270,380 150,440 30,320 30,150 130,50 250,130|272,430 270,0 230,-190 110,-220 20,-150", h: "20,720 20,0|20,260 130,430 240,340 250,0", i: "20,430 20,100 60,0|20,600", j: "120,430 120,-60 70,-210 -20,-170|120,600",
  k: "20,720 20,0|220,420 30,200|90,250 240,0", l: "20,720 20,90 80,0", m: "20,430 20,0|20,300 110,430 180,330 180,0|180,300 280,430 350,330 350,0", n: "20,430 20,0|20,280 140,430 240,330 250,0",
  o: "140,440 30,330 20,120 130,0 260,110 270,320 150,440", p: "20,430 20,-220|20,250 130,440 270,330 270,110 140,0 20,90", q: "270,380 150,440 30,320 20,110 130,0 260,120|272,430 270,-220", r: "20,430 20,0|20,250 110,410 210,420",
  s: "230,380 130,440 40,350 130,240 230,130 130,0 10,60", t: "110,640 110,110 190,0|10,430 230,430", u: "20,430 30,120 130,0 240,120|250,430 250,90 310,0", v: "10,430 130,0 130,0 250,430", w: "10,430 100,0 100,0 190,380 190,380 280,0 280,0 370,430",
  x: "10,430 250,0|250,430 10,0", y: "10,430 130,60|260,430 130,50 40,-200", z: "10,430 240,430 240,430 10,0 10,0 260,0",
  C: "360,600 200,700 40,500 40,180 190,0 370,90", M: "10,0 60,700 60,700 220,200 220,200 380,700 380,700 430,0",
  A: "10,0 190,700 190,700 370,0|80,240 300,240", E: "20,700 20,0|20,700 290,700|20,370 240,370|20,0 300,0", H: "20,700 20,0|330,700 330,0|20,360 330,360", I: "20,700 20,0", L: "20,700 20,0 20,0 280,0", N: "20,0 20,700 20,700 320,0 320,0 320,700",
  O: "220,700 40,540 20,200 200,0 400,150 420,500 230,700", T: "10,700 390,700|200,700 200,0", V: "10,700 180,0 180,0 350,700", Y: "10,700 180,340|350,700 180,340 180,0",
  "0": "150,660 30,500 30,160 150,0 270,160 270,500 150,660", "1": "20,520 130,660 130,660 130,0", "2": "20,540 130,660 250,540 200,300 10,0 10,0 270,0", ".": "0,0", ",": "20,30 0,-80", "'": "6,700 0,560", "-": "0,220 190,228", "?": "10,560 120,700 230,560 120,360 116,200|116,0", "!": "20,700 20,190|20,0", ")": "0,760 90,560 110,330 70,60 0,-100",
};
export const LETTERS = Object.keys(PATHS);

/** The same numbers on every run, so that a test never fails by chance. */
export function dice(seed: number) {
  const next = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  return { next, bell: () => Math.sqrt(-2 * Math.log(next())) * Math.cos(2 * Math.PI * next()) };
}
export const change = (ink: Ink, rule: (p: Vec) => Vec): Ink => { const moved = ink.map((r) => r.map(rule)), { x } = bounds(moved); return moved.map((r) => r.map(([a, b]): Vec => [a - x, b])); };

/** One writing of a character by a hand that wanders a little. `turn` gives another writing of the same one. */
export function letter(ch: string, turn = 0, more: Partial<Letter> = {}): Letter {
  const { bell } = dice(ch.codePointAt(0)! * 31 + turn * 977 + 5), size = 1 + 0.03 * bell(), up = 6 * bell();
  const strokes = PATHS[ch].split("|").map((s) => s.split(" ").map((p): Vec => { const [x, y] = p.split(",").map(Number); return [x * size, y * size + up]; }));
  return { id: `${ch}${turn}`, ch, source: "photo", sure: 0.99, ink: change(draw(`${ch}${turn}`, strokes, 52).ink, (p) => p), ...more };
}
export const project = (letters: Letter[], more: Partial<Project> = {}): Project => ({ v: 1, id: "p", name: "Mia", letters, settings: DEFAULTS, ...more });
/** Someone who wrote everything `times` times. */
export const person = (times = 2, chars = LETTERS): Letter[] => chars.flatMap((ch) => Array.from({ length: times }, (_, turn) => letter(ch, turn)));
