import type { Design } from "./options";
import { inSlot, photoLayout, slotPath } from "./layout";
type Ctx = CanvasRenderingContext2D;
const colours = ["#e96c68", "#ffc94e", "#3c659f", "#669b77", "#a477b9"];
const rect = (g: Ctx, x: number, y: number, w: number, h: number, c: string) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
const dot = (g: Ctx, x: number, y: number, r: number, c: string) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); };
function sparkle(g: Ctx, x: number, y: number, r: number, c: string) {
  g.fillStyle = c; g.beginPath();
  for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, n = i % 2 ? r * .22 : r; const px = x + Math.cos(a) * n, py = y + Math.sin(a) * n; if (i) g.lineTo(px, py); else g.moveTo(px, py); }
  g.closePath(); g.fill();
}
function daisy(g: Ctx, x: number, y: number, r: number, c: string) {
  for (let i = 0; i < 9; i++) { const a = i * Math.PI * 2 / 9; g.fillStyle = c; g.beginPath(); g.ellipse(x + Math.cos(a) * r * .65, y + Math.sin(a) * r * .65, r * .5, r * .25, a, 0, Math.PI * 2); g.fill(); }
  dot(g, x, y, r * .3, "#f6bd42");
}

const paper = "#fff8e9";
const backgrounds: Partial<Record<Design, string>> = {
  photo: "#fffaf2", portrait: "#ff9978", instant: "#c8bcf2", bloom: "#f5e7b7",
  stamp: "#c3e5ea", night: "#1f2355", keepsake: "#e7dcca", sunbeam: "#ffda72",
  duo: "#f9bac2", booth: "#8ccee0", grid: "#dcabdb", film: "#efae72",
  album: "#adc8ac", confetti: "#9274dc",
};

/** All decoration is under the photos, so the exported crops contain only visible pixels. */
export function drawPhotoArt(g: Ctx, design: Design, H: number) {
  const layout = photoLayout(design, H);
  if (!layout) return false;
  const { slots, box } = layout;
  const base = backgrounds[design] ?? paper;
  rect(g, 0, 0, 1080, H, base);
  const s = slots[0];
  const block = (x: number, y: number, w: number, h: number, fill: string, angle: number) => {
    g.save(); g.translate(x, y); g.rotate(angle); rect(g, -w / 2, -h / 2, w, h, fill); g.restore();
  };
  const scatter = (height: number) => {
    for (let i = 0; i < 90; i++) {
      const x = (i * 493 + 11) % 1080, y = (i * 177.73 + 23) % height;
      if (i % 4) block(x, y, 12, 28, [...colours, paper][i % 6], i * 1.9);
      else sparkle(g, x, y, 21, paper);
    }
  };
  const frame = (margin: number, fill: string) => {
    rect(g, margin, margin, 1080 - 2 * margin, H - margin * 2, fill);
  };
  if (design === "photo") {
    for (let i = 0; i < 28; i++) rect(g, 59 + i * 35, H - 44, 18, 4, "#be6152");
  }
  if (design === "portrait") {
    scatter(.63 * H);
    block(540, H * .33, 670, H * .56, "#804aa1", -.12);
    block(540, H * .33, 670, H * .54, "#ffe070", .08);
    for (const x of [118, 962]) daisy(g, x, H * .52, 68, "#fff9d5");
    rect(g, 0, H * .64, 1080, H * .36, "#ffe9c6");
  }
  if (design === "instant") {
    for (let i = 0; i < H; i += 42) rect(g, 0, i, 1080, 2, "#af9fe1");
    for (let i = 0; i < 1080; i += 42) rect(g, i, 0, 2, H, "#af9fe1");
    block(552, H * .36 + 12, 874, H * .56, "#856dba", -.035);
    block(540, H * .36, 874, H * .56, paper, -.035);
    block(518, H * .082, 264, 64, "#ffdf5e", -.13);
    sparkle(g, 961, H * .58, 67, "#f8696e");
  }
  if (design === "bloom") {
    for (let i = 0; i < 30; i++) {
      const a = i * Math.PI / 15;
      daisy(g, 540 + Math.cos(a) * 360, H * .325 + Math.sin(a) * (s.h / 2 + 39), i % 2 ? 54 : 34,
        ["#db5461", "#739354", paper, "#e8895b", "#fef8d3"][i % 5]);
    }
  }
  if (design === "stamp") {
    for (let i = -H; i < H + 500; i += 55) block(540, i, 3200, 30, Math.abs(i + H) % 110 ? "#da4649" : "#316b92", -.7);
    frame(22, base);
    rect(g, s.x - 34, s.y - 34, s.w + 68, s.h + 68, paper);
    for (let i = 0; i <= 20; i++) for (const y of [s.y - 34, s.y + s.h + 34]) dot(g, 108 + i * 43, y, 11, base);
    for (let i = 0; i <= 15; i++) for (const x of [s.x - 34, s.x + s.w + 34]) dot(g, x, s.y - 20 + i * (s.h + 40) / 15, 11, base);
    g.strokeStyle = "#385e80"; g.lineWidth = 5;
    for (const r of [67, 81]) { g.beginPath(); g.arc(914, s.y + s.h - 4, r, 0, Math.PI * 2); g.stroke(); }
  }
  if (design === "night") {
    for (let i = 0; i < 110; i++) {
      const x = (i * 139.4) % 1080, y = (i * 117.5) % H;
      if (y > H * .64 && x > 90 && x < 990) continue;
      if (i % 5) dot(g, x, y, 2 + i % 4, "#a7acff");
      else sparkle(g, x, y, 16 + i % 24, "#ffdd76");
    }
    g.fillStyle = "#ffd572"; g.beginPath(); g.ellipse(483, s.y + s.h / 2 + 16, 302, s.h / 2 + 19, 0, 0, Math.PI * 2); g.fill();
  }
  if (design === "keepsake") {
    frame(40, "#b89762"); frame(44, "#fffaec");
    for (const x of [s.x, s.x + s.w]) for (const y of [s.y, s.y + s.h]) block(x, y, 90, 90, "#54332b", Math.PI / 4);
    for (const x of [480, 540, 600]) block(x, H * .63, 17, 17, "#a87842", Math.PI / 4);
  }
  if (design === "sunbeam") {
    g.save(); g.translate(540, H * .34);
    for (let i = 0; i < 23; i++) {
      g.rotate(Math.PI * 2 / 23); g.fillStyle = "#ff9d44"; g.beginPath(); g.moveTo(0, 0);
      g.lineTo(2500, 0); g.lineTo(2500, 310); g.fill();
    }
    g.restore();
    rect(g, 0, H * .625, 1080, H * .375, paper);
    for (let x = 0; x <= 1080; x += 60) dot(g, x, H * .625, 31, paper);
  }
  if (design === "duo") {
    for (let x = 0; x < 1080; x += 80) rect(g, x, 0, 40, H * .59, "#f799a8");
    rect(g, 0, H * .59, 1080, H * .41, "#fbe1df");
    g.save(); g.translate(540, H * .61); g.fillStyle = "#ce384d";
    g.fill(new Path2D("M0 48 C-117 -26 -35 -79 0 -30 C35 -79 117 -26 0 48")); g.restore();
  }
  if (design === "booth") {
    rect(g, 94, 78, 410, H - 115, "#4b899d");
    rect(g, 75, 56, 410, H - 115, "#25203b");
    for (let i = 0; i < 12; i++) for (const y of [78, H - 97]) rect(g, 99 + i * 31, y, 16, 16, "#faeee2");
    for (const [x, y] of [[625, .14], [875, .8], [731, .88]]) sparkle(g, x, H * y, 68, "#fff191");
    block(268, 56, 195, 60, "#ff867a", -.125);
  }
  if (design === "grid") {
    rect(g, 0, H * .5, 1080, H * .5, "#ffb77d");
    rect(g, 540, 0, 540, H * .5, "#a2d0c8");
    rect(g, 540, H * .5, 540, H * .5, "#97a6ec");
    rect(g, 0, H * .375, 1080, H * .25, paper);
    for (const x of [52, 1028]) daisy(g, x, H / 2, 42, "#f76661");
  }
  if (design === "film") {
    rect(g, 0, H * .14, 1080, H * .44, "#24253a");
    for (let i = 0; i < 22; i++) for (const y of [.17, .55]) rect(g, 3 + i * 50, H * y - 10, 24, 20, paper);
    rect(g, 48, H * .61, 984, H * .31, "#fff4cd");
    for (let i = 0; i <= 20; i++) for (const x of [48, 1032]) dot(g, x, (.61 + .31 * i / 20) * H, 9, base);
  }
  if (design === "album") {
    block(540, H * .23, 894, H * .34, "#447664", -.037);
    rect(g, 68, box.y - 26, 944, box.h + 52, paper);
    for (const x of [86, 994]) block(x, box.y - 10, 125, 40, "#e9b445", x === 86 ? -.5 : .5);
  }
  if (design === "confetti") {
    scatter(H);
    rect(g, 46, H * .375, 988, H * .25, "#ffedac");
    for (let i = 0; i < 22; i++) for (const y of [.375, .625]) dot(g, 68.5 + i * 943 / 21, H * y, 22.6, "#ffedac");
  }
  for (const slot of slots) inSlot(g, slot, () => {
    slotPath(g, slot); g.strokeStyle = design === "night" ? "#fff1bd" : paper;
    g.lineWidth = design === "booth" || design === "film" ? 0.5 : 22; g.stroke();
  });
  return true;
}
