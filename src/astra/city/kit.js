// The street kit: real buildings, each modelled whole by a person and scanned or textured from photographs
// (Sketchfab, CC Attribution: who made each is in public/cc0/README.md and CREDITS.md), standing on the
// lots round the visitor in place of the walk's boxes. A model takes a run of neighbouring lots in one row
// of a block when it fits on them at a scale near its own and fills enough of them, its front to the row's
// street; a scan of a whole city block takes a whole block; a lot no model fits keeps its box. The files are public/astra/city/kit/<id>.glb, brought in by scripts/sketchfab-import.mjs
// at their own texture size, stood on the ground and centred (glTF's y up).
import { blockOf } from './tables.js';
import { blockRange } from './pack.js';
import { unit } from './hash.js';

// Each model: its size in metres as the file stands (w along x, d along glTF's z, h up), the way its street
// face looks in the city's frame (x east, y north, z up; glTF's +z is the city's -y), the district kinds it
// belongs in, `whole` when it is a whole block (it stands on a block's every lot, not on a run), and `turns`:
// 4 for a tower with a street face on every side (it may stand any way round), else 1; `weight`, how often
// it is chosen against the others that fit (a striking shape repeated reads as a copy).
const SOUTH = -Math.PI / 2, NORTH = Math.PI / 2;
export const KIT = Object.freeze([
  { id: 'walk-up', w: 19.5, d: 11.49, h: 14.37, front: SOUTH, kinds: ['old', 'mid', 'low'] },
  { id: 'tenement', w: 22.7, d: 13.39, h: 23.05, front: NORTH, kinds: ['old', 'mid'] },
  { id: 'panel-block', w: 14.94, d: 22.82, h: 34.31, front: 0, kinds: ['mid', 'high', 'low'] },
  { id: 'stucco-house', w: 18.9, d: 16.03, h: 21.97, front: SOUTH, kinds: ['old', 'mid'] },
  { id: 'ornate-house', w: 17.8, d: 14.24, h: 23.89, front: SOUTH, kinds: ['old', 'mid'] },
  { id: 'brick-house', w: 19.09, d: 19.1, h: 19.12, front: SOUTH, kinds: ['old', 'mid', 'works'] },
  { id: 'brick-works', w: 11.61, d: 34.5, h: 15.17, front: 0, kinds: ['old', 'mid', 'works'] },
  { id: 'stone-office', w: 51.48, d: 39.04, h: 33.84, front: SOUTH, kinds: ['core', 'high', 'mid'] },
  { id: 'office-tower', w: 59.28, d: 56.44, h: 105.8, front: SOUTH, kinds: ['core', 'high'], turns: 4 },
  { id: 'glass-tower', w: 37.24, d: 50.93, h: 166.92, front: SOUTH, kinds: ['core', 'high'], turns: 4, weight: 0.3 },
  { id: 'office-slab', w: 60.8, d: 96.85, h: 212, front: SOUTH, kinds: ['core'], turns: 4 },
  { id: 'brick-mid-rise', w: 36.8, d: 24.8, h: 24.01, front: SOUTH, kinds: ['old', 'mid', 'high'] },
  { id: 'podium-tower', w: 39.9, d: 39.9, h: 64.08, front: SOUTH, kinds: ['core', 'high', 'mid'], turns: 4 },
  { id: 'white-slab', w: 87, d: 29.53, h: 101.91, front: SOUTH, kinds: ['core', 'high'], weight: 0.15 },
  { id: 'old-block', w: 42.31, d: 62.02, h: 24.79, front: SOUTH, kinds: ['old', 'mid'], whole: true },
  { id: 'twin-high-rise', w: 100.5, d: 49.75, h: 89.93, front: SOUTH, kinds: ['core', 'high'], whole: true },
].map((m) => Object.freeze({ whole: false, turns: 1, weight: 1, ...m })));

// How far from its own size a model may be drawn (a storey stays a storey), the most lots one model takes,
// and the gap it keeps from the lot's edges, in metres.
export const SCALE = Object.freeze([0.8, 1.15]);
export const RUN = 4;
export const MARGIN = 1;
// The least share of a run's ground a model covers (less leaves a yard the size of a building), and the
// share of blocks a whole-block scan takes where one fits.
export const COVER = 0.25;
export const WHOLE = 0.35;
// How tall a model may stand against the lots it replaces (their mean height): a district's skyline keeps
// its shape.
export const HEIGHT = Object.freeze([0.4, 2.5]);

// The model that stands on a run of lots `width` along the row and `depth` deep, facing the street at angle
// `toward` (grid frame), in a district of `kind`, in place of lots `height` tall on the mean (0: any):
// `{ model, yaw, scale }` or null. `pick` (0..1) chooses among those that fit, the same each time for the
// same run.
export function fitOn(width, depth, toward, kind, pick, kit = KIT, whole = false, height = 0) {
  return choose(fitsOn(width, depth, toward, kind, kit, whole, height), pick);
}

// Every model that fits, each `{ model, yaw, scale }`.
export function fitsOn(width, depth, toward, kind, kit = KIT, whole = false, height = 0) {
  const fits = [];
  for (const model of kit) {
    if (!model.kinds.includes(kind) || model.whole !== whole) continue;
    // A tower may stand any way round; the first way that fits is taken, so its street face is kept where it can be.
    for (let turn = 0; turn < model.turns; turn++) {
      const yaw = toward - model.front + turn * NORTH, c = Math.abs(Math.round(Math.cos(yaw))), s = Math.abs(Math.round(Math.sin(yaw)));
      const along = c * model.w + s * model.d, across = s * model.w + c * model.d;
      const scale = Math.min(SCALE[1], (width - 2 * MARGIN) / along, (depth - MARGIN) / across);
      const tall = model.h * scale, fill = (along * across * scale * scale) / (width * depth);
      if (scale >= SCALE[0] && fill >= COVER && (!height || (tall >= HEIGHT[0] * height && tall <= HEIGHT[1] * height))) { fits.push({ model, yaw, scale }); break; }
    }
  }
  return fits;
}

// One of `fits` by its model's weight, `pick` (0..1) choosing; null when there is none.
export function choose(fits, pick) {
  const total = fits.reduce((s, f) => s + f.model.weight, 0);
  let at = pick * total;
  for (const f of fits) { at -= f.model.weight; if (at < 0) return f; }
  return fits.length ? fits[fits.length - 1] : null;
}

// The lots of one block the kit stands on: `[{ model, yaw, scale, x, y, lots }]`, x and y the model's middle
// in the district's grid frame and `lots` the ids it replaces. A block of two rows fronts its south row to
// the south and its north row to the north; a block of one row fronts south. `block` is tables.js blockOf's
// (p, q, w and d its rectangle).
export function heroesOn(block, kind) {
  const id = block.lots[0]?.id ?? 0;
  if (block.w && unit(id, 1, 72) < WHOLE) {
    const fit = fitOn(block.w, block.d, SOUTH, kind, unit(id, 2, 72), KIT, true, block.lots.reduce((s, l) => s + l.height, 0) / Math.max(1, block.lots.length));
    if (fit) return [{ ...fit, x: block.p + block.w / 2, y: block.q + block.d / 2, lots: block.lots.map((l) => l.id) }];
  }
  const rows = new Map();
  for (const lot of block.lots) { if (!rows.has(lot.y0)) rows.set(lot.y0, []); rows.get(lot.y0).push(lot); }
  const ys = [...rows.keys()].sort((a, b) => a - b), out = [];
  ys.forEach((y0, r) => {
    const row = rows.get(y0).sort((a, b) => a.x0 - b.x0), toward = r > 0 && r === ys.length - 1 ? NORTH : SOUTH;
    for (let i = 0; i < row.length;) {
      // Every model on every run from this lot (1 to RUN lots that touch), one chosen among them all.
      const fits = [];
      for (let n = 1; n <= RUN && i + n <= row.length; n++) {
        const run = row.slice(i, i + n), width = run.reduce((s, l) => s + l.width, 0), depth = Math.min(...run.map((l) => l.depth));
        if (run.some((l, k) => k > 0 && Math.abs(run[k - 1].x0 + run[k - 1].width - l.x0) > 0.01)) break;
        for (const fit of fitsOn(width, depth, toward, kind, KIT, false, run.reduce((s, l) => s + l.height * l.width, 0) / width)) fits.push({ ...fit, x: block.p + run[0].x0 + width / 2, y: block.q + y0 + depth / 2, lots: run.map((l) => l.id) });
      }
      const fit = choose(fits, unit(row[i].id, 0, 71));
      if (fit) out.push(fit);
      i += fit ? fit.lots.length : 1;
    }
  });
  return out;
}

// The kit round the visitor: the near districts (pack.js nearDistricts) within `reach` metres of the
// visitor's ground point. Each hero is `{ model, matrix, scale, district, lots }`, `matrix` (column by
// column) taking the file's own frame (y up) to the visitor's flat frame (z up); `skip` holds, by district
// id, the lots the walk is to leave out (pack.js packNear). `clear` ([x, y, z] in the visitor's frame, the
// eye): no model stands where it would hold it.
export function heroesNear(near, g, { reach = 1200, ground, clear } = {}) {
  const heroes = [], skip = new Map();
  near.forEach(({ district, turn, at }, k) => {
    if (!district.law?.built) return;
    const range = blockRange(district), ids = new Set();
    // The visitor's frame from the grid frame: grid = M o + at, so o = M^T (grid - at).
    const back = (x, y) => [turn[0] * (x - at[0]) + turn[2] * (y - at[1]), turn[1] * (x - at[0]) + turn[3] * (y - at[1])];
    const spin = -Math.atan2(turn[2], turn[0]);
    for (let j = 0; j < range.nj; j++) for (let i = 0; i < range.ni; i++) {
      const bi = range.bi0 + i, bj = range.bj0 + j, cx = (bi + 0.5) * range.pitchP, cy = (bj + 0.5) * range.pitchQ;
      if (Math.hypot(cx - at[0], cy - at[1]) > reach + range.pitchP + range.pitchQ) continue;
      const block = blockOf(district, bi, bj, g, ground);
      if (block.open || !block.lots.length) continue;
      for (const hero of heroesOn(block, district.kind)) {
        const [x, y] = back(hero.x, hero.y);
        if (Math.hypot(x, y) > reach) continue;
        if (clear && clear[2] < hero.model.h * hero.scale + 2 && Math.hypot(x - clear[0], y - clear[1]) < 0.5 * Math.hypot(hero.model.w, hero.model.d) * hero.scale + 2) continue;
        hero.lots.forEach((id) => ids.add(id));
        heroes.push({ model: hero.model.id, matrix: matrixOf(x, y, hero.yaw - spin, hero.scale), scale: hero.scale, district: k, lots: hero.lots });
      }
    }
    if (ids.size) skip.set(district.id, ids);
  });
  return { heroes, skip };
}

// The file's frame (x, y up, z) to the city's (x, -z, y), turned by `yaw` about the vertical, scaled, and
// stood at (x, y): a 4 x 4, column by column.
export function matrixOf(x, y, yaw, scale) {
  const c = Math.cos(yaw) * scale, s = Math.sin(yaw) * scale;
  return [c, s, 0, 0, 0, 0, scale, 0, s, -c, 0, 0, x, y, 0, 1];
}
