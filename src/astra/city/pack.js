// A district's lot table: every block's lots as numbers a shader can fetch, so a
// ray can walk the street grid and meet true boxes with no hashing a pixel.
// Two float textures: a directory with a texel a block, and the lots, four
// texels each. Everything is in the district's grid frame: metres from the
// district's centre, turned by the pattern's angle, z up from its ground.
import { TIERS } from './massing.js';
import { AVENUE } from './streets.js';
import { blockOf } from './tables.js';

// Texels a lot: its rectangle; tiers 0 and 1; tiers 2 and 3; its id and height.
export const LOT_TEXELS = 4;
export const LOTS_WIDE = 1024;

// The blocks a district's table must hold: those its square can reach, with
// room for the wander of its borders (0.3 of a district each way).
export function blockRange(district) {
  const reach = 0.5 * Math.hypot(district.width, district.depth) * 1.45, p = district.pattern;
  const pitchP = p.w + p.local, pitchQ = p.d + p.local;
  const bi0 = Math.floor(-reach / pitchP), bj0 = Math.floor(-reach / pitchQ);
  return { bi0, bj0, ni: Math.ceil(reach / pitchP) - bi0, nj: Math.ceil(reach / pitchQ) - bj0, pitchP, pitchQ };
}

// `{ dir, dirSize, lots, lotsSize, count, uniforms }`: `dir` is RGBA32F, a texel
// a block (first lot, lot count, tallest roof, open); `lots` is RGBA32F,
// LOTS_WIDE across, `LOT_TEXELS` a lot in reading order.
export function packDistrict(district, g, ground) {
  const range = blockRange(district), { bi0, bj0, ni, nj } = range;
  const dir = new Float32Array(ni * nj * 4), rows = [];
  for (let j = 0; j < nj; j++) for (let i = 0; i < ni; i++) {
    const block = blockOf(district, bi0 + i, bj0 + j, g, ground), at = (j * ni + i) * 4;
    dir[at] = rows.length; dir[at + 1] = block.lots.length; dir[at + 2] = block.top; dir[at + 3] = block.open ? 1 : 0;
    for (const lot of block.lots) rows.push([block, lot]);
  }
  const high = Math.max(1, Math.ceil(rows.length * LOT_TEXELS / LOTS_WIDE));
  const lots = new Float32Array(LOTS_WIDE * high * 4);
  rows.forEach(([block, lot], n) => {
    const at = n * LOT_TEXELS * 4, x0 = block.p + lot.x0, y0 = block.q + lot.y0;
    lots.set([x0, y0, x0 + lot.width, y0 + lot.depth], at);
    for (let k = 0; k < TIERS; k++) { const t = lot.tiers[k]; lots[at + 4 + 2 * k] = t ? t.inset : 0; lots[at + 5 + 2 * k] = t ? t.top : 0; }
    lots.set([(lot.id >>> 8) / 16777216, lot.height, lot.storeys, 0], at + 12);
  });
  const p = district.pattern, cut = p.diagonal !== null && p.diagonal !== undefined;
  // The avenue's normal in the grid frame.
  const a = cut ? p.diagonal - p.angle : 0;
  return {
    dir, dirSize: [ni, nj], lots, lotsSize: [LOTS_WIDE, high], count: rows.length,
    uniforms: {
      uCtGrid: [p.w, p.d, p.local, p.collector],
      uCtRange: [p.every, bi0, bj0, cut ? AVENUE / 2 : 0],
      uCtCut: [Math.sin(a), -Math.cos(a)],
      uCtDirSize: [ni, nj],
    },
  };
}

// A point or a direction of the district's flat frame, turned into its grid frame.
export const toGrid = (district, v) => { const c = Math.cos(district.pattern.angle), s = Math.sin(district.pattern.angle); return [v[0] * c + v[1] * s, -v[0] * s + v[1] * c, v[2]]; };
