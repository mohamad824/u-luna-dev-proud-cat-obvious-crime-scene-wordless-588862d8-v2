import * as fs from 'node:fs';
import * as zlib from 'node:zlib';

const W = 1024;
const H = 1024;
const buf = new Uint8ClampedArray(W * H * 4);

interface C { r: number; g: number; b: number; a: number }
function c(r: number, g: number, b: number, a = 255): C { return { r, g, b, a }; }

function blend(x: number, y: number, col: C, cover = 1): void {
  if (x < 0 || x >= W || y < 0 || y >= H) return;
  const i = (y * W + x) * 4;
  const sa = (col.a / 255) * cover;
  if (sa <= 0) return;
  const da = buf[i + 3] / 255;
  const oa = sa + da * (1 - sa);
  if (oa <= 1e-6) return;
  const inv = 1 - sa;
  buf[i + 3] = Math.round(oa * 255);
  buf[i] = Math.round((col.r * sa + buf[i] * da * inv) / oa);
  buf[i + 1] = Math.round((col.g * sa + buf[i + 1] * da * inv) / oa);
  buf[i + 2] = Math.round((col.b * sa + buf[i + 2] * da * inv) / oa);
}

function lerpC(a: C, b: C, t: number): C {
  return c(a.r + (b.r - a.r) * t, a.g + (b.g - a.g) * t, a.b + (b.b - a.b) * t, a.a + (b.a - a.a) * t);
}

function clamp01(v: number): number { return v < 0 ? 0 : v > 1 ? 1 : v; }

function softCover(d: number, r: number, soft: number): number {
  if (d <= r) return 1;
  if (soft <= 0) return 0;
  return clamp01((r + soft - d) / soft);
}

function rect(x: number, y: number, w: number, h: number, col: C): void {
  const x0 = Math.max(0, Math.floor(x));
  const y0 = Math.max(0, Math.floor(y));
  const x1 = Math.min(W - 1, Math.ceil(x + w) - 1);
  const y1 = Math.min(H - 1, Math.ceil(y + h) - 1);
  for (let yy = y0; yy <= y1; yy++) for (let xx = x0; xx <= x1; xx++) blend(xx, yy, col);
}

function circle(cx: number, cy: number, r: number, col: C, soft = 0): void {
  if (r <= 0) return;
  const rs = r + soft;
  const x0 = Math.max(0, Math.floor(cx - rs));
  const x1 = Math.min(W - 1, Math.ceil(cx + rs));
  const y0 = Math.max(0, Math.floor(cy - rs));
  const y1 = Math.min(H - 1, Math.ceil(cy + rs));
  for (let yy = y0; yy <= y1; yy++) {
    const dy = yy - cy;
    for (let xx = x0; xx <= x1; xx++) {
      const d = Math.hypot(xx - cx, dy);
      if (d < rs) blend(xx, yy, col, softCover(d, r, soft));
    }
  }
}

function ellipse(cx: number, cy: number, rx: number, ry: number, col: C, soft = 0, rot = 0): void {
  if (rx <= 0 || ry <= 0) return;
  const cs = Math.cos(rot);
  const sn = Math.sin(rot);
  const ex = Math.sqrt(rx * rx * cs * cs + ry * ry * sn * sn) + soft;
  const ey = Math.sqrt(rx * rx * sn * sn + ry * ry * cs * cs) + soft;
  const x0 = Math.max(0, Math.floor(cx - ex));
  const x1 = Math.min(W - 1, Math.ceil(cx + ex));
  const y0 = Math.max(0, Math.floor(cy - ey));
  const y1 = Math.min(H - 1, Math.ceil(cy + ey));
  const m = Math.min(rx, ry);
  const sft = soft > 0 ? soft / m : 0;
  for (let yy = y0; yy <= y1; yy++) {
    const dy = yy - cy;
    for (let xx = x0; xx <= x1; xx++) {
      const dx = xx - cx;
      const ux = dx * cs + dy * sn;
      const uy = -dx * sn + dy * cs;
      const d = Math.sqrt((ux / rx) * (ux / rx) + (uy / ry) * (uy / ry));
      if (d < 1 + sft) blend(xx, yy, col, softCover(d, 1, sft));
    }
  }
}

function radialCircle(cx: number, cy: number, r: number, inner: C, outer: C, soft = 0): void {
  if (r <= 0) return;
  const rs = r + soft;
  const x0 = Math.max(0, Math.floor(cx - rs));
  const x1 = Math.min(W - 1, Math.ceil(cx + rs));
  const y0 = Math.max(0, Math.floor(cy - rs));
  const y1 = Math.min(H - 1, Math.ceil(cy + rs));
  for (let yy = y0; yy <= y1; yy++) {
    const dy = yy - cy;
    for (let xx = x0; xx <= x1; xx++) {
      const d = Math.hypot(xx - cx, dy);
      if (d < rs) blend(xx, yy, lerpC(inner, outer, clamp01(d / r)), softCover(d, r, soft));
    }
  }
}

function line(x1: number, y1: number, x2: number, y2: number, col: C, width = 1, soft = 0): void {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  if (len === 0) { circle(x1, y1, width / 2, col, soft); return; }
  const ux = dx / len;
  const uy = dy / len;
  const nx = -uy;
  const ny = ux;
  const hw = width / 2;
  const hs = hw + soft;
  const x0 = Math.max(0, Math.floor(Math.min(x1, x2) - hs));
  const x1e = Math.min(W - 1, Math.ceil(Math.max(x1, x2) + hs));
  const y0 = Math.max(0, Math.floor(Math.min(y1, y2) - hs));
  const y1e = Math.min(H - 1, Math.ceil(Math.max(y1, y2) + hs));
  for (let yy = y0; yy <= y1e; yy++) {
    for (let xx = x0; xx <= x1e; xx++) {
      const px = xx - x1;
      const py = yy - y1;
      const proj = px * ux + py * uy;
      let cover = 0;
      if (proj < 0) {
        const d = Math.hypot(px, py);
        if (d >= hs) continue;
        cover = softCover(d, hw, soft);
      } else if (proj > len) {
        const d = Math.hypot(xx - x2, yy - y2);
        if (d >= hs) continue;
        cover = softCover(d, hw, soft);
      } else {
        const perp = Math.abs(px * nx + py * ny);
        if (perp >= hs) continue;
        cover = softCover(perp, hw, soft);
      }
      blend(xx, yy, col, cover);
    }
  }
}

function quad(x1: number, y1: number, cx: number, cy: number, x2: number, y2: number, col: C, width: number, soft: number): void {
  let px = x1;
  let py = y1;
  for (let s = 1; s <= 10; s++) {
    const t = s / 10;
    const ox = (1 - t) * (1 - t) * x1 + 2 * (1 - t) * t * cx + t * t * x2;
    const oy = (1 - t) * (1 - t) * y1 + 2 * (1 - t) * t * cy + t * t * y2;
    line(px, py, ox, oy, col, width, soft);
    px = ox;
    py = oy;
  }
}

function draw(): void {
  const BG = c(251, 245, 234);
  const VIG = c(214, 196, 166, 64);
  const FLOOR = c(196, 176, 146, 30);
  const SHADOW = c(0, 0, 0, 20);
  const CATSH = c(0, 0, 0, 16);
  const POT = c(198, 110, 80);
  const POTD = c(168, 88, 64);
  const POTIN = c(122, 68, 48);
  const POTH = c(228, 154, 118, 95);
  const POTF = c(152, 82, 58);
  const SOIL = c(142, 110, 78);
  const SOILD = c(104, 80, 52);
  const SOILL = c(174, 142, 106, 70);
  const FUR = c(238, 158, 100);
  const FURD = c(196, 118, 72);
  const FURL = c(252, 214, 170);
  const FURL2 = c(255, 226, 188, 70);
  const FURS = c(174, 102, 60, 44);
  const MUZ = c(253, 226, 184);
  const NOSE = c(200, 116, 88);
  const EYE = c(108, 174, 102);
  const PUPIL = c(30, 30, 30);
  const EARI = c(234, 138, 118);
  const WHIS = c(0, 0, 0, 58);
  const LEAF = c(112, 174, 70);
  const LEAFS = c(104, 152, 68);
  const LEAFH = c(255, 255, 255, 46);
  const WHT = c(255, 255, 255);

  rect(0, 0, W, H, BG);
  radialCircle(512, 512, 1000, c(251, 245, 234, 0), VIG);
  radialCircle(512, 980, 900, c(251, 245, 234, 0), FLOOR);

  ellipse(272, 812, 104, 26, SHADOW);
  ellipse(512, 810, 172, 30, CATSH);

  // overturned flowerpot lying on its side, opening toward the cat
  ellipse(272, 760, 96, 52, POT);
  ellipse(272, 734, 96, 13, POTD);
  ellipse(272, 784, 68, 11, POTF);
  ellipse(272, 746, 78, 10, POTH);
  ellipse(242, 748, 18, 26, c(242, 176, 136, 70));
  ellipse(368, 760, 22, 50, POTIN);

  // soil spill from the pot opening across the foreground toward the cat
  ellipse(392, 800, 48, 30, SOIL);
  ellipse(438, 836, 58, 34, SOIL);
  ellipse(486, 876, 44, 26, SOIL);
  ellipse(414, 814, 30, 22, SOILL);
  ellipse(398, 806, 10, 7, SOILD);
  ellipse(452, 840, 12, 8, SOILD);
  ellipse(502, 878, 9, 6, SOILD);
  ellipse(428, 820, 8, 6, SOILD);
  ellipse(450, 840, 32, 16, c(255, 255, 255, 24));

  // paw prints leading from the soil to the cat's paws
  function print(px: number, py: number): void {
    ellipse(px + 1, py + 1, 14, 8, c(0, 0, 0, 30));
    ellipse(px + 1, py + 1, 13, 7, SOILD);
    ellipse(px - 10, py - 9, 6, 7, SOILD);
    ellipse(px - 3, py - 11, 6, 7, SOILD);
    ellipse(px + 4, py - 11, 6, 7, SOILD);
    ellipse(px + 11, py - 9, 6, 7, SOILD);
  }
  print(398, 938);
  print(452, 902);
  print(506, 868);

  // cat tail (drawn first so the body overlaps its base)
  ellipse(672, 696, 20, 52, FUR, 0, 1.0);
  ellipse(676, 656, 16, 18, FURD);

  // cat body
  ellipse(512, 700, 152, 122, FUR);
  ellipse(512, 756, 112, 66, FURD);
  ellipse(512, 676, 80, 76, MUZ);
  ellipse(512, 634, 110, 32, FURL2);
  ellipse(444, 686, 24, 44, FURS, 0, 0.35);
  ellipse(580, 696, 24, 44, FURS, 0, -0.35);
  ellipse(512, 644, 58, 20, FURS);

  // front legs and paws
  ellipse(450, 788, 32, 46, FUR);
  ellipse(574, 788, 32, 46, FUR);
  ellipse(450, 816, 28, 22, FURD);
  ellipse(574, 816, 28, 22, FURD);
  // paw toe divisions
  line(444, 806, 444, 830, FURD, 1.1, 1);
  line(456, 806, 456, 830, FURD, 1.1, 1);
  line(568, 806, 568, 830, FURD, 1.1, 1);
  line(580, 806, 580, 830, FURD, 1.1, 1);

  // head
  circle(512, 462, 112, FUR);
  ellipse(512, 496, 84, 56, FURD);
  ellipse(512, 420, 76, 30, FURL2);
  ellipse(450, 434, 44, 16, FURS);
  ellipse(574, 434, 44, 16, FURS);

  // ears
  ellipse(449, 384, 21, 44, FUR, 0, -0.55);
  ellipse(449, 388, 11, 28, EARI, 0, -0.55);
  ellipse(575, 384, 21, 44, FUR, 0, 0.55);
  ellipse(575, 388, 11, 28, EARI, 0, 0.55);

  // cheek fur tufts
  line(448, 464, 406, 480, FURS, 3);
  line(576, 464, 618, 480, FURS, 3);

  // face
  ellipse(512, 504, 66, 52, MUZ);
  ellipse(512, 532, 13, 9, NOSE);
  circle(512, 530, 2, c(255, 255, 255, 70));
  line(508, 534, 516, 534, c(148, 80, 60), 1);
  line(508, 540, 516, 540, c(130, 75, 60), 1);

  // smug half-lidded eyes
  for (const ex of [480, 544]) {
    ellipse(ex, 490, 32, 11, EYE);
    ellipse(ex, 484, 32, 9, FUR, 1);
    circle(ex, 495, 4.5, PUPIL, 1);
    circle(ex - 2, 493, 2, WHT);
  }

  // fine fur texture strokes on head and back
for (const s of [
  [512, 620, -12, -8], [500, 628, -14, -6], [524, 626, 12, -8], [536, 636, 14, -4],
  [470, 670, -10, 4], [554, 678, 10, 4], [512, 428, -10, -4], [512, 428, 10, -4]
]) line(s[0], s[1], s[0] + s[2], s[1] + s[3], FURS, 1.4, 1);

// chin fur tuft
ellipse(512, 562, 22, 10, FURL);

// subtle smug smirk
  line(506, 550, 512, 544, c(100, 60, 48), 1.6);
  line(512, 544, 518, 550, c(100, 60, 48), 1.6);

  // whiskers
  for (const bx of [466, 558]) {
    const dir = bx < 512 ? -1 : 1;
    line(bx, 494, bx + dir * 62, 480, WHIS, 1.1, 1);
    line(bx, 506, bx + dir * 64, 506, WHIS, 1.1, 1);
    line(bx, 518, bx + dir * 60, 532, WHIS, 1.1, 1);
    circle(bx, 494, 1.5, c(0, 0, 0, 90));
    circle(bx, 506, 1.5, c(0, 0, 0, 90));
    circle(bx, 518, 1.5, c(0, 0, 0, 90));
  }

  // one leaf balanced on the head
  line(512, 358, 512, 334, LEAFS, 2.6);
  ellipse(500, 350, 17, 30, LEAF, 0, -0.72);
  ellipse(524, 350, 17, 30, LEAF, 0, 0.72);
  ellipse(512, 370, 24, 8, c(0, 0, 0, 26));
  line(512, 358, 512, 340, LEAFH, 1);
  circle(508, 344, 2.5, c(255, 255, 255, 52));
}

function crc32(data: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < data.length; i++) {
    crc ^= data[i];
    for (let k = 0; k < 8; k++) {
      crc = (crc >>> 1) ^ (0xedb88320 & (-(crc & 1) | 0));
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Uint8Array): Buffer {
  const tb = Buffer.from(type, 'ascii');
  const lb = Buffer.alloc(4);
  lb.writeUInt32BE(data.length, 0);
  const cb = Buffer.alloc(4);
  const crcInput = Buffer.concat([tb, data]);
  cb.writeUInt32BE(crc32(new Uint8Array(crcInput)), 0);
  return Buffer.concat([lb, tb, data, cb]);
}

function u32be(v: number): Uint8Array {
  const b = new Uint8Array(4);
  b[0] = (v >>> 24) & 0xff;
  b[1] = (v >>> 16) & 0xff;
  b[2] = (v >>> 8) & 0xff;
  b[3] = v & 0xff;
  return b;
}

function encodePNG(): Buffer {
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdr = Buffer.concat([u32be(W), u32be(H), new Uint8Array([8, 6, 0, 0, 0])]);
  const rows: Buffer[] = [];
  for (let y = 0; y < H; y++) {
    const row = Buffer.alloc(W * 4 + 1);
    row[0] = 0;
    row.set(buf.subarray(y * W * 4, (y + 1) * W * 4), 1);
    rows.push(row);
  }
  const idat = zlib.deflateSync(Buffer.concat(rows), { level: 9 });
  return Buffer.concat([sig, chunk('IHDR', ihdr), chunk('IDAT', idat), chunk('IEND', new Uint8Array(0))]);
}

function main(): void {
  draw();
  fs.mkdirSync('/output', { recursive: true });
  const png = encodePNG();
  fs.writeFileSync('/output/entry.png', png);
  console.log(`Wrote /output/entry.png (${png.length} bytes)`);
}

main();
