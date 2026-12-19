// A generated planet's or moon's spec, including the roster's thirteen.
// It is the roster's shape (the same seventeen fields and the same extras),
// filled from the planet's own variety (./variety.js): a round ground on its
// sphere (./sphereField.js) for a rocky, icy, desert, forest, lava or ocean
// world, flown through a chart round its landing spot, its biomes and climate
// its own (./biomeSets.js); a plane cloud deck,
// recoloured, for a gas giant. Its places stand on dry, gentle land, apart;
// the chart starts at the first.
//
// Pure: runs in Node and in a worker; a spec is plain data.
//
//   groundRadius(row) → metres: 15 to 60 km from the universe radius (a moon's 15)
//   POI_NAMES[kind] → what a place is called
//   generatedSpecOf(row, family) → spec (planetSpec.js's shape, buildable false)
//   chartedAt(spec, dir) → the same spec charted round dir (its POIs' `at` again; a hosted spec's places
//     moved round it: ./hosted.js's placedRound)
//   deckOf(row, variety) → a giant's variety with its deck's colours its look's bands (and its clouds)

import { fold } from './fnl.js';
import { seeded } from '../../seeded.js';
import { FIB_512 } from './characters.js';
import { CLIMATE_SPHERE, sphereField } from './sphereField.js';
import { angleBetween, chartOf, unit } from './sphere.js';
import { biomeSetOf, settleLeans } from './biomeSets.js';
import { COVER_PER_KM2, coverOf } from './landmarkTables.js';
import { varietyOf } from './variety.js';
import { planetLook } from '../../space/planetLook.js';
import { astraOf } from '../../space/astra.js';
import { placedRound } from './hosted.js';
import { PLANE_CLIMATE, TYPE_BIOMES, TYPE_LOOK, expand, roundBiomes } from './planetTables.js';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

export const groundRadius = (row) =>
  Number.isFinite(row?.radius) && !row.parent ? 15000 + 45000 * clamp((row.radius - 18) / 52, 0, 1) : 15000;

export const POI_NAMES = { ruins: 'Ruins', wreck: 'A crashed ship', outpost: 'An outpost', monolith: 'A monolith', signal: 'A signal' };

const between = (rnd, [a, b]) => a + rnd() * (b - a);
const cm = (v) => Math.round(v * 100) / 100 + 0;

// a seeded rotation (a random unit quaternion) of the first 256 Fibonacci directions, in a seeded order
function candidatesOf(seed) {
  const rnd = seeded(seed ^ 0x51ed2701);
  const [u1, u2, u3] = [rnd(), rnd(), rnd()];
  const q = [Math.sqrt(1 - u1) * Math.sin(2 * Math.PI * u2), Math.sqrt(1 - u1) * Math.cos(2 * Math.PI * u2), Math.sqrt(u1) * Math.sin(2 * Math.PI * u3), Math.sqrt(u1) * Math.cos(2 * Math.PI * u3)];
  const [x, y, z, w] = q;
  const turn = ([a, b, c]) =>
    unit([
      (1 - 2 * (y * y + z * z)) * a + 2 * (x * y - z * w) * b + 2 * (x * z + y * w) * c,
      2 * (x * y + z * w) * a + (1 - 2 * (x * x + z * z)) * b + 2 * (y * z - x * w) * c,
      2 * (x * z - y * w) * a + 2 * (y * z + x * w) * b + (1 - 2 * (x * x + y * y)) * c,
    ]);
  const dirs = FIB_512.slice(0, 256).map(turn);
  for (let i = dirs.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [dirs[i], dirs[j]] = [dirs[j], dirs[i]];
  }
  return { dirs, rnd };
}

function placesOf(spec0, kinds) {
  const f = sphereField(spec0);
  const sea = spec0.water ? spec0.water.level : -Infinity;
  const { dirs, rnd } = candidatesOf(spec0.seed);
  const gentle = new Map();
  const ok = (d) => {
    if (!gentle.has(d)) {
      const s = f.sample(d);
      gentle.set(d, s.h > sea + 4 && s.slope < 0.12);
    }
    return gentle.get(d);
  };
  const pois = [];
  for (const kind of kinds) {
    const dir = dirs.find((d) => ok(d) && pois.every((p) => angleBetween(d, p.dir) >= 0.3));
    if (!dir) continue;
    pois.push({ id: `poi-${pois.length}`, name: POI_NAMES[kind], kind, dir, r: Math.round(between(rnd, [60, 140])), edge: Math.round(between(rnd, [80, 120])) });
  }
  const at = pois[0]?.dir ?? dirs.find(ok) ?? dirs[0];
  return { pois, at };
}

const charted = (pois, chart) => pois.map((p) => ({ ...p, at: chart.toChart(p.dir).map(cm) }));

// an exotic's growth takes the place of the template's row of its kind and depth: the ground
// seeds a row's places by kind and depth, so a second row beside it would stand on the first's
// (found on claude/trusting-sagan-tda0fm). A giant's cloud deck stands nothing new.
// A generated forest's trees keep to its wooded biomes (./biomeSets.js's ids) and stand one in
// eight elsewhere, so it is groves and open country, not one even scatter; where its biomes are
// all wooded or all open, they stand anywhere. Its ground cover, where it has one
// (./landmarkTables.js's coverOf), stands in the debris' row, as thick as its flora, off bare
// ground. A row's `where` is each biome's share of it (./leafMesh.js).
export const WOODED = ['woods', 'redwoods', 'jungle', 'shadow', 'swamp', 'rivers', 'highlands', 'lakes', 'range'];
export const OPEN_TREES = 0.12;
export const BARE = ['desert', 'dunesea', 'chott', 'glass', 'ash', 'deep', 'reef', 'shoals', 'whitesands', 'drifts', 'salt'];
function clutterOf(family, v, biomes = []) {
  const d = v.flora?.density ?? 1;
  const rows = TYPE_LOOK[family].clutter.map((c) => (c.kind === 'trunk' || c.kind === 'spire' ? { ...c, perKm2: Math.round(c.perKm2 * d * 10) / 10 } : { ...c }));
  if (family === 'gas' || family === 'ringed') return rows;
  const ids = biomes.map((b) => b.id);
  const woods = ids.filter((id) => WOODED.includes(id));
  // (open country keeps a tree in eight: a savannah's lone trees, not a bare plain)
  const share = (keep, other) => Object.fromEntries(ids.map((id) => [id, keep(id) ? 1 : other]));
  for (const r of rows) if (r.kind === 'trunk' && woods.length && woods.length < ids.length) r.where = share((id) => WOODED.includes(id), OPEN_TREES);
  const low = coverOf({ flora: v.flora, type: family, weather: v.weather });
  const debris = rows.find((r) => r.kind === 'debris');
  if (low && debris) {
    debris.perKm2 = Math.round(COVER_PER_KM2[v.flora.family] * d);
    debris.dry = true;
    const open = ids.filter((id) => !BARE.includes(id));
    if (open.length && open.length < ids.length) debris.where = share((id) => !BARE.includes(id), 0);
  }
  const put = (row) => {
    const i = rows.findIndex((c) => c.kind === row.kind && (c.depth ?? 0) === (row.depth ?? 0));
    if (i >= 0) rows[i] = { ...rows[i], ...row };
    else rows.push(row);
  };
  if (v.exotic === 'crystal') put({ kind: 'crystal', perKm2: 25, depth: 5 });
  if ((v.exotic === 'glowing' || v.exotic === 'floating') && !rows.some((c) => c.kind === 'trunk')) put({ kind: 'trunk', perKm2: 14, depth: 5 });
  if (v.exotic === 'spires') put({ kind: 'spire', perKm2: 30, depth: 5, size: 1.4 });
  return rows;
}

// A sparse survey keeps colour selection cheap even on worlds with
// detailed ridges. Every fourth direction still spans both hemispheres.
const PALETTE_DIRS = FIB_512.filter((_, i) => i % 4 === 2);

// the colour band over the land's own heights (its tenth to its ninetieth part), so lowland and
// highland read apart from orbit; rock where it is steep, from a per-planet threshold
function groundLookOf(family, v, water, field = null, seed = 0) {
  const g = TYPE_LOOK[family].ground;
  // (an ocean's accent is its sea, a lava world's its glow: painted as the ground's accent
  // patches they'd be puddles on the beach and embers on the rock, so those keep the template's;
  // found on claude/trusting-sagan-tda0fm)
  const keepAccent = family === 'ocean' || family === 'lava';
  const palette = { ...g.palette, low: v.palette.low, high: v.palette.high, rock: v.palette.rock, accent: keepAccent ? g.palette.accent : v.palette.accent, deep: v.palette.deep };
  if (v.character && field) {
    const hs = PALETTE_DIRS.map((d) => field.heightAt(d)).filter((h) => !water || h >= water.level).sort((a, b) => a - b);
    const q = (t) => (hs.length ? hs[Math.min(hs.length - 1, Math.floor(t * hs.length))] : 0);
    palette.hLow = Math.round(Math.max(q(0.1), (water?.level ?? -Infinity) + 2));
    palette.hHigh = Math.round(Math.max(palette.hLow + 40, q(0.9)));
    // (a slope of 45° to 55°: the character's own marks paint its cliffs, ./biomeTint.js's paintOf;
    // this is the bare flank of a range close up, where the mesh is fine enough to say)
    palette.rockAt = Math.round(between(seeded(seed ^ 0x2545f491), [0.3, 0.42]) * 100) / 100;
  }
  if (palette.wet) palette.wet = { ...palette.wet, level: water?.level ?? palette.wet.level };
  return { ...g, palette };
}

// A giant's deck in the colours its look wears from space (lib/space/planetLook.js's bands, its
// colour family: GIANT_FAMILIES), so the methane-blue giant seen from orbit is methane blue under
// the ship: its low and high the bands' first and its pale, its rock and deep its dark, its accent
// its fifth, and the clouds over the deck its pale. The variety it was made from, those colours
// put in, for the deck's look (groundLookOf) and its sky; a giant's variety, its id and the rest
// stand as they were.
const hexRgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const mixHex = (a, b, t) => `#${hexRgb(a).map((v, i) => Math.round(v + (hexRgb(b)[i] - v) * t).toString(16).padStart(2, '0')).join('')}`;
export function deckOf(row, v) {
  // (the row as the universe draws it: every field it has, a rogue's `rogue` among them)
  const { pal } = planetLook({ ...row, id: String(row.id).toLowerCase(), seed: String(row.seed), moons: row.moons ?? 0, rings: Boolean(row.rings) });
  // (its sky the family's too: near the horizon its pale band in the haze, overhead its third darkened)
  const skyLow = mixHex(pal.band2, '#ffffff', 0.45);
  const skyHigh = mixHex(pal.band3, '#000000', 0.25);
  const palette = { ...v.palette, low: pal.band1, high: pal.band2, rock: pal.band4, accent: pal.band5, deep: pal.band4, skyLow, skyHigh };
  return { ...v, palette, sky: { ...v.sky, low: skyLow, high: skyHigh, cloudColour: pal.band2 } };
}

export function generatedSpecOf(row, family) {
  const v = varietyOf(row);
  const seed = fold(BigInt(row.seed));
  const moon = String(row.id).split(':').length === 5;
  const fog = { near: Math.round(1500 - 900 * v.sky.haze), far: Math.round(21000 - 9000 * v.sky.haze) };
  const extra = { kind: moon ? 'moon' : 'planet', parent: row.parent ?? null, buildable: false };
  const varied = { character: v.character, sky: v.sky, weather: v.weather, flora: v.flora, fauna: v.fauna, exotic: v.exotic, settled: v.settled };
  // Derive the optics from the original row, including its full seed and
  // subtype. The local chart's much smaller radius is for flying only.
  const common = { id: row.id, name: row.name, seed, type: family, astra: astraOf(row) };
  if (!v.character) {
    // a gas giant: a plane cloud deck as it always was, in the colours its look wears from space
    const d = deckOf(row, v);
    return {
      ...common,
      climate: PLANE_CLIMATE,
      biomes: expand(TYPE_BIOMES[family], seed),
      pois: [],
      pits: [],
      palette: d.palette,
      clutter: clutterOf(family, d),
      step: 0,
      soft: true,
      ground: groundLookOf(family, d, null),
      water: null,
      fog,
      landmarks: [],
      hero: null,
      night: null,
      suns: null, // (a hand-made galaxy world's own suns; a generated one's sky keeps its own sun)
      ...extra,
      round: null,
      ...varied,
      sky: d.sky,
    };
  }
  // (a sea of its own, lib/space/variety.js's `sea`: its colour, glint, clarity and chop, read by expanse/flight/water.js)
  const water = v.water && { kind: v.water.kind, level: 0, ...(v.water.colour ? { colour: v.water.colour } : {}), ...(v.sea ? { shallow: v.sea.shallow, deep: v.sea.deep, rough: v.sea.rough, clear: v.sea.clear, chop: v.sea.chop } : {}) };
  const radius = groundRadius(row);
  // (its own biomes and climate, ./biomeSets.js; a family with no pool keeps its template's)
  const set = biomeSetOf(family, seed);
  const climate = set?.climate ?? CLIMATE_SPHERE;
  const biomes = set?.biomes ?? roundBiomes(family);
  const spec0 = { ...common, climate, biomes, pois: [], character: v.character, round: { radius, at: [0, 1, 0] }, water };
  const { pois, at } = placesOf(spec0, v.poiKinds);
  // Keep the surveyed landing positions, then measure the colours against
  // the actual Astra terrain, including its raised islands and level pads.
  const field = sphereField({ ...spec0, ...extra, palette: v.palette, pois, round: { radius, at } });
  const ground = groundLookOf(family, v, water, field, seed);
  // (each biome's lean pushed clear of the world's ground, now its palette is known)
  const leaned = set ? settleLeans(biomes, ground.palette) : biomes;
  return {
    ...common,
    climate,
    biomes: leaned,
    pois: charted(pois, chartOf(at, radius)),
    pits: [],
    palette: v.palette,
    clutter: clutterOf(family, v, biomes),
    step: 0,
    soft: false,
    ground,
    water,
    fog,
    landmarks: [],
    hero: null,
    night: null,
    suns: null,
    ...extra,
    round: { radius, at },
    ...varied,
  };
}

export function chartedAt(spec, dir) {
  if (!spec?.round) return spec;
  // (a hosted planet's places travel with its spot, as far off as they were: ./hosted.js)
  if (spec.hosted) return placedRound(spec, dir);
  const at = unit(dir);
  return { ...spec, round: { ...spec.round, at }, pois: charted(spec.pois, chartOf(at, spec.round.radius)) };
}
