// A district's lot table: every block's lots as numbers a shader can fetch, so a
// ray can walk the street grid and meet true boxes with no hashing a pixel.
// Two float textures: a directory with a texel a block, and the lots, four
// texels each. Everything is in the district's grid frame: metres from the
// district's centre, turned by the pattern's angle, z up from its ground.
import { shaftIn } from './city.js';
import { BRIDGE_THICK, cellBridges, stackOf } from './decks.js';
import { KINDS } from './districts.js';
import { TIERS } from './massing.js';
import { PLANT_A_ROW, plantTop } from './roofs.js';
import { AVENUE } from './streets.js';
import { blockOf } from './tables.js';

// Texels a lot: its rectangle; tiers 0 and 1; tiers 2 and 3; its id, height,
// storeys, and the plant on its roof (rows that follow, plus 4 times the top
// they reach in whole metres). Each row of plant after its lot holds two boxes
// (roofs.js): rectangle A, rectangle B, (A's bottom and top, B's), unused; a
// box with no height is none. A bridge is written after a block's lots in the
// same four texels: its rectangle, then (0, its top), then (its underside, 0).
// A block's count in the directory is its rows (lots and their plant) plus
// BRIDGES times its bridges.
export const BRIDGES = 1024;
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
// a block (its first row, its count as above, the highest thing in it, 1 when
// open plus 2 when its solid under the surface stands plus 4 when it is a
// park); `lots` is RGBA32F,
// LOTS_WIDE across, `LOT_TEXELS` a row (a lot, its plant or a bridge) in
// reading order. `count` is how many rows it holds.
// `skip`: the ids of lots the walk leaves out, because something else stands there (kit.js).
export function packDistrict(district, g, ground, skip) {
  const range = blockRange(district), { bi0, bj0, ni, nj } = range;
  const dir = new Float32Array(ni * nj * 4), rows = [], stack = stackOf(g.profile, district.law);
  for (let j = 0; j < nj; j++) for (let i = 0; i < ni; i++) {
    const block = blockOf(district, bi0 + i, bj0 + j, g, ground), at = (j * ni + i) * 4;
    // A block that stands carries the bridges of the streets round it.
    const bridges = block.base && stack.levels ? cellBridges(district.id, district.pattern, stack, bi0 + i, bj0 + j) : [];
    const first = rows.length;
    for (const lot of block.lots) {
      if (skip?.has(lot.id)) continue;
      rows.push([block, lot]);
      const x = block.p + lot.x0, y = block.q + lot.y0, boxes = lot.plant.map((b) => [x + b[0], y + b[1], b[2], x + b[3], y + b[4], b[5]]);
      for (let k = 0; k < boxes.length; k += PLANT_A_ROW) rows.push(['plant', boxes.slice(k, k + PLANT_A_ROW)]);
    }
    dir[at] = first; dir[at + 1] = rows.length - first + BRIDGES * bridges.length; dir[at + 2] = block.top; dir[at + 3] = (block.open ? 1 : 0) + (block.base ? 2 : 0) + (block.open === 'park' ? 4 : 0);
    for (const bridge of bridges) rows.push([null, bridge]);
  }
  const high = Math.max(1, Math.ceil(rows.length * LOT_TEXELS / LOTS_WIDE));
  const lots = new Float32Array(LOTS_WIDE * high * 4);
  rows.forEach(([block, lot], n) => {
    const at = n * LOT_TEXELS * 4;
    if (!block) { lots.set([lot[0], lot[1], lot[2], lot[3], 0, lot[4], 0, 0, lot[4] - BRIDGE_THICK], at); return; }
    if (block === 'plant') {
      // The plant's boxes, in the grid frame like everything else.
      lot.forEach((b, k) => { lots.set([b[0], b[1], b[3], b[4]], at + 4 * k); lots.set([b[2], b[5]], at + 8 + 2 * k); });
      return;
    }
    const x0 = block.p + lot.x0, y0 = block.q + lot.y0;
    lots.set([x0, y0, x0 + lot.width, y0 + lot.depth], at);
    for (let k = 0; k < TIERS; k++) { const t = lot.tiers[k]; lots[at + 4 + 2 * k] = t ? t.inset : 0; lots[at + 5 + 2 * k] = t ? t.top : 0; }
    lots.set([(lot.id >>> 8) / 16777216, lot.height, lot.storeys, Math.ceil(lot.plant.length / PLANT_A_ROW) + 4 * Math.ceil(plantTop(lot.plant))], at + 12);
  });
  const p = district.pattern, cut = p.diagonal !== null && p.diagonal !== undefined;
  // The avenue's normal in the grid frame.
  const a = cut ? p.diagonal - p.angle : 0;
  const shaft = shaftIn(district, g, ground), at = shaft ? toGrid(district, [shaft.x, shaft.y, 0]) : [0, 0];
  return {
    dir, dirSize: [ni, nj], lots, lotsSize: [LOTS_WIDE, high], count: rows.length,
    uniforms: {
      uCtGrid: [p.w, p.d, p.local, p.collector],
      uCtRange: [p.every, bi0, bj0, cut ? AVENUE / 2 : 0],
      uCtCut: [Math.sin(a), -Math.cos(a)],
      uCtDirSize: [ni, nj, 0, 0.5 * Math.hypot(district.width, district.depth) * 1.45 * Math.SQRT2],
      uCtTurn: [1, 0, 0, 1],
      uCtAt: [0, 0],
      uCtStack: [stack.pitch, stack.levels, shaft ? shaft.radius : 0, shaft ? shaft.depth : 0],
      uCtShaft: [at[0], at[1]],
      uCtSeed: [district.id],
      uCtLook: lookOf(district),
    },
  };
}

// What the shading needs of a district (shade.js): its age (0 new to 1 old),
// 1 where people live, its street lamps (0 sodium, 1 mercury, 2 white LED) and
// its kind's place in LAWS.
export const LAMP_CODE = Object.freeze({ sodium: 0, mercury: 1, led: 2 });
export const lookOf = (district) => [district.age ?? 0.5, district.law.homes ? 1 : 0, LAMP_CODE[district.lamp] ?? 0, KINDS.indexOf(district.kind)];

// A point or a direction of the district's flat frame, turned into its grid frame.
export const toGrid = (district, v) => { const c = Math.cos(district.pattern.angle), s = Math.sin(district.pattern.angle); return [v[0] * c + v[1] * s, -v[0] * s + v[1] * c, v[2]]; };

// The districts round a visitor, nearest first: `count` of them within sight of
// the direction `eye` (the visitor's place on the planet). Each comes with how
// the visitor's flat frame (x, y in metres from the ground point under the
// visitor, along the nearest district's own axes) turns into its grid frame:
// `turn` (a 2 x 2, row by row) and `at` (the visitor's ground point there).
export function nearDistricts(g, eye, count, districtAt, ground) {
  const first = districtAt(eye, g, ground).district, t1 = first.e1, t2 = first.e2, step = 0.5 * Math.min(first.width, first.depth);
  const rings = Math.ceil(Math.sqrt(count)) + 1, seen = new Map();
  for (let a = -rings; a <= rings; a++) for (let b = -rings; b <= rings; b++) {
    const v = [0, 1, 2].map((k) => eye[k] + (a * step * t1[k] + b * step * t2[k]) / g.radius), l = Math.hypot(v[0], v[1], v[2]);
    const d = districtAt([v[0] / l, v[1] / l, v[2] / l], g, ground).district;
    if (d.pattern && !seen.has(d.id)) seen.set(d.id, d);
  }
  const dot = (u, w) => u[0] * w[0] + u[1] * w[1] + u[2] * w[2];
  return [...seen.values()].map((district) => {
    const q = dot(eye, district.centre), x = dot(eye, district.e1) / q * g.radius, y = dot(eye, district.e2) / q * g.radius;
    // The visitor's axes in the district's flat frame, then into its grid frame.
    const ax = [dot(t1, district.e1), dot(t1, district.e2), 0], ay = [dot(t2, district.e1), dot(t2, district.e2), 0];
    const gx = toGrid(district, ax), gy = toGrid(district, ay), at = toGrid(district, [x, y, 0]);
    return { district, far: Math.hypot(x, y), turn: [gx[0], gy[0], gx[1], gy[1]], at: [at[0], at[1]] };
  }).sort((a, b) => a.far - b.far).slice(0, count);
}

// Several districts' tables as one pair of textures, with the uniforms as
// arrays in the same order: `{ dir, dirSize, lots, lotsSize, count, uniforms }`.
// `skip` (a Map from a district's id to a set of lot ids) leaves lots out.
export function packNear(near, g, ground, skip) {
  const parts = near.map((n) => packDistrict(n.district, g, ground, skip?.get(n.district.id)));
  const wide = Math.max(...parts.map((p) => p.dirSize[0])), high = parts.reduce((s, p) => s + p.dirSize[1], 0);
  const dir = new Float32Array(wide * high * 4), total = parts.reduce((s, p) => s + p.count, 0);
  const lotsHigh = Math.max(1, Math.ceil(total * LOT_TEXELS / LOTS_WIDE)), lots = new Float32Array(LOTS_WIDE * lotsHigh * 4);
  const uniforms = { uCtGrid: [], uCtRange: [], uCtCut: [], uCtDirSize: [], uCtTurn: [], uCtAt: [], uCtStack: [], uCtShaft: [], uCtSeed: [], uCtLook: [] };
  let row = 0, base = 0;
  parts.forEach((p, k) => {
    const [ni, nj] = p.dirSize;
    for (let j = 0; j < nj; j++) for (let i = 0; i < ni; i++) { const from = (j * ni + i) * 4, to = ((row + j) * wide + i) * 4; dir[to] = p.dir[from] + base; dir[to + 1] = p.dir[from + 1]; dir[to + 2] = p.dir[from + 2]; dir[to + 3] = p.dir[from + 3]; }
    lots.set(p.lots.subarray(0, p.count * LOT_TEXELS * 4), base * LOT_TEXELS * 4);
    uniforms.uCtGrid.push(...p.uniforms.uCtGrid); uniforms.uCtRange.push(...p.uniforms.uCtRange); uniforms.uCtCut.push(...p.uniforms.uCtCut);
    uniforms.uCtDirSize.push(ni, nj, row, p.uniforms.uCtDirSize[3]); uniforms.uCtTurn.push(...near[k].turn); uniforms.uCtAt.push(...near[k].at);
    uniforms.uCtStack.push(...p.uniforms.uCtStack); uniforms.uCtShaft.push(...p.uniforms.uCtShaft); uniforms.uCtSeed.push(...p.uniforms.uCtSeed); uniforms.uCtLook.push(...p.uniforms.uCtLook);
    row += nj; base += p.count;
  });
  return { dir, dirSize: [wide, high], lots, lotsSize: [LOTS_WIDE, lotsHigh], count: total, uniforms };
}
