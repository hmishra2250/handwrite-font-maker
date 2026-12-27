// Canvas artwork adapted from the existing card designs, MIT © 2026 Himadri.
import type { Design } from "./options";
import type { Box } from "./fit";
type Ctx = CanvasRenderingContext2D;
type Pt = [number, number];
const W = 1080;
type Template = { id: Design; occasion: string; name: string; defaultInk: string; inks: string[]; textBox: (w: number, h: number) => Box; draw: (g: Ctx, w: number, h: number, t: number) => void };
const box = (w: number, h: number, f: (H: number) => [number, number, number, number]): Box => {
  const k = w / W, [x, y, bw, bh] = f(h / k);
  return { x: x * k, y: y * k, w: bw * k, h: bh * k };
};
// Draw straight into the destination. Thumbnails do not retain full-size offscreen layers.
function still(ctx: Ctx, key: string, w: number, h: number, paint: (g: Ctx, H: number) => void) {
  void key;
  inUnits(ctx, w, h, paint);
}
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function inUnits(ctx: Ctx, w: number, h: number, paint: (g: Ctx, H: number) => void): void {
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, w, h);
  ctx.clip();
  ctx.scale(w / W, w / W);
  paint(ctx, (h * W) / w);
  ctx.restore();
}


export function fill(ctx: Ctx, color: string, path: () => void): void {
  ctx.beginPath();
  path();
  ctx.fillStyle = color;
  ctx.fill();
}

export function line(ctx: Ctx, color: string, width: number, path: () => void): void {
  ctx.beginPath();
  path();
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.stroke();
}

export function dot(ctx: Ctx, color: string, x: number, y: number, r: number): void {
  fill(ctx, color, () => ctx.arc(x, y, r, 0, Math.PI * 2));
}

export function oval(ctx: Ctx, color: string, x: number, y: number, rx: number, ry: number, rot = 0): void {
  fill(ctx, color, () => ctx.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2));
}

export function at(ctx: Ctx, x: number, y: number, rot: number, scale: number, paint: () => void): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.scale(scale, scale);
  paint();
  ctx.restore();
}

export function bank(ctx: Ctx, color: string, pts: Pt[], bottom: number): void {
  fill(ctx, color, () => {
    ctx.moveTo(pts[0][0], bottom);
    ctx.lineTo(...pts[0]);
    for (let i = 0; i < pts.length - 1; i++) {
      const mx = (pts[i][0] + pts[i + 1][0]) / 2;
      ctx.bezierCurveTo(mx, pts[i][1], mx, pts[i + 1][1], pts[i + 1][0], pts[i + 1][1]);
    }
    ctx.lineTo(pts[pts.length - 1][0], bottom);
    ctx.closePath();
  });
}

export function leaf(ctx: Ctx, color: string, x: number, y: number, rot: number, len: number, wid: number, rib?: string): void {
  at(ctx, x, y, rot, 1, () => {
    fill(ctx, color, () => {
      ctx.moveTo(0, 0);
      ctx.bezierCurveTo(len * 0.25, -wid, len * 0.7, -wid * 0.8, len, 0);
      ctx.bezierCurveTo(len * 0.7, wid * 0.8, len * 0.25, wid, 0, 0);
    });
    if (rib) line(ctx, rib, Math.max(1.6, wid * 0.09), () => (ctx.moveTo(len * 0.1, 0), ctx.lineTo(len * 0.86, 0)));
  });
}

export function star4(ctx: Ctx, color: string, x: number, y: number, r: number, pinch = 0.16): void {
  fill(ctx, color, () => {
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2 - Math.PI / 2;
      const b = a + Math.PI / 4;
      if (!i) ctx.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
      const c = a + Math.PI / 2;
      ctx.quadraticCurveTo(x + Math.cos(b) * r * pinch, y + Math.sin(b) * r * pinch, x + Math.cos(c) * r, y + Math.sin(c) * r);
    }
  });
}

export function grain(ctx: Ctx, H: number, seed: number, strength = 1): void {
  const r = rng(seed);
  for (const [color, n] of [["rgba(255,255,255,.10)", 5200], ["rgba(0,0,0,.055)", 5200]] as const) {
    ctx.beginPath();
    for (let i = 0; i < (n * H) / 1350; i++) {
      const s = 1 + r() * 2 * strength;
      ctx.rect(r() * W, r() * H, s, s);
    }
    ctx.fillStyle = color;
    ctx.fill();
  }
}

/* Fireworks, three-colour print --------------------------------------- */

type Burst = { x: number; y: number; r: number; kind: 0 | 1 | 2; c: string; seed: number };

function burst(g: Ctx, b: Burst) {
  const r = rng(b.seed);
  at(g, b.x, b.y, r(), 1, () => {
    if (b.kind === 0) {
      const n = 26;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2, l = b.r * (i % 2 ? 0.72 : 1);
        at(g, 0, 0, a, 1, () => fill(g, b.c, () => (g.moveTo(b.r * 0.2, -1.5), g.lineTo(l - 8, -6), g.arc(l - 8, 0, 6, -Math.PI / 2, Math.PI / 2), g.lineTo(b.r * 0.2, 1.5), g.closePath())));
        if (i % 2 === 0) dot(g, b.c, Math.cos(a) * (b.r + 18), Math.sin(a) * (b.r + 18), 5);
      }
    } else if (b.kind === 1) {
      const n = 14;
      for (let i = 0; i < n; i++)
        at(g, 0, 0, (i / n) * Math.PI * 2, 1, () => fill(g, b.c, () => (g.moveTo(b.r * 0.16, 0), g.bezierCurveTo(b.r * 0.4, -b.r * 0.13, b.r * 0.82, -b.r * 0.12, b.r, 0), g.bezierCurveTo(b.r * 0.82, b.r * 0.12, b.r * 0.4, b.r * 0.13, b.r * 0.16, 0))));
    } else {
      for (const [k, n, s] of [[0.36, 9, 7], [0.64, 16, 9], [0.95, 24, 11]] as const)
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2 + k * 3;
          dot(g, b.c, Math.cos(a) * b.r * k, Math.sin(a) * b.r * k, s * (b.r / 170));
        }
    }
  });
}

export const fireworks: Template = {
  id: "fireworks",
  occasion: "new-year",
  name: "Watching fireworks",
  defaultInk: "#1D3FA8",
  inks: ["#1D3FA8", "#D6352B", "#16264F", "#0E6A5C"],
  textBox: (w, h) => box(w, h, (H) => [110, H * 0.31, 860, H * 0.42]),
  draw(ctx, w, h, t) {
    const coral = "#FF6A55", blue = "#2C5BE0", sun = "#FFC933", mint = "#6CCBB0";
    const list = (H: number): Burst[] => {
      const k = Math.min(1.25, Math.max(0.8, H / 1350));
      return [
        { x: 212, y: 178 * k, r: 158 * k, kind: 0, c: coral, seed: 3 },
        { x: 352, y: 236 * k, r: 104 * k, kind: 2, c: blue, seed: 8 },
        { x: 602, y: 128 * k, r: 118 * k, kind: 1, c: sun, seed: 5 },
        { x: 690, y: 182 * k, r: 92 * k, kind: 2, c: coral, seed: 11 },
        { x: 896, y: 214 * k, r: 170 * k, kind: 0, c: blue, seed: 9 },
        { x: 836, y: 158 * k, r: 84 * k, kind: 1, c: mint, seed: 2 },
        { x: 64, y: 330 * k, r: 62 * k, kind: 1, c: sun, seed: 17 },
      ];
    };
    still(ctx, "fireworks", w, h, (g, H) => {
      const k = Math.min(1.25, Math.max(0.8, H / 1350));
      g.fillStyle = "#FBFBF8";
      g.fillRect(0, 0, W, H);
      g.globalCompositeOperation = "multiply";
      list(H).forEach((b) => burst(g, b));
      g.globalCompositeOperation = "source-over";
      const y = H - 96 * k;
      bank(g, "#1D3FA8", [[0, y + 10], [360, y - 16 * k], [720, y + 6], [1080, y - 14 * k]], H);
      // The people watching, from behind
      const navy = "#1D3FA8", c = [coral, sun, mint, "#FBFBF8"];
      const person = (x: number, s: number, col: string, hat: 0 | 1 | 2 | 3, up = 0) =>
        at(g, x, y + 40 * k - up, 0, s * k, () => {
          fill(g, col, () => (g.moveTo(-48, 0), g.bezierCurveTo(-52, -74, -34, -92, 0, -92), g.bezierCurveTo(34, -92, 52, -74, 48, 0)));
          fill(g, navy, () => g.rect(-10, -104, 20, 16));
          dot(g, navy, 0, -126, 29);
          if (hat === 1) { fill(g, coral, () => (g.arc(0, -132, 31, Math.PI, 0), g.closePath())); fill(g, "#FBFBF8", () => g.roundRect(-34, -138, 68, 13, 6)); dot(g, "#FBFBF8", 0, -168, 10); }
          if (hat === 2) { fill(g, sun, () => (g.moveTo(-26, -146), g.lineTo(4, -212), g.lineTo(28, -144), g.closePath())); dot(g, coral, 4, -212, 8); }
          if (hat === 3) dot(g, navy, 0, -160, 15);
        });
      person(120, 1.02, c[1], 1);
      person(214, 0.94, c[0], 3);
      line(g, navy, 17 * k, () => (g.moveTo(438, y - 62 * k), g.lineTo(404, y - 148 * k), g.moveTo(502, y - 62 * k), g.lineTo(536, y - 148 * k)));
      person(470, 0.6, c[0], 2, 128 * k);
      person(470, 1.08, c[2], 0);
      person(588, 0.98, "#FF9C8C", 3);
      person(676, 0.62, c[1], 1);
      person(858, 1.05, c[0], 0);
      person(954, 0.98, c[2], 1);
      // A dog, also watching
      at(g, 766, y + 38 * k, 0, 0.86 * k, () => {
        fill(g, navy, () => (g.moveTo(-34, 0), g.bezierCurveTo(-40, -50, -24, -72, -8, -76), g.lineTo(12, -76), g.bezierCurveTo(28, -66, 36, -40, 32, 0)));
        oval(g, navy, 2, -90, 25, 23);
        fill(g, navy, () => (g.moveTo(-20, -98), g.lineTo(-24, -130), g.lineTo(-2, -110), g.closePath(), g.moveTo(24, -98), g.lineTo(26, -130), g.lineTo(6, -110), g.closePath()));
        line(g, navy, 11, () => (g.moveTo(28, -10), g.quadraticCurveTo(60, -14, 56, -46)));
      });
      grain(g, H, 4, 1.2);
    });
    inUnits(ctx, w, h, (g, H) => {
      const r = rng(66);
      const k = Math.min(1.25, Math.max(0.8, H / 1350));
      for (let i = 0; i < 18; i++) {
        const x = 40 + r() * 1000, y = 20 + r() * 340 * k, p = 0.5 + 0.5 * Math.sin(t * 2.2 + i * 1.9);
        star4(g, [coral, blue, sun, mint][i % 4], x, y, 6 + 10 * p);
      }
    });
  },
};

/* First sunrise --------------------------------------------------------- */

export const sunrise: Template = {
  id: "sunrise",
  occasion: "new-year",
  name: "First sunrise",
  defaultInk: "#123A4D",
  inks: ["#123A4D", "#8A1F2D", "#2A2F6B", "#5B2A1E"],
  textBox: (w, h) => box(w, h, (H) => [105, H * 0.07, 870, H * 0.47]),
  draw(ctx, w, h, t) {
    still(ctx, "sunrise", w, h, (g, H) => {
      const r = rng(61);
      const s = Math.min(1.25, Math.max(0.78, H / 1350));
      const hy = H - 292 * s, cx = 640;
      g.fillStyle = "#FFDDA0";
      g.fillRect(0, 0, W, H);
      const L = H * 1.3;
      for (let i = 0; i < 26; i++) {
        const a0 = Math.PI + (i * Math.PI) / 26, a1 = a0 + Math.PI / 52;
        fill(g, "#FFD08A", () => (g.moveTo(cx, hy), g.lineTo(cx + Math.cos(a0) * L, hy + Math.sin(a0) * L), g.lineTo(cx + Math.cos(a1) * L, hy + Math.sin(a1) * L), g.closePath()));
      }
      dot(g, "#FFB871", cx, hy + 18 * s, 312 * s);
      dot(g, "#FB8D55", cx, hy + 18 * s, 258 * s);
      dot(g, "#EE4F30", cx, hy + 18 * s, 204 * s);
      // Headlands
      bank(g, "#D9775A", [[-10, hy - 118 * s], [150, hy - 156 * s], [330, hy - 60 * s], [470, hy + 4]], hy + 6);
      bank(g, "#A9463F", [[-10, hy - 40 * s], [120, hy - 84 * s], [262, hy - 36 * s], [360, hy + 4]], hy + 6);
      bank(g, "#D9775A", [[880, hy + 4], [980, hy - 54 * s], [1090, hy - 92 * s]], hy + 6);
      // Sea
      g.fillStyle = "#17667A";
      g.fillRect(0, hy, W, H - hy);
      bank(g, "#135468", [[0, hy + 96 * s], [360, hy + 84 * s], [740, hy + 100 * s], [1080, hy + 86 * s]], H);
      bank(g, "#0F4256", [[0, hy + 192 * s], [300, hy + 206 * s], [700, hy + 186 * s], [1080, hy + 204 * s]], H);
      for (let i = 0; i < 13; i++) {
        const f = i / 12, y = hy + (12 + f * 262) * s, ww = (190 - 128 * f + (i % 3) * 26) * s;
        line(g, i % 3 === 1 ? "#FFC27A" : "#F46B42", (7 + f * 7) * s, () => (g.moveTo(cx - ww + (i % 2) * 24, y), g.lineTo(cx + ww - (i % 3) * 20, y)));
      }
      for (let i = 0; i < 30; i++) {
        const y = hy + (20 + r() * 260) * s, x = r() * W, l = 18 + r() * 44;
        if (Math.abs(x - cx) < 240 * s) continue;
        line(g, i % 2 ? "#2B8294" : "#0C3546", 5 * s, () => (g.moveTo(x, y), g.quadraticCurveTo(x + l / 2, y - 7, x + l, y)));
      }
      grain(g, H, 51);
    });
    inUnits(ctx, w, h, (g, H) => {
      const s = Math.min(1.25, Math.max(0.78, H / 1350));
      const hy = H - 292 * s;
      at(g, 286, hy + 88 * s + Math.sin(t * 1.1) * 3, Math.sin(t * 0.9) * 0.018, s, () => {
        fill(g, "#FFF4DE", () => (g.moveTo(6, -14), g.bezierCurveTo(66, -52, 78, -110, 6, -196), g.closePath()));
        fill(g, "#FFD9A6", () => (g.moveTo(-8, -18), g.lineTo(-8, -168), g.quadraticCurveTo(-34, -78, -78, -26), g.closePath()));
        line(g, "#5B2A1E", 6, () => (g.moveTo(0, 4), g.lineTo(0, -204)));
        fill(g, "#A62F2A", () => (g.moveTo(-96, -10), g.lineTo(104, -10), g.quadraticCurveTo(84, 32, 50, 32), g.lineTo(-50, 32), g.quadraticCurveTo(-84, 28, -96, -10)));
        line(g, "#FFF4DE", 5, () => (g.moveTo(-86, 2), g.lineTo(94, 2)));
      });
      line(g, "#2B8294", 6 * s, () => (g.moveTo(180, hy + 124 * s), g.quadraticCurveTo(286, hy + 116 * s, 396, hy + 124 * s)));
      const birds = [[930, 196, 28], [990, 168, 22], [900, 150, 18]];
      for (const [x, y, k] of birds) {
        const f = Math.sin(t * 2.4 + x) * 4;
        line(g, "#7A2A28", 6 * s, () => (g.moveTo(x - k * s, hy - (y + 4 + f) * s), g.quadraticCurveTo(x - k * 0.4 * s, hy - (y + 20) * s, x, hy - y * s), g.quadraticCurveTo(x + k * 0.4 * s, hy - (y + 20) * s, x + k * s, hy - (y + 4 + f) * s)));
      }
    });
  },
};

/* Cut-paper garden ------------------------------------------------------ */

type Bloom = "poppy" | "daisy" | "tulip" | "corn" | "seed";

function bloom(g: Ctx, kind: Bloom, x: number, y: number, k: number, rot: number) {
  at(g, x, y, rot, k, () => {
    if (kind === "poppy") {
      for (const [a, c] of [[0.2, "#D9341F"], [1.8, "#E8472C"], [3.3, "#D9341F"], [4.8, "#E8472C"]] as const)
        at(g, 0, 0, a, 1, () => fill(g, c, () => (g.moveTo(0, 0), g.bezierCurveTo(-74, -28, -70, -112, -6, -100), g.bezierCurveTo(10, -118, 82, -100, 0, 0))));
      dot(g, "#1D2440", 0, 0, 24);
      for (let i = 0; i < 12; i++) dot(g, "#1D2440", Math.cos(i * 0.524) * 37, Math.sin(i * 0.524) * 37, 4.6);
      dot(g, "#FFD04A", 0, 0, 8);
    } else if (kind === "daisy") {
      for (let i = 0; i < 13; i++) at(g, 0, 0, (i / 13) * Math.PI * 2, 1, () => fill(g, "#FFFFFF", () => (g.moveTo(14, 0), g.bezierCurveTo(30, -22, 84, -20, 92, -2), g.bezierCurveTo(86, 18, 32, 18, 14, 0))));
      dot(g, "#F08A24", 0, 0, 27);
      for (let i = 0; i < 9; i++) dot(g, "#C9641A", Math.cos(i * 2.4) * (4 + i * 1.8), Math.sin(i * 2.4) * (4 + i * 1.8), 3);
    } else if (kind === "tulip") {
      fill(g, "#F27A97", () => (g.moveTo(-58, -96), g.quadraticCurveTo(-32, -92, -22, -62), g.quadraticCurveTo(-14, -100, 0, -118), g.quadraticCurveTo(14, -100, 22, -62), g.quadraticCurveTo(32, -92, 58, -96), g.bezierCurveTo(74, -30, 44, 10, 0, 10), g.bezierCurveTo(-44, 10, -74, -30, -58, -96)));
      fill(g, "#DB5078", () => (g.moveTo(0, -112), g.bezierCurveTo(34, -66, 32, -8, 0, 6), g.bezierCurveTo(-32, -8, -34, -66, 0, -112)));
    } else if (kind === "corn") {
      for (let i = 0; i < 11; i++) at(g, 0, 0, (i / 11) * Math.PI * 2, 1, () => fill(g, i % 2 ? "#2B55C9" : "#1E3C9E", () => (g.moveTo(8, 0), g.lineTo(62, -21), g.lineTo(54, -7), g.lineTo(72, 0), g.lineTo(54, 7), g.lineTo(62, 21), g.closePath())));
      dot(g, "#1D2440", 0, 0, 15);
    } else {
      for (let i = 0; i < 9; i++) {
        const a = -Math.PI / 2 + (i - 4) * 0.36;
        line(g, "#0F5A46", 4, () => (g.moveTo(0, 0), g.lineTo(Math.cos(a) * 62, Math.sin(a) * 62)));
        dot(g, "#FFFFFF", Math.cos(a) * 68, Math.sin(a) * 68, 9);
      }
    }
  });
}

export const garden: Template = {
  id: "garden",
  occasion: "thank-you",
  name: "Cut-paper garden",
  defaultInk: "#1B2A6B",
  inks: ["#1B2A6B", "#0F5A46", "#94202C", "#33241C"],
  textBox: (w, h) => box(w, h, (H) => [110, H * 0.075, 860, H * 0.5]),
  draw(ctx, w, h) {
    still(ctx, "garden", w, h, (g, H) => {
      const s = Math.min(1.25, Math.max(0.78, H / 1350));
      g.fillStyle = "#FFCF48";
      g.fillRect(0, 0, W, H);
      const stem = (x: number, x2: number, y2: number, c: string, ww = 11) => line(g, c, ww * s, () => (g.moveTo(x, H + 20), g.quadraticCurveTo(x + (x2 - x) * 0.15, H - y2 * s * 0.6, x2, H - y2 * s)));
      const green = "#0F5A46", mid = "#2E8A5E", blue = "#2B55C9";
      // Big back leaves, the cut-out kind
      const frond = (x: number, y: number, rot: number, len: number, c: string) =>
        at(g, x, H - y * s, rot, s, () => {
          line(g, c, 12, () => (g.moveTo(0, 0), g.lineTo(len, 0)));
          for (let i = 0; i < 6; i++) for (const q of [-1, 1]) leaf(g, c, len * (0.18 + i * 0.145), 0, q * (0.95 - i * 0.06), 100 - i * 9, 21);
          leaf(g, c, len * 0.96, 0, 0, 66, 19);
        });
      frond(66, -20, -1.72, 430, mid);
      frond(1000, -20, -1.42, 440, mid);
      frond(420, -30, -1.75, 270, blue);
      frond(700, -30, -1.36, 280, blue);
      const f: [Bloom, number, number, number, number, number, string][] = [
        ["seed", 190, 176, 452, 1.05, -0.12, green],
        ["seed", 930, 902, 470, 1.05, 0.1, green],
        ["corn", 300, 306, 366, 0.98, 0, green],
        ["tulip", 800, 806, 352, 1.02, 0.1, green],
        ["daisy", 60, 72, 330, 1.12, 0, green],
        ["poppy", 990, 988, 340, 1.12, 0.3, green],
        ["poppy", 214, 196, 232, 1.22, 0, green],
        ["daisy", 560, 556, 268, 1.1, 0.2, green],
        ["corn", 690, 676, 182, 1.05, 0.3, green],
        ["tulip", 420, 412, 214, 1.0, -0.12, green],
        ["daisy", 872, 872, 190, 1.14, 0, green],
      ];
      f.forEach(([, x, x2, y, , , c]) => stem(x, x2, y, c));
      for (const [x, y, a, l, q, c] of [[214, 60, -2.3, 170, 34, green], [200, 90, -0.8, 160, 32, mid], [556, 60, -2.2, 160, 33, green], [560, 90, -0.75, 176, 33, green], [872, 40, -2.25, 150, 32, mid], [990, 70, -2.5, 170, 34, green], [420, 40, -0.9, 150, 30, mid], [60, 70, -0.7, 150, 32, green], [690, 20, -2.4, 140, 30, green], [806, 90, -0.8, 160, 28, green]] as const)
        leaf(g, c, x, H - y * s, a, l * s, q * s, c === green ? mid : green);
      f.forEach(([kind, , x2, y, k, rot]) => bloom(g, kind, x2, H - y * s, k * s, rot));
      grain(g, H, 72);
    });
  },
};

/* Lemons ------------------------------------------------------------------ */

function lemon(g: Ctx, x: number, y: number, rot: number, k: number) {
  at(g, x, y, rot, k, () => {
    const p = () => (g.moveTo(-104, 0), g.bezierCurveTo(-84, -14, -72, -72, 0, -74), g.bezierCurveTo(66, -74, 82, -22, 108, -9), g.quadraticCurveTo(122, 0, 108, 11), g.bezierCurveTo(82, 26, 62, 74, -4, 74), g.bezierCurveTo(-72, 72, -86, 16, -104, 0));
    fill(g, "#FFD02E", p);
    g.save();
    g.beginPath(); p(); g.clip();
    oval(g, "#F2AE16", 16, 66, 122, 46, -0.12);
    oval(g, "#FFE27A", -22, -40, 46, 17, -0.26);
    const r = rng(9);
    for (let i = 0; i < 26; i++) dot(g, "rgba(196,128,8,.42)", -84 + r() * 176, -58 + r() * 116, 2.4);
    g.restore();
  });
}

function blossom(g: Ctx, x: number, y: number, k: number, rot: number) {
  at(g, x, y, rot, k, () => {
    for (let i = 0; i < 5; i++) at(g, 0, 0, (i / 5) * Math.PI * 2, 1, () => { fill(g, "#FFFFFF", () => (g.moveTo(4, 0), g.bezierCurveTo(16, -26, 56, -24, 60, 0), g.bezierCurveTo(56, 24, 16, 26, 4, 0))); line(g, "#D8E2EA", 2.5, () => (g.moveTo(18, 0), g.lineTo(42, 0))); });
    for (let i = 0; i < 8; i++) dot(g, "#F0A91A", Math.cos(i * 0.785) * 14, Math.sin(i * 0.785) * 14, 4);
    dot(g, "#7FA843", 0, 0, 7);
  });
}

export const lemons: Template = {
  id: "lemons",
  occasion: "thank-you",
  name: "Lemon branch",
  defaultInk: "#1C3A78",
  inks: ["#1C3A78", "#1F5A3C", "#8E2430", "#3A2A1E"],
  textBox: (w, h) => box(w, h, (H) => { const s = Math.min(1.25, Math.max(0.74, H / 1350)); return [150, 366 * s, 780, H - 746 * s]; }),
  draw(ctx, w, h) {
    still(ctx, "lemons", w, h, (g, H) => {
      const s = Math.min(1.25, Math.max(0.74, H / 1350));
      g.fillStyle = "#CFE4F4";
      g.fillRect(0, 0, W, H);
      const spray = (ox: number, oy: number, flip: 1 | -1) =>
        at(g, ox, oy, flip > 0 ? 0 : Math.PI, s, () => {
          line(g, "#6B4B2E", 15, () => (g.moveTo(-40, 22), g.bezierCurveTo(240, 128, 520, 60, 800, 132)));
          line(g, "#6B4B2E", 8, () => (g.moveTo(190, 88), g.quadraticCurveTo(206, 140, 194, 176), g.moveTo(470, 92), g.quadraticCurveTo(494, 134, 486, 168), g.moveTo(700, 108), g.quadraticCurveTo(760, 76, 806, 40)));
          const L: [number, number, number, number, number][] = [[60, 58, 1.9, 150, 0], [90, 66, -0.5, 170, 1], [240, 98, 1.0, 168, 1], [250, 98, -0.55, 170, 0], [180, 92, 2.5, 150, 0], [390, 94, -0.7, 160, 1], [430, 92, 2.2, 150, 1], [540, 88, 0.85, 172, 0], [560, 88, -0.6, 166, 0], [700, 108, 1.35, 150, 1], [790, 130, 0.25, 170, 0], [790, 128, 1.15, 130, 1], [806, 40, -0.1, 140, 1], [700, 100, -1.5, 120, 0]];
          for (const [x, y, a, l, c] of L) leaf(g, c ? "#3F8A4A" : "#1F6440", x, y, a, l, 33, c ? "#2A6E3B" : "#4C9A5A");
          lemon(g, 188, 246, 1.42, 0.98);
          lemon(g, 482, 236, 1.7, 0.92);
          lemon(g, 330, 160, 0.4, 0.74);
          blossom(g, 640, 84, 0.92, 0.3);
          blossom(g, 90, 108, 0.74, 0.8);
          blossom(g, 868, 70, 0.62, 0.1);
        });
      spray(0, 0, 1);
      spray(W, H, -1);
      grain(g, H, 28);
    });
    inUnits(ctx, w, h, () => {});
  },
};

const backgrounds: Record<Design, string> = { garden: "#FFCF48", note: "#fffaf0", photo: "#fffdf6", cake: "#f9cadd", sunrise: "#FFDDA0", lemons: "#CFE4F4", fireworks: "#FBFBF8", recipe: "#fff9e7" };
export const backgroundOf = (design: Design) => backgrounds[design];

/** Draw only the background. Message and credit are composed separately at output size. */
export function drawArt(g: Ctx, design: Design, H: number, photo?: HTMLCanvasElement): void {
  const existing = { garden, sunrise, lemons, fireworks };
  if (design in existing) {
    existing[design as keyof typeof existing].draw(g, W, H, 1);
    return;
  }
  const navy = "#203879", red = "#c14735", cream = "#fff9e9";
  const rect = (x: number, y: number, w: number, h: number, color: string) => { g.fillStyle = color; g.fillRect(x, y, w, h); };
  const shape = (d: string, color: string) => { g.fillStyle = color; g.fill(new Path2D(d)); };
  rect(0, 0, W, H, backgrounds[design]);
  if (design === "note") {
    g.strokeStyle = "#4b6990"; g.lineWidth = 3; g.strokeRect(34, 34, 1012, H - 68);
    g.lineWidth = 1.5; g.strokeRect(44, 44, 992, H - 88);
    at(g, 540, 147, -.14, 1, () => shape("M0 36 C-12 23 -64 -2 -41 -30 Q-22 -50 0 -18 Q32 -54 45 -21 Q60 0 0 36", red));
  }
  if (design === "cake") {
    at(g, 540, H, 0, Math.min(H / 1350, 1.23), () => {
      oval(g, "#8851a0", 0, -110, 370, 58); rect(-279, -310, 558, 191, "#e85332");
      oval(g, "#e85332", 0, -119, 279, 42); rect(-279, -215, 558, 25, cream); oval(g, cream, 0, -307, 279, 62);
      for (let j = 0; j < 9; j++) oval(g, cream, -248 + j * 62, -298 + 40 * Math.sin(Math.PI * j / 8), 31, 42);
      for (let j = -2; j <= 2; j++) at(g, j * 94, -308, .07 * j, 1, () => {
        rect(-14, -147, 28, 147, j % 2 ? red : navy);
        for (let n = 1; n <= 5; n++) rect(-14, -n * 24, 28, 7, "#fff2ca");
        shape("M0 -154 Q-45 -172 7 -222 Q42 -161 0 -154", "#fa701e"); oval(g, "#ffdf38", 0, -173, 10, 16);
      });
      for (const [x, y] of [[-368, -360], [338, -460], [420, -236], [-305, -518]]) at(g, x, y, 0, 1, () => shape("M0 -45 L9 -9 L32 0 L9 9 L0 45 L-9 9 L-32 0 L-9 -9Z", "#fffbea"));
    });
  }
  if (design === "photo") {
    const frame = { x: 52, y: 52, w: 976, h: Math.round(H * .62) };
    g.save(); g.beginPath(); g.rect(frame.x, frame.y, frame.w, frame.h); g.clip();
    if (photo && photo.width && photo.height) {
      const k = Math.max(frame.w / photo.width, frame.h / photo.height);
      g.drawImage(photo, frame.x + (frame.w - photo.width * k) / 2, frame.y + (frame.h - photo.height * k) / 2, photo.width * k, photo.height * k);
    } else {
      rect(frame.x, frame.y, frame.w, frame.h, "#e8e8dd");
      const y = frame.y + frame.h / 2;
      g.lineWidth = 5; g.strokeStyle = "#9aa89b"; g.strokeRect(420, y - 94, 240, 160);
      g.beginPath(); g.moveTo(426, y + 54); g.lineTo(496, y - 17); g.lineTo(540, y + 27); g.lineTo(590, y - 38); g.lineTo(654, y + 50); g.stroke();
      oval(g, "#9aa89b", 482, y - 53, 15, 15);
      g.fillStyle = "#445e50"; g.font = "500 34px sans-serif"; g.textAlign = "center";
      g.fillText("Choose your photo", 540, y + 133);
    }
    g.restore();
  }
  if (design === "recipe") {
    for (const y of [0, H - 60]) for (let j = 0; j < 36; j++) {
      rect(j * 30, y, 30, 30, j % 2 ? "#f8af91" : "#de573b");
      rect(j * 30, y + 30, 30, 30, j % 2 ? "#de573b" : "#f8af91");
    }
    at(g, 922, 169, .45, 1, () => { oval(g, red, 0, -32, 23, 37); rect(-6, -10, 12, 106, red); });
  }
}
