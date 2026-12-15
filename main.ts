/* The joke must read alone: exploded cushion + fluff everywhere + raised
   paw, side-glance and head-shake arcs = a dog denying everything. */
// Deny Everything: The Golden Retriever Sofa Cushion Contest
// One editorial cartoon, drawn from scratch with a tiny software rasterizer.
// No dependencies, no fonts, no external assets: shapes in, PNG out.
import { deflateSync } from "node:zlib";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const W = 1024, H = 1024, SS = 2; // supersample x2, downsample for anti-aliasing
const SW = W * SS, SH = H * SS;
const buf = new Uint8Array(SW * SH * 3);

type RGB = [number, number, number];
const C = {
  ink: [58, 38, 28] as RGB,        // warm cartoon outline
  wall: [246, 231, 205] as RGB,
  wallStripe: [240, 219, 185] as RGB,
  floor: [176, 118, 72] as RGB,
  floorDark: [150, 96, 56] as RGB,
  rug: [178, 74, 62] as RGB,
  rugRing: [222, 164, 96] as RGB,
  sofa: [38, 116, 124] as RGB,
  sofaLight: [58, 142, 150] as RGB,
  sofaDark: [26, 88, 96] as RGB,
  sofaHole: [18, 52, 58] as RGB,
  wood: [110, 70, 40] as RGB,
  gold: [226, 158, 58] as RGB,
  goldLight: [240, 184, 92] as RGB,
  goldDark: [188, 118, 34] as RGB,
  cream: [252, 236, 198] as RGB,
  nose: [52, 36, 34] as RGB,
  tongue: [232, 122, 134] as RGB,
  collar: [198, 52, 52] as RGB,
  tag: [246, 196, 72] as RGB,
  fluff: [255, 253, 248] as RGB,
  fluffShade: [216, 222, 230] as RGB,
  white: [255, 255, 255] as RGB,
  shadow: [214, 192, 158] as RGB,
};

function setPx(x: number, y: number, c: RGB) {
  if (x < 0 || y < 0 || x >= SW || y >= SH) return;
  const i = (y * SW + x) * 3;
  buf[i] = c[0]; buf[i + 1] = c[1]; buf[i + 2] = c[2];
}

// Paint every supersampled pixel whose centre (in 1024-space) passes `inside`,
// scanning only the given bounding box.
function paint(x0: number, y0: number, x1: number, y1: number,
               inside: (x: number, y: number) => boolean, c: RGB) {
  const ax = Math.max(0, Math.floor(x0 * SS)), bx = Math.min(SW - 1, Math.ceil(x1 * SS));
  const ay = Math.max(0, Math.floor(y0 * SS)), by = Math.min(SH - 1, Math.ceil(y1 * SS));
  for (let y = ay; y <= by; y++)
    for (let x = ax; x <= bx; x++)
      if (inside((x + 0.5) / SS, (y + 0.5) / SS)) setPx(x, y, c);
}

function ellipse(cx: number, cy: number, rx: number, ry: number, c: RGB, rot = 0) {
  const r = Math.max(rx, ry) + 2, cs = Math.cos(rot), sn = Math.sin(rot);
  paint(cx - r, cy - r, cx + r, cy + r, (x, y) => {
    const dx = x - cx, dy = y - cy;
    const u = (dx * cs + dy * sn) / rx, v = (-dx * sn + dy * cs) / ry;
    return u * u + v * v <= 1;
  }, c);
}
// Ellipse with a cartoon ink outline (drawn first, slightly larger).
function oEllipse(cx: number, cy: number, rx: number, ry: number, c: RGB, rot = 0, ow = 5) {
  ellipse(cx, cy, rx + ow, ry + ow, C.ink, rot);
  ellipse(cx, cy, rx, ry, c, rot);
}

function rrect(x: number, y: number, w: number, h: number, r: number, c: RGB) {
  paint(x, y, x + w, y + h, (px, py) => {
    const qx = Math.max(x + r - px, px - (x + w - r), 0);
    const qy = Math.max(y + r - py, py - (y + h - r), 0);
    return qx * qx + qy * qy <= r * r;
  }, c);
}
function oRrect(x: number, y: number, w: number, h: number, r: number, c: RGB, ow = 5) {
  rrect(x - ow, y - ow, w + 2 * ow, h + 2 * ow, r + ow, C.ink);
  rrect(x, y, w, h, r, c);
}

function poly(pts: [number, number][], c: RGB) {
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
  paint(Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys), (x, y) => {
    let inside = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const [xi, yi] = pts[i], [xj, yj] = pts[j];
      if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
  }, c);
}
// Polygon with ink outline: stroke each edge as a capsule under the fill.
function oPoly(pts: [number, number][], c: RGB, ow = 5) {
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    line(a[0], a[1], b[0], b[1], ow * 2, C.ink);
  }
  poly(pts, c);
}

// Thick round-capped line (capsule).
function line(x1: number, y1: number, x2: number, y2: number, w: number, c: RGB) {
  const dx = x2 - x1, dy = y2 - y1, len2 = dx * dx + dy * dy || 1, r = w / 2;
  paint(Math.min(x1, x2) - r - 1, Math.min(y1, y2) - r - 1,
        Math.max(x1, x2) + r + 1, Math.max(y1, y2) + r + 1, (x, y) => {
    let t = ((x - x1) * dx + (y - y1) * dy) / len2;
    t = Math.max(0, Math.min(1, t));
    const px = x1 + t * dx - x, py = y1 + t * dy - y;
    return px * px + py * py <= r * r;
  }, c);
}

// Elliptical arc stroke between angles a0..a1 (radians, 0 = +x, clockwise).
function arc(cx: number, cy: number, rx: number, ry: number,
             a0: number, a1: number, w: number, c: RGB) {
  const r = Math.max(rx, ry) + w;
  paint(cx - r, cy - r, cx + r, cy + r, (x, y) => {
    const u = (x - cx) / rx, v = (y - cy) / ry;
    const d = Math.sqrt(u * u + v * v);
    if (Math.abs(d - 1) * Math.min(rx, ry) > w / 2) return false;
    let a = Math.atan2(v, u);
    while (a < a0) a += Math.PI * 2;
    return a <= a1;
  }, c);
}

// A puff of cushion stuffing: scalloped cluster of white lobes, ink outline,
// one soft shade lobe. Deterministic pseudo-random lobes from a seed.
function fluff(cx: number, cy: number, s: number, seed: number) {
  let n = seed * 2654435761 % 4294967296;
  const rnd = () => (n = (n * 1664525 + 1013904223) % 4294967296) / 4294967296;
  const lobes: [number, number, number][] = [[0, 0, 0.52]];
  const k = 5 + Math.floor(rnd() * 3);
  for (let i = 0; i < k; i++) {
    const a = (i / k) * Math.PI * 2 + rnd() * 0.7;
    lobes.push([Math.cos(a) * 0.45, Math.sin(a) * 0.34, 0.34 + rnd() * 0.16]);
  }
  for (const [lx, ly, lr] of lobes) ellipse(cx + lx * s, cy + ly * s, lr * s + 4, lr * s * 0.86 + 4, C.ink);
  for (const [lx, ly, lr] of lobes) ellipse(cx + lx * s, cy + ly * s, lr * s, lr * s * 0.86, C.fluff);
  ellipse(cx - s * 0.12, cy + s * 0.2, s * 0.34, s * 0.16, C.fluffShade);
  ellipse(cx - s * 0.16, cy - s * 0.18, s * 0.3, s * 0.18, C.white);
}

// ---------- room ----------
paint(0, 0, W, H, () => true, C.wall);
for (let x = 0; x < W; x += 128) rrect(x, 0, 56, 800, 0, C.wallStripe);
rrect(0, 796, W, 10, 0, C.ink);                       // skirting line
paint(0, 806, W, H, () => true, C.floor);
for (let i = 0; i < 5; i++) line(0, 848 + i * 42, W, 848 + i * 42, 4, C.floorDark);
for (let i = 0; i < 7; i++) line(90 + i * 150, 806, 40 + i * 170, H, 4, C.floorDark);

// Crooked picture frame on the wall: something in this room has been disturbed.
{
  const cx = 836, cy = 168, rot = 0.16, cs = Math.cos(rot), sn = Math.sin(rot);
  const corner = (dx: number, dy: number): [number, number] =>
    [cx + dx * cs - dy * sn, cy + dx * sn + dy * cs];
  oPoly([corner(-86, -66), corner(86, -66), corner(86, 66), corner(-86, 66)], C.wood, 5);
  poly([corner(-68, -48), corner(68, -48), corner(68, 48), corner(-68, 48)], [186, 220, 226]);
  // tiny painted hill + sun inside the frame
  const sun = corner(34, -22); ellipse(sun[0], sun[1], 15, 15, C.tag);
  poly([corner(-68, 48), corner(-16, -6), corner(26, 48)], [110, 168, 110]);
  poly([corner(2, 48), corner(44, 4), corner(68, 48)], [88, 146, 92]);
}
// Round clock, hands at five past innocence.
oEllipse(168, 158, 62, 62, C.white, 0, 6);
line(168, 158, 168, 116, 7, C.ink);
line(168, 158, 198, 172, 7, C.ink);
ellipse(168, 158, 7, 7, C.collar);

// Rug
ellipse(512, 918, 430, 86, C.ink);
ellipse(512, 918, 422, 79, C.rug);
ellipse(512, 918, 356, 60, C.rugRing);
ellipse(512, 918, 330, 52, C.rug);

// ---------- sofa ----------
/* (sofa shadow omitted: it muddied the rug) */
// backrest
oRrect(168, 330, 688, 330, 64, C.sofa, 6);
oRrect(196, 356, 300, 250, 48, C.sofaLight, 4);       // back cushions
oRrect(528, 356, 300, 250, 48, C.sofaLight, 4);
for (const bx of [272, 420, 604, 752])                // cushion buttons
  for (const by of [430, 530]) ellipse(bx, by, 9, 9, C.sofaDark);
// seat base
oRrect(168, 612, 688, 196, 40, C.sofaDark, 6);
oRrect(206, 626, 282, 92, 30, C.sofaLight, 4);       // intact left seat cushion
// armrests
oRrect(112, 500, 128, 300, 52, C.sofa, 6);
oRrect(784, 500, 128, 300, 52, C.sofa, 6);
ellipse(176, 528, 52, 30, C.sofaLight);
ellipse(848, 528, 52, 30, C.sofaLight);
// legs
for (const lx of [196, 796]) oPoly([[lx, 800], [lx + 34, 800], [lx + 28, 862], [lx + 6, 862]], C.wood, 4);

// The crime scene: right seat cushion burst open, dark hole, torn flaps.
ellipse(648, 676, 196, 62, C.ink);
ellipse(648, 676, 186, 54, C.sofaHole);
oPoly([[486, 640], [560, 596], [578, 668], [516, 700]], C.sofa, 4);   // torn flaps
oPoly([[742, 606], [826, 652], [772, 712], [706, 668]], C.sofa, 4);
oPoly([[596, 724], [664, 756], [716, 716], [650, 694]], C.sofaLight, 4);
// stitching dashes along the burst seam
for (let i = 0; i < 9; i++) {
  const a = Math.PI * (0.08 + i * 0.105);
  const x = 648 + Math.cos(a) * 186, y = 676 - Math.sin(a) * 54;
  line(x - 9, y, x + 9, y - 3, 5, C.cream);
}

// Stuffing erupting from the hole, behind and around where the dog sits.
fluff(560, 640, 92, 11); fluff(716, 632, 100, 23); fluff(640, 606, 84, 37);
fluff(472, 676, 66, 41); fluff(806, 684, 70, 53);

// ---------- the defendant ----------
// Tail wagging innocently up over the right armrest.
for (const [w, c] of [[46, C.ink], [34, C.gold]] as [number, RGB][]) {
  line(626, 752, 736, 732, w, c);
  line(736, 732, 818, 668, w, c);
  line(818, 668, 848, 592, w, c);
}
line(830, 636, 848, 592, 34, C.cream);                // pale feathered tip
arc(884, 600, 36, 36, -1.3, 0.4, 6, C.ink);           // wag motion marks
arc(900, 636, 48, 48, -1.2, 0.4, 6, C.ink);

// Haunches + body, sitting squarely in the wreckage.
oEllipse(392, 712, 86, 74, C.gold, -0.35, 6);
oEllipse(632, 712, 86, 74, C.gold, 0.35, 6);
oEllipse(512, 646, 148, 158, C.gold, 0, 6);
ellipse(512, 668, 96, 122, C.cream);                  // chest bib
arc(512, 668, 96, 122, 0.25, Math.PI - 0.25, 5, C.goldDark);

// Left front leg planted down in the fluff; paw with toe lines.
line(446, 640, 438, 762, 62, C.ink);
line(446, 640, 438, 762, 50, C.gold);
oEllipse(436, 776, 46, 30, C.cream, 0, 5);
line(420, 758, 420, 786, 5, C.ink); line(448, 758, 448, 786, 5, C.ink);

// (right paw is drawn after the head so it stays in front of the ear)

// Head-shake motion arcs beside the cheeks: the universal "nope, not me".
arc(512, 412, 218, 152, Math.PI * 0.84, Math.PI * 1.16, 7, C.cream);
arc(512, 412, 246, 178, Math.PI * 0.88, Math.PI * 1.12, 7, C.cream);
arc(512, 412, 218, 152, -Math.PI * 0.16, Math.PI * 0.16, 7, C.cream);
arc(512, 412, 246, 178, -Math.PI * 0.12, Math.PI * 0.12, 7, C.cream);

// Ears first (behind head), long and darker, feathered tips.
oEllipse(376, 452, 58, 128, C.goldDark, 0.32, 6);
oEllipse(648, 452, 58, 128, C.goldDark, -0.32, 6);
arc(368, 520, 34, 62, 0.5, 2.4, 5, C.ink);
arc(656, 520, 34, 62, 0.75, 2.65, 5, C.ink);

// Head: broad, calm, unshakeably innocent.
oEllipse(512, 412, 158, 140, C.gold, 0, 6);
ellipse(512, 330, 104, 52, C.goldLight);              // forehead light
// cheek feathering
arc(392, 486, 44, 58, 0.4, 2.2, 5, C.goldDark);
arc(632, 486, 44, 58, 0.95, 2.75, 5, C.goldDark);

// Muzzle
oEllipse(512, 492, 92, 64, C.cream, 0, 5);
oRrect(472, 446, 80, 46, 22, C.nose, 4);              // nose
ellipse(494, 460, 16, 8, [120, 100, 96]);             // nose shine
line(512, 492, 512, 514, 6, C.ink);                   // philtrum
arc(486, 506, 27, 20, 0.15, Math.PI * 0.62, 6, C.ink);   // smug closed smile
arc(538, 506, 27, 20, Math.PI * 0.38, Math.PI * 0.85, 6, C.ink);
// one tiny fang of plausible deniability
oPoly([[466, 522], [482, 524], [473, 544]], C.white, 3);

// Eyes: half-lidded, gazing off to the side, nowhere near the cushion.
for (const ex of [448, 576]) {
  oEllipse(ex, 404, 30, 32, C.white, 0, 5);
  ellipse(ex - 16, 402, 11, 13, C.nose);              // pupil glancing away (left)
  ellipse(ex - 20, 396, 4, 4.5, C.white);
  ellipse(ex, 378, 33, 23, C.gold);                   // heavy calm lid over the top
  arc(ex, 422, 31, 35, Math.PI * 1.16, Math.PI * 1.84, 6, C.ink);   // lid line
}
// Raised innocent brows
arc(448, 352, 36, 20, Math.PI * 1.15, Math.PI * 1.85, 8, C.goldDark);
arc(576, 352, 36, 20, Math.PI * 1.15, Math.PI * 1.85, 8, C.goldDark);

// Collar + tag
arc(512, 520, 108, 66, 0.35, Math.PI - 0.35, 26, C.ink);
arc(512, 520, 108, 66, 0.35, Math.PI - 0.35, 17, C.collar);
oEllipse(512, 592, 20, 20, C.tag, 0, 4);
ellipse(512, 592, 6, 6, C.goldDark);

// Right paw RAISED in front of the ear, pad out: "stop — wasn't me."
line(582, 652, 692, 578, 64, C.ink);
line(582, 652, 692, 578, 52, C.gold);
oEllipse(726, 546, 54, 60, C.cream, 0.25, 6);
ellipse(726, 564, 25, 20, C.tongue);                  // main pad
for (const [tx, ty] of [[690, 512], [718, 500], [748, 506], [766, 530]] as [number, number][])
  ellipse(tx, ty, 11, 14, C.tongue);                  // toe beans

// Evidence he has not noticed: fluff hat, fluff on nose, fluff in mouth corner.
fluff(566, 282, 58, 67);
fluff(468, 452, 30, 71);
fluff(596, 528, 34, 83);

// The burst cushion in front: torn hole edges, fabric flaps, stuffing
// spilling over the seat edge around his haunches.
ellipse(318, 752, 96, 36, C.ink); ellipse(318, 752, 88, 29, C.sofaHole);
ellipse(706, 752, 96, 36, C.ink); ellipse(706, 752, 88, 29, C.sofaHole);
oPoly([[238, 706], [330, 762], [232, 796]], C.sofa, 4);
oPoly([[786, 706], [694, 762], [792, 796]], C.sofa, 4);
oPoly([[452, 796], [512, 748], [572, 796], [512, 824]], C.sofaLight, 4);
for (let i = 0; i < 7; i++) line(258 + i * 18, 742 - (i % 2) * 6, 270 + i * 18, 738 - (i % 2) * 6, 5, C.cream);
for (let i = 0; i < 7; i++) line(646 + i * 18, 742 - (i % 2) * 6, 658 + i * 18, 738 - (i % 2) * 6, 5, C.cream);
fluff(302, 722, 72, 193); fluff(722, 728, 78, 197);
fluff(424, 798, 56, 199); fluff(606, 802, 60, 211); fluff(512, 822, 52, 223);

// ---------- fluff everywhere ----------
fluff(150, 300, 54, 97);  fluff(268, 176, 42, 103); fluff(700, 150, 48, 109);
fluff(892, 392, 58, 113); fluff(118, 560, 46, 127); fluff(330, 268, 34, 131);
fluff(760, 286, 36, 137); fluff(620, 210, 30, 139); fluff(420, 140, 28, 149);
fluff(210, 700, 40, 151); fluff(884, 640, 44, 157);
// floor piles
fluff(240, 900, 84, 163); fluff(392, 932, 62, 167); fluff(700, 926, 76, 173);
fluff(846, 896, 66, 179); fluff(540, 946, 54, 181); fluff(128, 852, 48, 191);
// stray wisps drifting down
for (const [wx, wy] of [[300, 380], [724, 420], [196, 452], [828, 520], [452, 216]] as [number, number][])
  arc(wx, wy, 22, 12, 0.2, Math.PI * 0.9, 5, C.fluffShade);

// ---------- downsample + PNG encode ----------
const raw = Buffer.alloc(H * (1 + W * 3));
for (let y = 0; y < H; y++) {
  raw[y * (1 + W * 3)] = 0; // filter: none
  for (let x = 0; x < W; x++) {
    const o = y * (1 + W * 3) + 1 + x * 3;
    for (let ch = 0; ch < 3; ch++) {
      let sum = 0;
      for (let dy = 0; dy < SS; dy++)
        for (let dx = 0; dx < SS; dx++)
          sum += buf[((y * SS + dy) * SW + x * SS + dx) * 3 + ch];
      raw[o + ch] = Math.round(sum / (SS * SS));
    }
  }
}

const crcTable = new Int32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  crcTable[n] = c;
}
function crc32(data: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < data.length; i++) c = crcTable[(c ^ data[i]) & 0xff] ^ (c >>> 8);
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
ihdr[8] = 8; ihdr[9] = 2; // 8-bit truecolour RGB
const png = Buffer.concat([
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
  chunk("IHDR", ihdr),
  chunk("IDAT", deflateSync(raw, { level: 9 })),
  chunk("IEND", Buffer.alloc(0)),
]);

const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";
mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, "entry.png"), png);
console.log(`entry.png ${W}x${H} ${png.length} bytes -> ${join(outDir, "entry.png")}`);
