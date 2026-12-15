// node scripts/fleet-panels.mjs
// The original 4K tile used on the galaxy's bare hulls. One field of
// overlapping alloy plates, removable inspection covers, cooling louvres
// and worn edges. All three maps follow the same relief. Bake the mip
// chain once per map, then keep just its tail for the lighter devices.
import { mkdir, writeFile } from 'node:fs/promises';
import sharp from 'sharp';
import { encodeImage } from './ktx2.mjs';
import { dropMips } from './lib/ktx2-mips.mjs';

const size = 4096;
const out = new URL('../public/models/galaxy/plates/', import.meta.url);
const count = size * size;
const height = new Float32Array(count);
const colour = new Uint8ClampedArray(count * 3);
const normal = new Uint8ClampedArray(count * 3);
const orm = new Uint8ClampedArray(count * 3);
let state = 0xc0a711;
const rand = () => (state = (Math.imul(1664525, state) + 1013904223) >>> 0) / 4294967296;
const pick = (n) => Math.floor(n * rand());
const index = (x, y) => (y & (size - 1)) * size + (x & (size - 1));

// Joints are slightly rounded on the paint side. A chip exposes metal
// and polishes the edge. Around it the paint is duller with collected dust.
function panel(x, y, w, h, level, paint, rough, bevel, cut) {
  const shift = rand() * 14 - 7;
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const u = Math.min(i, w - 1 - i);
      const v = Math.min(j, h - 1 - j);
      const d = Math.min(u, v, (u + v - cut) * 0.707);
      if (d < 0) continue;
      const p = index(x + i, y + j);
      const edge = Math.max(0, 1 - d / bevel);
      const dirt = Math.max(0, 1 - d / 13);
      const chip = d > 0 && d < 6 && rand() < 0.18 / d;
      const grain = rand() - 0.5;
      const value = paint + grain * 7 - 58 * edge - 19 * dirt * dirt + (chip ? 24 : 0);
      height[p] = level - edge * 1.4 - (chip ? 0.25 : 0);
      colour[3 * p] = value - shift;
      colour[3 * p + 1] = value;
      colour[3 * p + 2] = value + shift * 0.7;
      orm[3 * p] = 255 - 75 * edge - 18 * dirt;
      orm[3 * p + 1] = chip ? 83 : rough + 35 * dirt + 8 * grain;
      orm[3 * p + 2] = chip ? 225 : 57 + 55 * edge + 3 * grain;
    }
  }
}

function fastener(x, y, level) {
  // a brushed head, a gasket and the recess across its centre
  for (let j = -4; j <= 4; j++) {
    for (let i = -4; i <= 4; i++) {
      const r = Math.hypot(i, j);
      if (r > 4) continue;
      const p = index(x + i, y + j);
      const dark = r > 3.1 || j === i;
      height[p] = level + (dark ? -0.45 : 0.3);
      colour.fill(dark ? 76 : 180, 3 * p, 3 * p + 3);
      orm.set([dark ? 156 : 244, 99, 189], 3 * p);
    }
  }
}

function plate(x, y, w, h) {
  // A narrower, transverse joint or the end of a longer plate.
  if (w > 196 && (w > 428 || rand() < 0.35)) {
    const cut = 82 + pick(w - 164);
    plate(x, y, cut, h);
    plate(x + cut, y, w - cut, h);
    return;
  }
  if (h > 142 && (h > 262 || rand() < 0.42)) {
    const cut = 56 + pick(h - 112);
    plate(x, y, w, cut);
    plate(x, y + cut, w, h - cut);
    return;
  }
  const paint = 225 - pick(30) - (rand() < 0.08 ? 37 : 0);
  const level = rand() * 0.9 + 1.65;
  panel(x, y, w, h, level, paint, 131 + pick(42), 2 + rand() * 2, rand() < 0.22 ? pick(13) : 0);
  const part = rand();
  if (part < 0.08) {
    const l = Math.min(110, w - 32);
    const n = Math.min(10, Math.floor((h - 26) / 9));
    panel(x + 12, y + 9, l + 8, n * 9 + 9, level - 1, 95, 182, 2, 4);
    for (let i = 0; i < n; i++) panel(x + 16, y + 14 + i * 9, l, 6, level + 0.2, 172, 105, 2, 0);
  } else if (part < 0.28) {
    const l = Math.min(144, w - 26);
    const b = Math.min(102, h - 26);
    const a = x + w - l - 13, c = y + h - b - 13;
    panel(a - 2, c - 2, l + 4, b + 4, level - 0.8, 126, 165, 2, 8);
    panel(a, c, l, b, level + 0.3, paint - 9, 158, 3, 8);
    for (const dx of [9, l - 10]) for (const dy of [9, b - 10]) fastener(a + dx, c + dy, level);
    if (b > 62) panel(a + (l >> 1) - 10, c + 9, 20, 6, level - 0.6, 132, 91, 1, 1);
  } else if (part < 0.52) {
    for (let i = 19; i < w - 12; i += 42) fastener(x + i, y + 10, level);
  }
  // The small enamel bars used to find an inspection port.
  if (w > 170 && rand() < 0.26) {
    for (let i = 0; i < 21; i++) {
      for (let j = 0; j < 9; j++) {
        if (i === 14 || i === 15 || rand() < 0.11) continue;
        const p = index(x + 12 + i, y + h - 20 + j);
        colour.set([174, 93, 48], p * 3);
        orm[3 * p + 1] = 127;
      }
    }
  }
}

const band = (span, min, max) => {
  const widths = [];
  while (span > max) {
    const n = min + pick(Math.min(span - 2 * min, max - min));
    widths.push(n);
    span -= n;
  }
  return [...widths, span];
};
colour.fill(78);
for (let i = 0; i < count; i++) orm.set([110, 198, 150], 3 * i);
let y = 0;
for (const h of band(size, 196, 484)) {
  let x = pick(size);
  for (const w of band(size, 148, 560)) {
    plate(x, y, w, h);
    x += w;
  }
  y += h;
}
// Scuffs across the paint and the fine streaks trailing a joint.
for (let i = 0; i < 10000; i++) {
  const x = pick(size), y0 = pick(size);
  const length = 8 + pick(128);
  const slope = (rand() - 0.5) * 0.7;
  const fade = (rand() - 0.55) * 70;
  for (let t = 0; t < length; t++) {
    if (rand() < 0.27) continue;
    const p = index(x + t, y0 + Math.round(slope * t));
    const f = 1 - t / length;
    for (let c = 0; c < 3; c++) colour[3 * p + c] += fade * f;
    orm[3 * p + 1] -= 50 * f;
    orm[3 * p + 2] += 70 * f;
    height[p] -= 0.18 * f;
  }
}
// Centred differences across both wraps. Green points up the image.
for (let j = 0; j < size; j++) {
  for (let i = 0; i < size; i++) {
    const p = index(i, j);
    const dx = (height[index(i - 1, j)] - height[index(i + 1, j)]) * 0.5;
    const dy = (height[index(i, j + 1)] - height[index(i, j - 1)]) * 0.5;
    const gain = 127.5 / Math.sqrt(dx * dx + dy * dy + 1);
    normal[3 * p] = 127.5 + dx * gain;
    normal[3 * p + 1] = 127.5 + dy * gain;
    normal[3 * p + 2] = 127.5 + gain;
  }
}
await mkdir(out, { recursive: true });
for (const [name, pixels, role] of [['colour', colour, 'color'], ['normal', normal, 'normal'], ['orm', orm, 'arm']]) {
  const image = await sharp(Buffer.from(pixels.buffer), { raw: { width: size, height: size, channels: 3 } }).png().toBuffer();
  const { ktx2 } = await encodeImage(image, { role, flipY: true, level: 1, rdo: 1.5 });
  for (const drop of [0, 2, 3]) {
    const data = dropMips(ktx2, drop);
    const file = name + '-' + (size >> drop) + '.ktx2';
    await writeFile(new URL(file, out), data);
    console.log(file, data.length);
  }
}
