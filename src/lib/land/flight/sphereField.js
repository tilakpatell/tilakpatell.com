// A round planet's ground, as functions of a direction on its unit sphere:
// its climate (colder toward the poles), the biomes that climate places,
// its height (Astra's shelves and folded ranges on generated worlds,
// ./characters.js on the original survey) and its places levelled in, as
// lib/land/flats.js levels the plane planets' POIs but measured along the
// sphere. The flight reads it through a chart (./sphere.js chartOf,
// ./field.js); the orbit map bakes it (./orbitMap.js). One field, both.
//
// A round spec: { id, seed: int32, type: family, biomes (roundBiomes),
//   character: { kind, sea, peaks, rough? (the hills' scale, 1 when left out), scale? (its shapes' size, 1) }, round: { radius: metres, at: dir },
//   climate?: { frequency, octaves, stretch, patch?: { size: metres, amount } } (CLIMATE_SPHERE when it has no stretch),
//   water: { kind, level, colour? } | null, pois: [{ id, name, kind, dir, at, r, edge }] }
//
// Pure: runs in Node and in a worker.
//
//   CLIMATE_SPHERE → the climate's noise; SLOPE_STEP → metres between slope samples
//   sphereField(spec) → { heightAt(dir), biomeAt(dir), climateAt(dir) → [t, m],
//     sample(dir, step = SLOPE_STEP, grain = 0) → { h, slope (1 − normal.y, read over ±step), biome, w, rock, sed },
//     groundAt(dir, grain = 0) → { h: heightAt(dir), w: the biomes' weights it was made with,
//       warm, moist: the climate behind those weights, both 0…1,
//       rock, sed: 0…1, the character's marks there (./characters.js), as a sampler `grain`
//       metres coarse keeps them } } (cached by spec)
//   SHORE, shoreOf(d) → a shore's height over the water, from the land's

import { FIB_512, ROLL, groundOf, markFade } from './characters.js';
import { seeded } from '../../seeded.js';
import { astraGroundOf } from './astraRelief.js';
import { noise3For } from './fnl.js';
import { weightsAt } from './biomes.js';
import { angleBetween, chartOf, unit } from './sphere.js';

export const CLIMATE_SPHERE = { frequency: 1.6, octaves: 3, stretch: 1.5 };
// (32 m: the slope a landing pad and an orbit texel see; at 8 m the ridges' finest creases
// alias into rock-coloured speckle across the map)
export const SLOPE_STEP = 32;
// metres of rolling hills a biome of roughness 1 wears
const HILLS = 60;
// Room to meet a surveyed landing pad from a different mountain height.
const APPROACH = 850;
// Raise the shelf around surveyed places on ocean worlds so a dry landing
// sits on an island with room for nearby landmarks.
const ISLAND = 2900;

const clamp01 = (v) => Math.min(1, Math.max(0, v));
const smoothstep = (a, b, x) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

// the range pressed into −200…1150, gently
const soft = (h) => {
  if (h > 900) return 900 + 250 * Math.tanh((h - 900) / 250);
  if (h < -150) return -150 - 50 * Math.tanh((-150 - h) / 50);
  return h;
};

// A shore, on a world with water: within SHORE metres of the water's level the land lies
// at a third of its slope, so a coast is a beach and shallows, not the hillside carrying
// on into the sea. d is metres over the water; what it answers rises with d, and is d
// from SHORE out.
export const SHORE = 36;
export const shoreOf = (d) => {
  const a = Math.abs(d);
  if (a >= SHORE) return d;
  const t = a / SHORE;
  return d * (0.3 + 0.7 * t * t * (3 - 2 * t));
};

const heaviest = (w) => {
  let best = 0;
  for (let i = 1; i < w.length; i++) if (w[i] > w[best]) best = i;
  return best;
};

// On worlds with no POI, chartedAt replaces the only copy of the original
// landing direction. Replay generated.js's candidate order from the seed
// so a change of chart can never move the home island. No new save field.
function landingOfSurvey(spec) {
  const survey = sphereField({ ...spec, astra: null });
  const rnd = seeded(spec.seed ^ 0x51ed2701);
  const u = rnd(), a = 2 * Math.PI * rnd(), b = 2 * Math.PI * rnd();
  const x = Math.sqrt(1 - u) * Math.sin(a), y = Math.sqrt(1 - u) * Math.cos(a);
  const z = Math.sqrt(u) * Math.sin(b), w = Math.sqrt(u) * Math.cos(b);
  const dirs = FIB_512.slice(0, 256);
  for (let i = dirs.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [dirs[i], dirs[j]] = [dirs[j], dirs[i]];
  }
  let first;
  for (const [i, j, k] of dirs) {
    const dir = unit([
      (1 - 2 * (y * y + z * z)) * i + 2 * (x * y - z * w) * j + 2 * (x * z + y * w) * k,
      2 * (x * y + z * w) * i + (1 - 2 * (x * x + z * z)) * j + 2 * (y * z - x * w) * k,
      2 * (x * z - y * w) * i + 2 * (y * z + x * w) * j + (1 - 2 * (x * x + y * y)) * k,
    ]);
    first ??= dir;
    const { h, slope } = survey.sample(dir);
    if (h > (spec.water?.level ?? -Infinity) + 4 && slope < 0.12) return dir;
  }
  return first;
}

function build(spec) {
  const { seed, biomes, character } = spec;
  const rough = character.rough ?? 1;
  const R = spec.round.radius;
  const climate = { ...CLIMATE_SPHERE, ...(spec.climate?.stretch ? spec.climate : {}) };
  const nt = noise3For(seed, { frequency: climate.frequency, octaves: climate.octaves });
  const nm = noise3For(seed + 1, { frequency: climate.frequency, octaves: climate.octaves });
  const stretch = (n) => clamp01(0.5 + n * 0.5 * climate.stretch);
  // (a planet's own patchwork, where its spec asks for one: the climate stirred at `patch.size`
  // metres by `patch.amount`, so its biomes break up within a few kilometres, not only across
  // hundreds; ./biomeSets.js gives a generated planet its own)
  const patch = climate.patch?.amount > 0 ? climate.patch : null;
  const pt = patch && noise3For(seed + 11, { frequency: 1 / patch.size, octaves: 3 });
  const pm = patch && noise3For(seed + 12, { frequency: 1 / patch.size, octaves: 3 });
  const climateAt = patch
    ? ([x, y, z]) => {
        const [X, Y, Z] = [x * R, y * R, z * R];
        return [clamp01(0.55 * (1 - Math.abs(y)) + 0.45 * stretch(nt(x, y, z)) + patch.amount * pt(X, Y, Z)), clamp01(stretch(nm(x, y, z)) + patch.amount * pm(X, Y, Z))];
      }
    : ([x, y, z]) => [clamp01(0.55 * (1 - Math.abs(y)) + 0.45 * stretch(nt(x, y, z))), stretch(nm(x, y, z))];

  const ground = groundOf({ ...character, wet: Boolean(spec.water) }, seed + 3, R);
  // (rounder than they were, four octaves at 850 m: the character's own layer carries the
  // close relief now, and each kind keeps only its share of the hills, ROLL)
  const hills = noise3For(seed + 5, { frequency: 1 / 850, octaves: 4 });
  const detail = noise3For(seed + 6, { frequency: 1 / 70, octaves: 3 });
  const roll = HILLS * rough * (ROLL[character.kind] ?? 1);
  const sea = spec.water ? spec.water.level : null;
  // generated.js surveys the bare spec before assigning its palette and
  // places. Preserve that survey and every pad's original centre height.
  const terrain = spec.astra && spec.palette ? astraGroundOf(spec, SHORE) : null;
  const islandRadius2 = terrain && spec.water ? (ISLAND / R) ** 2 : 0;
  const weightsOf = (dir) => weightsAt(biomes, ...climateAt(dir));
  // the land at dir before its places, and into `g` what it was made of (its rock and silt)
  const rawWith = (dir, w, g = null) => {
    const [x, y, z] = [dir[0] * R, dir[1] * R, dir[2] * R];
    const hl = (hills(x, y, z) * 0.5 + 0.5) * roll;
    const land = ground(dir);
    let h = land.h + detail(x, y, z) * 3;
    for (let i = 0; i < w.length; i++) if (w[i] > 0) h += w[i] * (biomes[i].base + biomes[i].rough * hl);
    if (g) {
      g.rock = land.rock;
      g.sed = land.sed;
    }
    return sea === null ? h : sea + shoreOf(h - sea);
  };
  const raw = (dir) => rawWith(dir, weightsOf(dir));

  const pads = (spec.pois ?? []).map((p) => {
    const edge = p.edge ?? Math.max(8, p.r * 0.6);
    const reach = (p.r + edge + (terrain ? APPROACH : 0)) / R;
    return { dir: p.dir, r: p.r, edge, reach, h: raw(p.dir) };
  });
  if (terrain && !pads.length && spec.buildable === false) {
    // Keep the unmarked landing's original slope and ground cover too.
    pads.push({ dir: landingOfSurvey(spec), r: 0, edge: 0, reach: APPROACH / R });
  }
  // the land at dir, the places levelled in (a place's ground is its own: no rock, no silt)
  const levelled = (dir, w, g = null) => {
    let strength = terrain ? 1 : 0;
    let island = 0;
    let pad = null, distance = 0;
    for (const p of pads) {
      // (a cheap test first: the chord is shorter than the arc)
      const dx = dir[0] - p.dir[0], dy = dir[1] - p.dir[1], dz = dir[2] - p.dir[2];
      const chord2 = dx * dx + dy * dy + dz * dz;
      if (chord2 < islandRadius2) island = Math.max(island, 1 - chord2 / islandRadius2);
      if (chord2 >= p.reach * p.reach * 1.0001) continue;
      const d = angleBetween(dir, p.dir) * R;
      if (terrain) strength = Math.min(strength, smoothstep(p.r + p.edge, p.r + p.edge + APPROACH, d));
      if (d < p.r + p.edge) {
        pad = p;
        distance = d;
      }
    }
    // The survey is sampled only on the approach to a saved place, never
    // under the rest of the generated planet.
    let h = 0;
    if (strength > 0) {
      h = terrain(dir, w, g, island * island);
      if (sea !== null) h = sea + shoreOf(h - sea);
      if (strength === 1) return soft(h);
    }
    const rock = g?.rock, sed = g?.sed;
    const old = rawWith(dir, w, g);
    h = old + strength * (h - old);
    if (g && strength > 0) {
      g.rock += strength * (rock - g.rock);
      g.sed += strength * (sed - g.sed);
    }
    if (pad) {
      const k = 1 - smoothstep(pad.r, pad.r + pad.edge, distance);
      h += (pad.h - h) * k;
      if (g) {
        g.rock *= 1 - k;
        g.sed *= 1 - k;
      }
    }
    return soft(h);
  };
  const heightAt = (dir) => levelled(dir, weightsOf(dir));
  // (the height, its weights and its marks from one read of the climate and the land: a leaf's
  // vertex and an orbit texel want them all, ./biomeTint.js)
  // (grain: metres between the asker's samples, 0 for the land itself; coarser than a mark is
  // wide, the mark fades, ./characters.js's markFade)
  const groundAt = (dir, grain = 0) => {
    const [warm, moist] = climateAt(dir);
    const g = { h: 0, w: weightsAt(biomes, warm, moist), rock: 0, sed: 0, warm, moist };
    g.h = levelled(dir, g.w, g);
    if (grain > 0) {
      // (a planet whose shapes stand wider has its marks wider too: ./characters.js's scale)
      const keep = markFade(character.kind, grain / (character.scale ?? 1));
      g.rock *= keep;
      g.sed *= keep;
    }
    return g;
  };
  const biomeAt = (dir) => heaviest(weightsAt(biomes, ...climateAt(dir)));
  // (step: metres between the slope's samples; an orbit texel reads its slope across itself)
  const sample = (dir, step = SLOPE_STEP, grain = 0) => {
    const g = groundAt(dir, grain);
    const h = g.h;
    const c = chartOf(dir, R);
    const s = step;
    const gx = (heightAt(c.toDir(s, 0)) - heightAt(c.toDir(-s, 0))) / (2 * s);
    const gz = (heightAt(c.toDir(0, s)) - heightAt(c.toDir(0, -s))) / (2 * s);
    return { h, slope: 1 - 1 / Math.hypot(1, gx, gz), biome: heaviest(g.w), w: g.w, rock: g.rock, sed: g.sed };
  };
  return { heightAt, biomeAt, climateAt, sample, groundAt };
}

const fields = new WeakMap();
export function sphereField(spec) {
  let f = fields.get(spec);
  if (!f) fields.set(spec, (f = build(spec)));
  return f;
}
