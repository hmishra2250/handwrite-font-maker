// Original local card artwork, drawing on the owner's Content Loop Jam and everyday-object illustrations.
type Ctx = CanvasRenderingContext2D;
const violet = "#3d278e", paper = "#fffdf8", coral = "#ed7597", green = "#37705b";
function rect(g: Ctx, x: number, y: number, w: number, h: number, colour: string) {
  g.fillStyle = colour; g.fillRect(x, y, w, h);
}
function shape(g: Ctx, d: string, colour: string) {
  g.fillStyle = colour; g.fill(new Path2D(d));
}
function oval(g: Ctx, x: number, y: number, rx: number, ry: number, colour: string) {
  g.fillStyle = colour; g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); g.fill();
}
function stroke(g: Ctx, d: string, colour: string, width = 4) {
  g.strokeStyle = colour; g.lineWidth = width; g.lineCap = "round"; g.lineJoin = "round"; g.stroke(new Path2D(d));
}
function at(g: Ctx, x: number, y: number, rotation: number, scale: number, draw: () => void) {
  g.save(); g.translate(x, y); g.rotate(rotation); g.scale(scale, scale); draw(); g.restore();
}
function strawberry(g: Ctx, x: number, y: number, scale: number, rotation: number) {
  at(g, x, y, rotation, scale, () => {
    shape(g, "M0 94C-18 83-78 12-63-27C-50-58-15-52 0-36C20-55 52-56 65-27C82 13 20 83 0 94Z", "#e94e55");
    shape(g, "M-4-31L-47-66L-30-21L-70-25L-32-5L-8-18L0-58L14-22L47-42L34-8L66-8L21 4L0-18Z", green);
    for (const [a, b] of [[-37, 7], [-8, 12], [26, 9], [-27, 33], [8, 38], [-2, 65], [41, -13]])
      oval(g, a, b, 3.5, 6, "#ffe5a1");
  });
}
function heart(g: Ctx, x: number, y: number, s: number, colour: string) {
  at(g, x, y, -.08, s, () => shape(g, "M0 38C-16 23-58-4-40-27C-25-47-8-34 0-22C17-47 40-40 44-21C49 0 20 24 0 38Z", colour));
}
function scallop(g: Ctx, x: number, y: number, w: number, h: number, colour: string) {
  rect(g, x, y, w, h, colour);
  for (let a = x + 22; a < x + w; a += 44) { oval(g, a, y, 23, 23, colour); oval(g, a, y + h, 23, 23, colour); }
  for (let b = y + 22; b < y + h; b += 44) { oval(g, x, b, 23, 23, colour); oval(g, x + w, b, 23, 23, colour); }
}
function graph(g: Ctx, H: number) {
  rect(g, 0, 0, 1080, H, "#f4f0ff");
  g.strokeStyle = "#ddd5ef"; g.lineWidth = 1.2; g.beginPath();
  for (let x = 0; x <= 1080; x += 24) { g.moveTo(x, 0); g.lineTo(x, H); }
  for (let y = 0; y <= H; y += 24) { g.moveTo(0, y); g.lineTo(1080, y); }
  g.stroke();
}
function jam(g: Ctx, H: number) {
  rect(g, 0, 0, 1080, H, "#ffe9df");
  g.save(); g.globalAlpha = .6;
  for (let i = 0; i < 1080; i += 84) rect(g, i, 0, 42, H, "#f2a5a5");
  for (let i = 0; i < H; i += 84) rect(g, 0, i, 1080, 42, "#f2a5a5");
  g.restore();
  // The scalloped label leaves the handwriting entirely on plain paper.
  scallop(g, 84, H * .205, 912, H * .60, coral);
  rect(g, 102, H * .218, 876, H * .574, paper);
  g.strokeStyle = violet; g.lineWidth = 2; g.strokeRect(119, H * .232, 842, H * .545);
  at(g, 540, H * .115, -.07, Math.min(1.25, H / 1350), () => {
    oval(g, 0, 52, 120, 18, "#d78488");
    shape(g, "M-83-35Q-106-20-105 2L-99 63Q-97 88-74 88H74Q97 88 99 63L105 2Q106-20 83-35Z", "#bc3e56");
    rect(g, -107, -50, 214, 34, "#f8b2c4");
    for (let x = -98; x < 100; x += 31) rect(g, x, -50, 12, 34, paper);
    rect(g, -68, 3, 136, 53, "#ffe8ba");
    strawberry(g, 0, 24, .32, .15);
  });
  strawberry(g, 210, H * .887, .85, -.38);
  strawberry(g, 854, H * .875, .93, .27);
  strawberry(g, 702, H * .923, .46, -.3);
  at(g, 440, H * .895, .2, 1, () => {
    oval(g, 0, 0, 128, 28, "#cb8390"); oval(g, 0, -8, 122, 25, paper);
    shape(g, "M-83-21L11-73L89-15Z", "#f0c185");
    shape(g, "M-83-21L11-73L89-15L83 1L-78-5Z", "#bd3d55");
    shape(g, "M-69-28L10-63L65-24Z", "#f1aaa2");
  });
}
function coffee(g: Ctx) {
  oval(g, 0, 24, 92, 32, "#7da9a2"); oval(g, 0, 9, 87, 29, paper);
  g.strokeStyle = paper; g.lineWidth = 15; g.beginPath(); g.ellipse(65, -18, 27, 28, 0, 0, Math.PI * 2); g.stroke();
  shape(g, "M-62-57H62L54 8Q48 34 0 34Q-48 34-54 8Z", paper);
  oval(g, 0, -57, 62, 20, "#dfd8ed"); oval(g, 0, -58, 50, 13, "#82513d");
  stroke(g, "M-19-85Q-43-104-19-121M15-85Q39-105 16-123", violet, 4);
}
function plant(g: Ctx) {
  shape(g, "M-6-32Q-85-45-95-139Q-7-123-6-32Z", green);
  shape(g, "M5-30Q89-47 90-131Q6-121 5-30Z", "#62a58a");
  shape(g, "M0-34Q-48-107 0-200Q52-105 0-34Z", "#84bea0");
  shape(g, "M-62-46H62L47 57H-47Z", violet); rect(g, -73, -52, 146, 22, "#8064bd");
  stroke(g, "M-26-16L-22 32M0-16V32M26-16L22 32", "#a18bd6", 4);
}
function cat(g: Ctx) {
  shape(g, "M-76 78Q-76-49 0-49Q76-49 76 78Z", "#e69c55");
  stroke(g, "M62 58Q133 49 112-23", "#e69c55", 22);
  shape(g, "M-62-124L-24-91H27L65-126L69-49Q57-2 0-2Q-58-2-69-48Z", "#e69c55");
  shape(g, "M-51-103L-28-84L-51-68ZM52-104L29-84L52-69Z", "#e1778d");
  oval(g, -29, -54, 7, 9, violet); oval(g, 29, -54, 7, 9, violet);
  shape(g, "M-10-35H10L0-24Z", violet);
  stroke(g, "M-2-24Q-13-11-22-23M2-24Q13-11 22-23M-50-31L-83-37M-51-19L-83-13M50-31L83-37M51-19L83-13", violet, 3);
  oval(g, -29, 77, 24, 11, paper); oval(g, 29, 77, 24, 11, paper);
}
function things(g: Ctx, H: number) {
  graph(g, H);
  rect(g, 48, 0, 3, H, "#f2b0be");
  rect(g, 109, H * .223, 876, H * .54, "#ddd4ee");
  rect(g, 96, H * .214, 888, H * .54, paper);
  at(g, 274, H * .215, -.07, 1, () => rect(g, -76, -17, 152, 34, "#ffe65c"));
  at(g, 830, H * .214, .07, 1, () => rect(g, -72, -17, 144, 34, "#b8d9c5"));
  at(g, 240, H * .13, -.13, .91, () => coffee(g));
  at(g, 765, H * .14, .08, .67, () => plant(g));
  at(g, 570, H * .865, .08, .9, () => cat(g));
  at(g, 217, H * .884, -.18, 1, () => {
    rect(g, -81, -34, 162, 107, coral); rect(g, -75, -40, 150, 97, "#ffe65c");
    stroke(g, "M-58-18H54M-58 3H31M-58 24H45", violet, 4);
  });
  at(g, 853, H * .865, .22, 1, () => {
    rect(g, -59, -82, 118, 144, "#84b4bd"); rect(g, -48, -70, 96, 121, "#b4d5d9");
    heart(g, 0, -10, .57, coral); rect(g, -59, 62, 118, 13, violet);
  });
  heart(g, 492, H * .11, .36, coral);
  stroke(g, `M90 ${H * .85}l14 8m-12 12l17-1M963 ${H * .13}l-12 13m21 1l-16 5`, violet, 4);
}
function letter(g: Ctx, H: number) {
  rect(g, 0, 0, 1080, H, "#f3acc5");
  for (let i = 0; i < 1080; i += 100) for (let j = 0; j < H; j += 100) oval(g, i + 30, j + 30, 3, 3, "#d77f9e");
  scallop(g, 71, H * .195, 938, H * .605, "#be405f");
  scallop(g, 83, H * .205, 914, H * .585, paper);
  g.strokeStyle = "#d28ca4"; g.lineWidth = 3; g.strokeRect(117, H * .233, 846, H * .537);
  at(g, 824, H * .112, .11, 1, () => {
    scallop(g, -62, -70, 124, 140, paper); rect(g, -49, -57, 98, 114, "#bed7d4");
    heart(g, 0, 2, .67, "#c74968");
  });
  stroke(g, `M320 ${H * .112}q55-24 110 0t110 0t110 0M320 ${H * .127}q55-24 110 0t110 0t110 0M320 ${H * .142}q55-24 110 0t110 0t110 0`, "#b36d92", 3);
  at(g, 540, H * .90, -.07, .9, () => {
    rect(g, -164, -64, 328, 157, "#dc6388");
    shape(g, "M-164-64L0-172L164-64Z", "#ef86a5");
    shape(g, "M-143-59L0 29L144-59Z", "#fff1e4");
    shape(g, "M-164-64L0 39L164-64V93H-164Z", "#fa91ae");
    stroke(g, "M-164 93L-32-1M164 93L32-1", "#d36589", 3);
    heart(g, 0, 34, .55, "#b23759");
  });
  heart(g, 218, H * .877, .52, "#c94f75");
  heart(g, 871, H * .884, .66, "#fff4d7");
}

/** Drawing never enters the shared quiet writing area from 25% to 75% of the card height. */
export function drawIllustrated(g: Ctx, design: "jam" | "things" | "letter", H: number): void {
  g.save();
  ({ jam, things, letter })[design](g, H);
  g.restore();
}
