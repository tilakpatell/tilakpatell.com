// A generated world's tufts: its ground cover thick round the eye, a meadow,
// a fern floor or a grassy coast where the sparse cover (the `dry` debris row,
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
//   grassBase(spec, tier) → 0…1, share of cells with a root at the eye
//   tuftBase(spec, tier, touch) → 0…1, the share allowed to grow larger plants
//   tuftKindOn(coverName, tier, touch) → whether that kind is tufted there (TUFT_WHERE)
//   tuftRow(spec) → the cover's row (debris, `dry`) | null
//   tuftsFor(spec, chunk { ix, iz }, { field, tier, n, touch }) → Float32Array
//     rows [x, y, z, yaw, scale, appear] each (world metres; scale times the row's size)
//   appearOf(u, base, radius) → metres (-1: never); fadeOf(d, appear) → 0…1

import { seeded } from '../../seeded.js';
import { DENSITY } from './leafMesh.js';
import { coverWeight, tuftRow } from './growth.js';
import { coverOf } from './landmarkTables.js';
import { MAX_DEPTH, sizeAt } from './quadtree.js';

export { TUFT_COVERS, tuftRow } from './growth.js';

export const TUFT = { cell: 3, chunk: 30, near: 25, keepFar: 0.25, fade: 9 };
// (Mid's and a touch screen's are lighter: 0.4 as thick, to 20 m, the full model to 10 m, within a
// software frame's budget; High's and Ultra's the whole field)
const LIGHT = 0.4;
// How much of a family's ground can be tufted before local soil and density.
export const TUFT_FAMILY = { forest: 1, temperate: 1, ocean: 0.8 };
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

// (where each kind is tufted, by its name's head: a fern or a plant on every tier but Low; clover on High
// and Ultra only, its small sprigs too thin to read at Mid's density and its frame's tail over budget there)
export const TUFT_WHERE = { Plant: 'all', Fern: 'all', Grass: 'all', Clover: 'whole' };
export const tuftKindOn = (name, tier, touch = false) => {
  const where = TUFT_WHERE[String(name).split('_')[0]];
  return tier !== 'low' && (where === 'all' || (where === 'whole' && whole(tier, touch)));
};

export function tuftBase(spec, tier, touch = false) {
  if (!tuftRadius(tier, touch) || !tuftRow(spec) || !tuftKindOn(coverOf(spec)?.name, tier, touch)) return 0;
  const family = TUFT_FAMILY[spec.flora?.family] ?? 0;
  const base = family * Math.min(1, spec.flora?.density ?? 1) * (DENSITY[tier] ?? DENSITY.mid) * (whole(tier, touch) ? 1 : LIGHT) * (touch ? 0.5 : 1);
  return Math.round(base * 1000) / 1000;
}

// Low draws no blades. Other devices keep the same roots and reduce
// geometry per root and range instead of punching holes in the meadow.
export const grassBase = (spec, tier) => tier === 'low' ? 0 : tuftBase(spec, 'high');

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

// Shared with astraStone's ground in chart metres. The two bent waves
// repeat across the chart's 32768 m origin wrap. Their phase belongs to
// the planet, independent of chunk boundaries and the current weather.
function growthAt(x, z, salt, soil) {
  const u = 2 * Math.PI * ((5 * x + 3 * z) / 128 + salt);
  const v = 2 * Math.PI * ((-3 * x + 7 * z) / 256 + 1.7 * salt);
  const wave = 0.58 * Math.sin(u + 1.15 * Math.sin(v)) + 0.42 * Math.cos(v + 0.53 * Math.sin(u));
  return Math.max(0.12, Math.min(1, 0.87 + 0.32 * wave + soil));
}

export function tuftsFor(spec, chunk, { field, tier = 'mid', n = 33, touch = false }) {
  const row = tuftRow(spec);
  const radius = tuftRadius(tier, touch);
  const base = grassBase(spec, tier);
  if (!row || !base || !field) return new Float32Array(0);
  // (the drawn ground's grid: the finest leaf's, its vertices read as leafMesh reads them)
  const step = sizeAt(MAX_DEPTH) / (n - 1);
  const salt = (spec.astra?.seed ?? 0) % 251;
  const climate = new Uint8Array(4);
  const corners = new Map();
  const at = (gx, gz) => {
    const k = `${gx},${gz}`;
    if (!corners.has(k)) {
      const x = gx * step, z = gz * step;
      const g = field.groundAt?.(x, z, step, climate, 0);
      // The renderer interpolates these same moisture and rock bytes.
      const soil = g ? 0.25 * (climate[1] / 255 - 0.4) - 0.5 * climate[2] / 255 : 0;
      corners.set(k, { h: g?.h ?? field.heightAt(x, z), soil });
    }
    return corners.get(k);
  };
  const drawn = (x, z) => {
    const gx = Math.floor(x / step), gz = Math.floor(z / step);
    const fu = x / step - gx, fv = z / step - gz;
    const far = fu + fv > 1;
    const a = far ? at(gx + 1, gz + 1) : at(gx, gz);
    const b = at(gx + 1, gz), c = at(gx, gz + 1);
    const u = far ? 1 - fv : fu, v = far ? 1 - fu : fv;
    return {
      y: a.h + (b.h - a.h) * u + (c.h - a.h) * v,
      soil: a.soil + (b.soil - a.soil) * u + (c.soil - a.soil) * v,
      slope: Math.hypot(b.h - a.h, c.h - a.h) / step,
    };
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
      // Keep the surveyed pad clear. Its sloping approach can grow grass.
      if (u >= base || pois.some((p) => Math.hypot(x - p.at[0], z - p.at[1]) < p.r)) continue;
      const { y, soil, slope } = drawn(x, z);
      if (y < sea || slope > STEEP) continue;
      const growth = growthAt(x, z, salt, soil);
      const appear = appearOf(u, base * growth, radius);
      if (appear < 0) continue;
      if (field.biomeAt) {
        const share = coverWeight(row, spec.biomes?.[field.biomeAt(x, z)]?.id);
        if (share < 1 && ((yaw / (Math.PI * 2)) * 7) % 1 >= share) continue;
      }
      const sx = (field.heightAt(x + 1, z) - field.heightAt(x - 1, z)) / 2, sz = (field.heightAt(x, z + 1) - field.heightAt(x, z - 1)) / 2;
      if (Math.hypot(sx, sz) > STEEP) continue;
      out.push(x, y, z, yaw, (0.6 + 0.6 * r * r) * (0.68 + 0.32 * growth) * (row.size ?? 1), Math.round(appear * 100) / 100);
    }
  return new Float32Array(out);
}
