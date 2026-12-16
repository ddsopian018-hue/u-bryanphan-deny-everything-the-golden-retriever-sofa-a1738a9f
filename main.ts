// Deny Everything: The Golden Retriever Sofa Cushion Contest — v2
// Changed hinge: police lineup / mugshot. The golden retriever stands
// center-frame in a height-chart lineup holding a placard, flanked by two
// smaller innocent suspects (cat, teddy), shredded cushion as Exhibit A on
// the table, fluff stuck to its head, one paw raised in denial, side-eye
// toward the cushion. No rendered words anywhere.
import { deflateSync } from "node:zlib";
import { writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";

const W = 1024, H = 1024, SS = 2; // supersample 2x, box-downsample
const RW = W * SS, RH = H * SS;
const buf = new Uint8Array(RW * RH * 3);

type Col = [number, number, number];
const C = (hex: number): Col => [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];

function blend(x: number, y: number, c: Col, a: number): void {
  if (x < 0 || y < 0 || x >= RW || y >= RH) return;
  const i = (y * RW + x) * 3;
  buf[i] = buf[i] + (c[0] - buf[i]) * a;
  buf[i + 1] = buf[i + 1] + (c[1] - buf[i + 1]) * a;
  buf[i + 2] = buf[i + 2] + (c[2] - buf[i + 2]) * a;
}

// Generic shape fill: test each pixel in the bbox (coords in 1024-space).
function fill(
  x0: number, y0: number, x1: number, y1: number,
  inside: (x: number, y: number) => boolean, c: Col, a = 1,
): void {
  const sx = Math.max(0, Math.floor(x0 * SS)), ex = Math.min(RW - 1, Math.ceil(x1 * SS));
  const sy = Math.max(0, Math.floor(y0 * SS)), ey = Math.min(RH - 1, Math.ceil(y1 * SS));
  for (let y = sy; y <= ey; y++)
    for (let x = sx; x <= ex; x++)
      if (inside((x + 0.5) / SS, (y + 0.5) / SS)) blend(x, y, c, a);
}

function rect(x: number, y: number, w: number, h: number, c: Col, a = 1): void {
  fill(x, y, x + w, y + h, (px, py) => px >= x && px <= x + w && py >= y && py <= y + h, c, a);
}
function rrect(x: number, y: number, w: number, h: number, r: number, c: Col, a = 1): void {
  fill(x, y, x + w, y + h, (px, py) => {
    const dx = Math.max(x + r - px, 0, px - (x + w - r));
    const dy = Math.max(y + r - py, 0, py - (y + h - r));
    return dx * dx + dy * dy <= r * r;
  }, c, a);
}
function ellipse(cx: number, cy: number, rx: number, ry: number, c: Col, a = 1, rot = 0): void {
  const m = Math.max(rx, ry);
  const cos = Math.cos(rot), sin = Math.sin(rot);
  fill(cx - m, cy - m, cx + m, cy + m, (px, py) => {
    const dx = px - cx, dy = py - cy;
    const u = (dx * cos + dy * sin) / rx, v = (-dx * sin + dy * cos) / ry;
    return u * u + v * v <= 1;
  }, c, a);
}
function circle(cx: number, cy: number, r: number, c: Col, a = 1): void {
  ellipse(cx, cy, r, r, c, a);
}
function poly(pts: [number, number][], c: Col, a = 1): void {
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const [x, y] of pts) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  fill(x0, y0, x1, y1, (px, py) => {
    let inside = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const [xi, yi] = pts[i], [xj, yj] = pts[j];
      if ((yi > py) !== (yj > py) && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
  }, c, a);
}
function capsule(x0: number, y0: number, x1: number, y1: number, r: number, c: Col, a = 1): void {
  const dx = x1 - x0, dy = y1 - y0, len2 = dx * dx + dy * dy || 1;
  fill(Math.min(x0, x1) - r, Math.min(y0, y1) - r, Math.max(x0, x1) + r, Math.max(y0, y1) + r, (px, py) => {
    let t = ((px - x0) * dx + (py - y0) * dy) / len2;
    t = Math.max(0, Math.min(1, t));
    const qx = x0 + t * dx - px, qy = y0 + t * dy - py;
    return qx * qx + qy * qy <= r * r;
  }, c, a);
}
function arc(cx: number, cy: number, r: number, a0: number, a1: number, thick: number, c: Col, a = 1): void {
  const steps = Math.max(8, Math.floor(Math.abs(a1 - a0) * r / 4));
  let prev: [number, number] = [cx + r * Math.cos(a0), cy + r * Math.sin(a0)];
  for (let i = 1; i <= steps; i++) {
    const t = a0 + ((a1 - a0) * i) / steps;
    const p: [number, number] = [cx + r * Math.cos(t), cy + r * Math.sin(t)];
    capsule(prev[0], prev[1], p[0], p[1], thick / 2, c, a);
    prev = p;
  }
}
// Puffy cloud of overlapping circles — cushion stuffing / fluff.
function fluff(cx: number, cy: number, s: number, seed: number): void {
  const white = C(0xffffff), shade = C(0xdfe6ee);
  const blobs: [number, number, number][] = [
    [0, 0, 1], [-0.8, 0.25, 0.7], [0.8, 0.25, 0.72], [-0.45, -0.45, 0.68],
    [0.45, -0.5, 0.7], [0, 0.5, 0.75], [-1.15, 0.55, 0.45], [1.15, 0.55, 0.48],
  ];
  for (const [dx, dy, r] of blobs) {
    const wob = Math.sin(seed * 12.9898 + dx * 78.233) * 0.12;
    circle(cx + (dx + wob) * s, cy + dy * s + 3, r * s, shade);
  }
  for (const [dx, dy, r] of blobs) {
    const wob = Math.sin(seed * 12.9898 + dx * 78.233) * 0.12;
    circle(cx + (dx + wob) * s, cy + dy * s, r * s, white);
  }
}

// ---------- palette ----------
const wallDark = C(0x22303f), wallPanel = C(0xe9e1cb), chartLine = C(0x8d99a6);
const floor = C(0x2c3a48), ink = C(0x1b1b22);
const gold = C(0xe0a33e), goldDark = C(0xb97824), goldLight = C(0xf6cf8a), cream = C(0xfbeed3);
const pink = C(0xe88ca0), cushionRed = C(0xa63a4a), cushionDark = C(0x7e2a38);
const catGrey = C(0x9aa5b1), catDark = C(0x6e7a88), teddy = C(0x9c6b43), teddyLight = C(0xd9b48c);
const wood = C(0x5d4630), woodDark = C(0x43301f), placard = C(0xf7f4ec), barGrey = C(0x555c66);
const sweat = C(0x6fc3e7), redLight = C(0xe5484d), blueLight = C(0x3e7bfa);

// ---------- background: lineup wall + height chart ----------
rect(0, 0, W, H, wallDark);
rrect(56, 48, 912, 812, 18, wallPanel);
// height-chart horizontal lines
for (let i = 0; i < 8; i++) {
  const y = 140 + i * 96;
  rect(56, y, 912, i % 2 === 0 ? 7 : 4, chartLine, 0.75);
  rect(56, y - 16, 54, 7, chartLine, 0.9); // tick marks, left
  rect(914, y - 16, 54, 7, chartLine, 0.9); // tick marks, right
}
// police light glow, top corners
circle(96, 96, 58, redLight, 0.28); circle(96, 96, 30, redLight, 0.85);
circle(928, 96, 58, blueLight, 0.28); circle(928, 96, 30, blueLight, 0.85);
// floor
rect(0, 860, W, 164, floor);
rect(0, 860, W, 8, C(0x1a242f));
// spotlight pool behind the dog
ellipse(512, 500, 330, 400, C(0xffffff), 0.35);

// ---------- suspect 1: cat (left, small, innocent) ----------
(function cat(cx: number, base: number): void {
  ellipse(cx, base - 105, 78, 108, catGrey);                 // body
  ellipse(cx, base - 78, 48, 70, C(0xcdd5dd));               // belly
  capsule(cx - 62, base - 40, cx - 108, base - 128, 17, catGrey); // tail up
  circle(cx - 110, base - 138, 20, catDark);
  poly([[cx - 66, base - 268], [cx - 58, base - 336], [cx - 8, base - 292]], catGrey); // ears
  poly([[cx + 66, base - 268], [cx + 58, base - 336], [cx + 8, base - 292]], catGrey);
  poly([[cx - 54, base - 282], [cx - 50, base - 316], [cx - 22, base - 292]], pink);
  poly([[cx + 54, base - 282], [cx + 50, base - 316], [cx + 22, base - 292]], pink);
  circle(cx, base - 238, 74, catGrey);                        // head
  // stripes
  capsule(cx - 30, base - 306, cx - 30, base - 284, 6, catDark);
  capsule(cx, base - 312, cx, base - 288, 6, catDark);
  capsule(cx + 30, base - 306, cx + 30, base - 284, 6, catDark);
  // wide innocent eyes looking UP (away from the crime)
  ellipse(cx - 28, base - 248, 17, 21, C(0xffffff));
  ellipse(cx + 28, base - 248, 17, 21, C(0xffffff));
  circle(cx - 28, base - 258, 8, ink); circle(cx + 28, base - 258, 8, ink);
  circle(cx - 25, base - 262, 3, C(0xffffff)); circle(cx + 31, base - 262, 3, C(0xffffff));
  poly([[cx - 8, base - 222], [cx + 8, base - 222], [cx, base - 210]], pink); // nose
  arc(cx - 11, base - 212, 12, 0.15 * Math.PI, 0.85 * Math.PI, 5, ink);
  arc(cx + 11, base - 212, 12, 0.15 * Math.PI, 0.85 * Math.PI, 5, ink);
  // whiskers
  capsule(cx - 44, base - 218, cx - 92, base - 228, 3, catDark);
  capsule(cx - 44, base - 208, cx - 90, base - 200, 3, catDark);
  capsule(cx + 44, base - 218, cx + 92, base - 228, 3, catDark);
  capsule(cx + 44, base - 208, cx + 90, base - 200, 3, catDark);
  // paws raised in surrender
  capsule(cx - 58, base - 150, cx - 104, base - 216, 18, catGrey);
  capsule(cx + 58, base - 150, cx + 104, base - 216, 18, catGrey);
  circle(cx - 108, base - 226, 22, catGrey); circle(cx + 108, base - 226, 22, catGrey);
  ellipse(cx - 108, base - 226, 10, 12, pink); ellipse(cx + 108, base - 226, 10, 12, pink);
  ellipse(cx - 42, base - 8, 34, 15, catDark); ellipse(cx + 42, base - 8, 34, 15, catDark); // feet
})(196, 872);

// ---------- suspect 2: teddy bear (right, small, innocent) ----------
(function bear(cx: number, base: number): void {
  ellipse(cx, base - 100, 80, 104, teddy);
  ellipse(cx, base - 82, 50, 68, teddyLight);
  circle(cx - 58, base - 296, 34, teddy); circle(cx + 58, base - 296, 34, teddy); // ears
  circle(cx - 58, base - 296, 17, teddyLight); circle(cx + 58, base - 296, 17, teddyLight);
  circle(cx, base - 232, 72, teddy);                          // head
  ellipse(cx, base - 206, 38, 28, teddyLight);                // muzzle
  ellipse(cx, base - 222, 15, 11, ink);                       // nose
  capsule(cx, base - 212, cx, base - 196, 5, ink);
  arc(cx - 13, base - 200, 14, 0.1 * Math.PI, 0.9 * Math.PI, 5, ink);
  arc(cx + 13, base - 200, 14, 0.1 * Math.PI, 0.9 * Math.PI, 5, ink);
  // button eyes, also looking up
  circle(cx - 27, base - 252, 10, ink); circle(cx + 27, base - 252, 10, ink);
  circle(cx - 30, base - 256, 3.5, C(0xffffff)); circle(cx + 24, base - 256, 3.5, C(0xffffff));
  // arms up in surrender
  capsule(cx - 62, base - 148, cx - 112, base - 214, 22, teddy);
  capsule(cx + 62, base - 148, cx + 112, base - 214, 22, teddy);
  circle(cx - 116, base - 224, 26, teddy); circle(cx + 116, base - 224, 26, teddy);
  ellipse(cx - 116, base - 224, 12, 14, teddyLight); ellipse(cx + 116, base - 224, 12, 14, teddyLight);
  ellipse(cx - 46, base - 10, 38, 17, teddy); ellipse(cx + 46, base - 10, 38, 17, teddy);
  ellipse(cx - 46, base - 12, 20, 10, teddyLight); ellipse(cx + 46, base - 12, 20, 10, teddyLight);
})(828, 872);

// ---------- the accused: big golden retriever, center ----------
const dx = 512;
// raised denial arm (viewer left) — behind head/body junction
capsule(dx - 168, 640, dx - 268, 470, 46, gold);
capsule(dx - 168, 640, dx - 268, 470, 46, goldDark, 0.18);
// body (bottom tucked behind the evidence table)
ellipse(dx, 696, 226, 156, gold);
ellipse(dx, 730, 150, 112, goldLight);
// floppy ears (behind head)
ellipse(dx - 196, 402, 66, 138, goldDark, 1, 0.28);
ellipse(dx + 196, 402, 66, 138, goldDark, 1, -0.28);
ellipse(dx - 196, 420, 40, 104, C(0x9a611c), 1, 0.28);
ellipse(dx + 196, 420, 40, 104, C(0x9a611c), 1, -0.28);
// head
ellipse(dx, 384, 208, 188, gold);
ellipse(dx, 330, 168, 128, C(0xeab154)); // forehead light
// raised paw (drawn over ear edge) with toe beans
ellipse(dx - 282, 428, 58, 68, gold, 1, -0.25);
ellipse(dx - 282, 448, 30, 34, pink, 1, -0.25);
circle(dx - 322, 392, 15, pink); circle(dx - 288, 376, 16, pink);
circle(dx - 252, 380, 15, pink); circle(dx - 226, 404, 13, pink);
// muzzle
ellipse(dx, 478, 112, 82, cream);
ellipse(dx, 438, 46, 34, ink);                       // nose
ellipse(dx - 14, 428, 16, 10, C(0x5a5a66));          // nose shine
capsule(dx, 470, dx, 500, 7, ink);
// guilty wobbly mouth: flat line with a tremble kink
capsule(dx - 58, 522, dx - 18, 514, 8, ink);
capsule(dx - 18, 514, dx + 16, 526, 8, ink);
capsule(dx + 16, 526, dx + 58, 516, 8, ink);
// tongue tip poking out sideways — caught mid-lick
ellipse(dx + 66, 534, 26, 15, pink, 1, 0.5);
// eyes: big whites, pupils slammed down-right toward the cushion (side-eye)
ellipse(dx - 84, 356, 44, 50, C(0xffffff));
ellipse(dx + 84, 356, 44, 50, C(0xffffff));
circle(dx - 62, 380, 19, ink);
circle(dx + 106, 380, 19, ink);
circle(dx - 56, 373, 6, C(0xffffff));
circle(dx + 112, 373, 6, C(0xffffff));
// raised worried brows
arc(dx - 84, 316, 52, 1.15 * Math.PI, 1.8 * Math.PI, 13, goldDark);
arc(dx + 84, 316, 52, 1.2 * Math.PI, 1.85 * Math.PI, 13, goldDark);
// sweat drops flying off
for (const [sx, sy, s] of [[dx - 238, 268, 1], [dx + 244, 252, 1.15], [dx + 262, 330, 0.8]] as [number, number, number][]) {
  poly([[sx, sy - 30 * s], [sx - 17 * s, sy + 12 * s], [sx + 17 * s, sy + 12 * s]], sweat);
  circle(sx, sy + 12 * s, 17 * s, sweat);
  circle(sx - 6 * s, sy + 6 * s, 5 * s, C(0xd8f2fd));
}
// THE TELL: white cushion fluff stuck all over head and ears
fluff(dx - 96, 216, 34, 1);
fluff(dx + 30, 196, 40, 2);
fluff(dx + 138, 238, 30, 3);
fluff(dx - 208, 330, 26, 4);
fluff(dx + 214, 356, 24, 5);
fluff(dx - 150, 262, 22, 6);
circle(dx - 40, 486, 13, C(0xffffff)); // fluff on the muzzle too
circle(dx + 128, 452, 11, C(0xffffff));

// ---------- mugshot placard (bars + dots only, no words) ----------
rrect(dx - 148, 588, 296, 152, 16, ink);
rrect(dx - 136, 600, 272, 128, 10, placard);
rect(dx - 104, 622, 150, 20, barGrey);          // "name" bar
circle(dx + 84, 632, 13, redLight);             // stamp dot
rect(dx - 104, 660, 208, 14, barGrey);
rect(dx - 104, 688, 128, 14, barGrey);
for (let i = 0; i < 5; i++) circle(dx + 34 + i * 20, 695, 6, barGrey); // dot row
// paws gripping the placard edges
ellipse(dx - 152, 674, 40, 52, gold);
ellipse(dx + 152, 674, 40, 52, gold);
capsule(dx - 168, 650, dx - 140, 650, 6, goldDark);
capsule(dx - 170, 674, dx - 140, 674, 6, goldDark);
capsule(dx + 140, 650, dx + 168, 650, 6, goldDark);
capsule(dx + 140, 674, dx + 170, 674, 6, goldDark);

// ---------- evidence table + Exhibit A: the shredded cushion ----------
rect(292, 884, 34, 96, woodDark); rect(698, 884, 34, 96, woodDark); // legs
rrect(258, 848, 508, 44, 10, wood);
rect(258, 848, 508, 12, C(0x77593a));
// cushion body, slumped and torn
rrect(336, 742, 352, 118, 42, cushionRed);
ellipse(512, 770, 176, 34, C(0xbc4a5c));        // top light
// button tufts + stitched seam
circle(408, 812, 10, cushionDark); circle(616, 812, 10, cushionDark);
capsule(372, 832, 652, 832, 5, cushionDark, 0.7);
// the tear: jagged white gash with stuffing erupting
poly([[446, 758], [486, 792], [462, 806], [512, 830], [548, 796], [584, 824],
      [578, 766], [540, 788], [516, 754], [486, 782]], C(0xf3e9d8));
fluff(512, 762, 38, 7);
fluff(438, 788, 26, 8);
fluff(592, 784, 28, 9);
fluff(512, 726, 24, 10);                        // stuffing fountain top
// fluff spilling off the table and across the floor
fluff(352, 856, 26, 11); fluff(676, 858, 24, 12);
fluff(300, 946, 30, 13); fluff(724, 952, 34, 14); fluff(512, 968, 26, 15);
fluff(150, 962, 22, 16); fluff(884, 958, 24, 17);
circle(420, 916, 12, C(0xffffff)); circle(618, 922, 10, C(0xffffff));

// ---------- frame ----------
rect(0, 0, W, 14, ink); rect(0, H - 14, W, 14, ink);
rect(0, 0, 14, H, ink); rect(W - 14, 0, 14, H, ink);

// ---------- downsample + PNG encode ----------
const raw = Buffer.alloc(H * (1 + W * 3));
for (let y = 0; y < H; y++) {
  const row = y * (1 + W * 3);
  raw[row] = 0; // filter: none
  for (let x = 0; x < W; x++) {
    for (let ch = 0; ch < 3; ch++) {
      let sum = 0;
      for (let dy = 0; dy < SS; dy++)
        for (let dxs = 0; dxs < SS; dxs++)
          sum += buf[((y * SS + dy) * RW + x * SS + dxs) * 3 + ch];
      raw[row + 1 + x * 3 + ch] = Math.round(sum / (SS * SS));
    }
  }
}
const crcTable = new Int32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  crcTable[n] = c;
}
function crc32(b: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < b.length; i++) c = crcTable[(c ^ b[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}
const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(W, 0); ihdr.writeUInt32BE(H, 4);
ihdr[8] = 8; ihdr[9] = 2; // 8-bit RGB
const png = Buffer.concat([
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
  chunk("IHDR", ihdr),
  chunk("IDAT", deflateSync(raw, { level: 9 })),
  chunk("IEND", Buffer.alloc(0)),
]);
const outDir = process.env.MAKEFUN_OUTPUT_DIR || "/output";
mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, "entry.png"), png);
console.log(`wrote ${join(outDir, "entry.png")} (${png.length} bytes)`);
