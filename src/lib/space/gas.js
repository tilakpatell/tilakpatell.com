// The gas of space: what lights the Expanse's regions (./regions.js), as
// plain numbers the sky, the nav map and the light all read. A region's kind
// has a colour (the chart's, moved here) and a glow; a region has a shade of
// its own and gas of its own, one to three great bodies of it whose number,
// places, sizes, forms, fineness and colours come from the region's numbers
// and nothing else. So no two reefs are alike, and every pilot's machine
// makes the same gas: nothing here reads a clock or throws a die.
//
// The idea is space-3d's (wwwtyro, Unlicense): a seed makes a sky, each
// nebula its own scale, colour and falloff from the seed's stream. Here the
// seed is where the region is, and the gas is a place (docs/research/
// 2026-12-03-generated-skies.md).
//
// KIND_COLOURS → { [kind]: '#rrggbb' }; KIND_GLOW → { [kind]: 0 … 1 }
// REGION_SPAN → a region's side, in the map's units
// regionLook(rx, rz) → { kind, colour: linear [r, g, b], hex, glow }
// regionGas(rx, rz) → [{ id, at: [x, y, z], r, colours: [hex, hex, hex], seed, form, fine, dust, glow }]
//   form: the nebula renderer's ('cloud' | 'shell' | 'nursery'); fine 1 (haze) … 3 (filaments)
// gasNear([x, y, z], most = 16) → the bodies that count from there, the biggest on its sky first,
//   each with its `dist` and `weight`
// spaceColourAt(x, z) → { colour: linear [r, g, b], glow }: the field, flowing from one region
//   into the next along a border that wanders; nought in the Core

import { SECTOR } from './address.js';
import { REGION_SIZE, generatedRegion, regionRand } from './regions.js';
import { noise2 } from '../noise.js';

export const KIND_COLOURS = Object.freeze({ deep: '#8a93b8', ice: '#bfe6ff', reef: '#c08cff', grave: '#b8a98a', cradle: '#ffd38a', haven: '#ff8a7a', forge: '#ffb45a' });
// how much a kind lights its space: the Quiet all but nothing, a reef and a nursery the most
export const KIND_GLOW = Object.freeze({ deep: 0.06, ice: 0.45, reef: 1, grave: 0.35, cradle: 0.9, haven: 0.55, forge: 0.75 });
export const REGION_SPAN = REGION_SIZE * SECTOR;

// the Core keeps its own dark: nothing glows within CLEAR of the home sun,
// and no gas comes nearer it than KEEP
const CLEAR = [SECTOR * 0.75, SECTOR * 1.75]; // (past the Core sector's own corners)
const KEEP = SECTOR * 1.5;
const WARP = SECTOR; // how far a border wanders
const RING = 3; // regions out that gasNear looks

// what a kind's gas is like: how many bodies, their forms, how fine, how dusty
const GAS = Object.freeze({
  deep: { n: [0, 0, 0, 1], forms: ['cloud'], fine: [1, 1.5], dust: 0.2 },
  ice: { n: [1, 1, 2], forms: ['cloud'], fine: [1, 1.6], dust: 0.1 },
  reef: { n: [2, 3, 3], forms: ['cloud', 'cloud', 'nursery'], fine: [1.6, 3], dust: 0.4 },
  grave: { n: [1, 2], forms: ['shell', 'shell', 'cloud'], fine: [1.8, 3], dust: 0.6 },
  cradle: { n: [1, 2, 2], forms: ['nursery', 'nursery', 'cloud'], fine: [1.4, 2.6], dust: 0.5 },
  haven: { n: [1, 2], forms: ['cloud', 'shell'], fine: [1.8, 3], dust: 0.7 },
  forge: { n: [1, 1, 2], forms: ['cloud', 'nursery'], fine: [1.4, 2.4], dust: 0.5 },
});

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const toLinear = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const rgbOf = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
const linearOf = (hex) => rgbOf(hex).map(toLinear);
function hslOf([r, g, b]) {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  if (d === 0) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [(h * 60 + 360) % 360, s, l];
}
function hexOf(h, s, l) {
  h = ((h % 360) + 360) % 360;
  s = clamp(s, 0, 1);
  l = clamp(l, 0, 1);
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return `#${[r, g, b].map((v) => Math.round((v + m) * 255).toString(16).padStart(2, '0')).join('')}`;
}

const middle = (rx, rz) => [(rx * REGION_SIZE + 1) * SECTOR, (rz * REGION_SIZE + 1) * SECTOR];
const kindOf = (rx, rz) => generatedRegion([rx * REGION_SIZE + 1, 0, rz * REGION_SIZE + 1]).kind;

// a region's own shade: its kind's colour turned a little, so two reefs are two violets
const looks = new Map();
export function regionLook(rx, rz) {
  const key = `${rx},${rz}`;
  let look = looks.get(key);
  if (look) return look;
  const kind = kindOf(rx, rz);
  const [h, s, l] = hslOf(rgbOf(KIND_COLOURS[kind]));
  const hue = h + (regionRand(rx, rz, 21) - 0.5) * 36;
  const hex = hexOf(hue, s * (0.85 + 0.3 * regionRand(rx, rz, 22)), l + (regionRand(rx, rz, 23) - 0.5) * 0.08);
  look = Object.freeze({ kind, colour: Object.freeze(linearOf(hex)), hex, hue, glow: KIND_GLOW[kind] * (0.75 + 0.5 * regionRand(rx, rz, 24)) });
  if (looks.size > 4096) looks.clear();
  looks.set(key, look);
  return look;
}

// a region's gas: its bodies, each a place with a radius, a form and colours
const gases = new Map();
export function regionGas(rx, rz) {
  const key = `${rx},${rz}`;
  let gas = gases.get(key);
  if (gas) return gas;
  const look = regionLook(rx, rz);
  const g = GAS[look.kind];
  const [mx, mz] = middle(rx, rz);
  const pick = (list, salt) => list[Math.floor(regionRand(rx, rz, salt) * list.length)];
  const n = pick(g.n, 31);
  const [, s, l] = hslOf(rgbOf(look.hex));
  gas = [];
  for (let i = 0; i < n; i++) {
    const k = 40 + i * 10;
    const r0 = REGION_SPAN / 3 + (regionRand(rx, rz, k + 1) * REGION_SPAN) / 3;
    const at = [mx + (regionRand(rx, rz, k + 2) - 0.5) * REGION_SPAN, (regionRand(rx, rz, k + 3) - 0.5) * 40000, mz + (regionRand(rx, rz, k + 4) - 0.5) * REGION_SPAN];
    // (the Core keeps clear: a body that would reach it is drawn in, or left out)
    const r = Math.min(r0, Math.hypot(at[0], at[2]) - KEEP);
    if (r < REGION_SPAN / 6) continue;
    // its colours: the region's shade, a second a way round the wheel, and its thickest gas paler
    const turn = (regionRand(rx, rz, k + 5) < 0.5 ? -1 : 1) * (35 + 45 * regionRand(rx, rz, k + 6));
    const colours = [look.hex, hexOf(look.hue + turn, Math.min(1, s * 1.1), l * 0.9), hexOf(look.hue + turn * 0.3, s * 0.5, Math.min(0.92, l + 0.12))];
    gas.push(
      Object.freeze({
        id: `G:${rx},${rz}:${i}`,
        at: Object.freeze(at),
        r,
        colours: Object.freeze(colours),
        seed: `G:${rx},${rz}:${i}`,
        form: pick(g.forms, k + 7),
        fine: g.fine[0] + (g.fine[1] - g.fine[0]) * regionRand(rx, rz, k + 8),
        dust: clamp(g.dust + (regionRand(rx, rz, k + 9) - 0.5) * 0.3, 0, 1),
        glow: look.glow,
      }),
    );
  }
  Object.freeze(gas);
  if (gases.size > 4096) gases.clear();
  gases.set(key, gas);
  return gas;
}

// the bodies that count from a point: how big each is on its sky, times its glow
export function gasNear(point, most = 16) {
  const [x, y, z] = point;
  if (![x, y, z].every(Number.isFinite)) return [];
  const bx = Math.floor(Math.round(x / SECTOR) / REGION_SIZE);
  const bz = Math.floor(Math.round(z / SECTOR) / REGION_SIZE);
  const out = [];
  for (let dz = -RING; dz <= RING; dz++)
    for (let dx = -RING; dx <= RING; dx++)
      for (const b of regionGas(bx + dx, bz + dz)) {
        const dist = Math.hypot(b.at[0] - x, b.at[1] - y, b.at[2] - z);
        const weight = b.glow * (b.r / Math.max(dist, b.r)) ** 2;
        out.push({ ...b, dist, weight });
      }
  out.sort((a, b) => b.weight - a.weight || (a.id < b.id ? -1 : 1));
  if (out.length > most) out.length = most;
  return out;
}

// the field: the four regions round a point blended smoothly, the point
// first pushed about by a slow noise, so no border is a straight line
export function spaceColourAt(x, z) {
  if (!Number.isFinite(x) || !Number.isFinite(z)) return { colour: [0, 0, 0], glow: 0 };
  const wx = x + noise2(x / (SECTOR * 2), z / (SECTOR * 2), 811) * WARP;
  const wz = z + noise2(x / (SECTOR * 2) + 31.7, z / (SECTOR * 2) - 12.3, 812) * WARP;
  // (in regions, measured from their middles)
  const u = (wx - SECTOR) / REGION_SPAN;
  const v = (wz - SECTOR) / REGION_SPAN;
  const iu = Math.floor(u);
  const iv = Math.floor(v);
  const fu = smooth(0, 1, u - iu);
  const fv = smooth(0, 1, v - iv);
  const colour = [0, 0, 0];
  let glow = 0;
  for (const [du, dv, w] of [[0, 0, (1 - fu) * (1 - fv)], [1, 0, fu * (1 - fv)], [0, 1, (1 - fu) * fv], [1, 1, fu * fv]]) {
    const look = regionLook(iu + du, iv + dv);
    for (let i = 0; i < 3; i++) colour[i] += look.colour[i] * w;
    glow += look.glow * w;
  }
  return { colour, glow: glow * smooth(CLEAR[0], CLEAR[1], Math.hypot(x, z)) };
}
