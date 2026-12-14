// A generated world's tufts: its ground cover thick round the eye, a meadow,
// a fern floor or a scrub where the sparse cover (the `dry` debris row,
// ./generated.js) stands one plant every hundred metres or so. Each 3 m
// cell of the world holds at most one tuft, jittered in it and seeded by
// the cell alone, so a tuft is where it is on every load and never moves
// as the ship does. The tufts are made a 30 m chunk at a time in the
// terrain worker (expanse/flight/terrain.worker.js), kept by the cover's
// own rules: not on a slope steeper than leafMesh's STEEP, not in the sea's
// wash (the `dry` rule), not in the biomes the row leaves out (`where`),
// not on a place. Each stands on the drawn ground: the finest leaf's
// triangles at the tier's grid, as ./sample.js's heightOn reads them.
//
// A tuft's `appear` is the distance from the eye it shows within: 1 inside
// NEAR, thinning linearly to KEEP_FAR at the radius, by the cell's own
// seeded threshold against the falloff, never a fresh draw. So a tuft that
// shows at a distance shows at every nearer one, and fadeOf scales it in
// over the last FADE metres before its own appear: none blinks into place.
//
// Pure: runs in Node and in the flight's terrain worker.
//
//   TUFT: { cell, chunk, near, keepFar, fade } (metres, the share)
//   tuftRadius(tier, touch) → metres (0: none), tuftFull(tier, touch) → metres
//   tuftBase(spec, tier, touch) → 0…1, the share of cells with a tuft at the eye (0: none)
//   tuftKindOn(coverName, tier, touch) → whether that kind is tufted there (TUFT_WHERE)
//   tuftRow(spec) → the cover's row (debris, `dry`) | null: none for a grass (TUFT_COVERS)
//   tuftsFor(spec, chunk { ix, iz }, { field, tier, n, touch }) → Float32Array
//     rows [x, y, z, yaw, scale, appear] each (world metres; scale times the row's size)
//   appearOf(u, base, radius) → metres (-1: never); fadeOf(d, appear) → 0…1

import { seeded } from '../../seeded.js';
import { DENSITY } from './leafMesh.js';
import { coverOf } from './landmarkTables.js';
import { MAX_DEPTH, sizeAt } from './quadtree.js';

export const TUFT = { cell: 3, chunk: 30, near: 25, keepFar: 0.25, fade: 9 };
// (Mid's and a touch screen's are lighter: 0.4 as thick, to 20 m, the full model to 10 m, within a
// software frame's budget; High's and Ultra's the whole field)
const LIGHT = 0.4;
// (how much of a family's ground is tufted at the eye, before its flora's own density: a desert's a scrub)
export const TUFT_FAMILY = { forest: 1, temperate: 1, ocean: 0.8, desert: 0.25 };
// (the leafMesh rules the sparse cover keeps, the same numbers)
const STEEP = 0.7;
const DRY = 0.3;

const whole = (tier, touch) => !touch && (tier === 'high' || tier === 'ultra');

export function tuftRadius(tier, touch = false) {
  if (tier === 'low') return 0;
  return whole(tier, touch) ? 90 : 20;
}

// the distance within which a tuft is its full model, its LOD1 beyond
export const tuftFull = (tier, touch = false) => (whole(tier, touch) ? 20 : 10);

// (the covers whose leaves are cut out of their maps, `Leaves`: the plants, ferns and clover. The
// grasses are opaque, and thick round the eye they cost a software frame half again whatever their
// count, radius or level, the near blades filling the screen; they wait for a real chip's number)
export const TUFT_COVERS = /^(Plant|Fern|Clover)_/;

export function tuftRow(spec) {
  if (!spec?.round) return null;
  const row = spec.clutter?.find((c) => c.kind === 'debris' && c.dry) ?? null;
  return row && TUFT_COVERS.test(coverOf(spec)?.name ?? '') ? row : null;
}

// (where each kind is tufted, by its name's head: a fern or a plant on every tier but Low; clover on High
// and Ultra only, its small sprigs too thin to read at Mid's density and its frame's tail over budget there)
export const TUFT_WHERE = { Plant: 'all', Fern: 'all', Clover: 'whole' };
export const tuftKindOn = (name, tier, touch = false) => {
  const where = TUFT_WHERE[String(name).split('_')[0]];
  return where === 'all' || (where === 'whole' && whole(tier, touch));
};

export function tuftBase(spec, tier, touch = false) {
  if (!tuftRadius(tier, touch) || !tuftRow(spec) || !tuftKindOn(coverOf(spec)?.name, tier, touch)) return 0;
  const family = TUFT_FAMILY[spec.flora?.family] ?? 0;
  const base = family * Math.min(1, spec.flora?.density ?? 1) * (DENSITY[tier] ?? DENSITY.mid) * (whole(tier, touch) ? 1 : LIGHT) * (touch ? 0.5 : 1);
  return Math.round(base * 1000) / 1000;
}

// the farthest the eye can be for a cell whose threshold is u: within NEAR
// every cell under the base, thinning to KEEP_FAR of it at the radius
export function appearOf(u, base, radius) {
  if (!(base > 0) || u >= base) return -1;
  const r = u / base;
  if (r < TUFT.keepFar) return radius;
  // (a field no wider than NEAR keeps every cell under the base to its edge)
  const near = Math.min(TUFT.near, radius);
  return near + ((1 - r) / (1 - TUFT.keepFar)) * (radius - near);
}

export function fadeOf(d, appear) {
  if (!(appear > 0) || d >= appear) return 0;
  const t = Math.min(1, (appear - d) / TUFT.fade);
  return t * t * (3 - 2 * t);
}

const mix = (a, b, c) => {
  let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b, 0xc2b2ae35) ^ Math.imul(c, 0x27d4eb2f);
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d);
  return Math.imul(h ^ (h >>> 15), 0x846ca68b) ^ (h >>> 16);
};
const seedOf = (text) => {
  let x = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) x = Math.imul(x ^ text.charCodeAt(i), 0x01000193);
  return x | 0;
};

export function tuftsFor(spec, chunk, { field, tier = 'mid', n = 33, touch = false }) {
  const row = tuftRow(spec);
  const radius = tuftRadius(tier, touch);
  const base = tuftBase(spec, tier, touch);
  if (!row || !base || !field) return new Float32Array(0);
  // (the drawn ground's grid: the finest leaf's, its vertices read as leafMesh reads them)
  const step = sizeAt(MAX_DEPTH) / (n - 1);
  const vertex = spec.round && field.tintAt ? (x, z) => (field.groundAt ? field.groundAt(x, z, step).h : field.heightAt(x, z)) : (x, z) => field.heightAt(x, z);
  const corners = new Map();
  const at = (gx, gz) => {
    const k = `${gx},${gz}`;
    if (!corners.has(k)) corners.set(k, vertex(gx * step, gz * step));
    return corners.get(k);
  };
  const drawn = (x, z) => {
    const gx = Math.floor(x / step), gz = Math.floor(z / step);
    const fu = x / step - gx, fv = z / step - gz;
    const a = at(gx, gz), b = at(gx + 1, gz), c = at(gx, gz + 1), d = at(gx + 1, gz + 1);
    if (fu + fv <= 1) return a + (b - a) * fu + (c - a) * fv;
    return d + (c - d) * (1 - fu) + (b - d) * (1 - fv);
  };
  const pois = spec.pois ?? [];
  const sea = spec.water ? spec.water.level + DRY : -Infinity;
  const world = seedOf(`${spec.id}|tufts`);
  const per = TUFT.chunk / TUFT.cell;
  const out = [];
  for (let j = 0; j < per; j++)
    for (let i = 0; i < per; i++) {
      const cx = chunk.ix * per + i, cz = chunk.iz * per + j;
      const rnd = seeded(mix(world, cx, cz));
      // (five draws a cell whatever is kept, so one dropped moves no other)
      const x = (cx + rnd()) * TUFT.cell, z = (cz + rnd()) * TUFT.cell;
      const yaw = rnd() * Math.PI * 2, r = rnd(), u = rnd();
      const appear = appearOf(u, base, radius);
      if (appear < 0) continue;
      if (pois.some((p) => Math.hypot(x - p.at[0], z - p.at[1]) < p.r + (p.edge ?? Math.max(8, p.r * 0.6)))) continue;
      const sx = (field.heightAt(x + 1, z) - field.heightAt(x - 1, z)) / 2, sz = (field.heightAt(x, z + 1) - field.heightAt(x, z - 1)) / 2;
      if (Math.hypot(sx, sz) > STEEP) continue;
      if (row.where && field.biomeAt) {
        const share = row.where[spec.biomes?.[field.biomeAt(x, z)]?.id] ?? 0;
        if (share < 1 && ((yaw / (Math.PI * 2)) * 7) % 1 >= share) continue;
      }
      const y = drawn(x, z);
      if (y < sea) continue;
      out.push(x, y, z, yaw, (0.6 + 0.6 * r * r) * (row.size ?? 1), Math.round(appear * 100) / 100);
    }
  return new Float32Array(out);
}
