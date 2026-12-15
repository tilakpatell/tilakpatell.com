// A generated planet's or moon's spec, made from Astra's world alone
// (../../space/world.js): the generated worlds are Astra's (the owner,
// 2026-12-15: "replace tilakpatells logic for astra for world generation
// completely"). Nothing here comes from the site's own generator: what the
// world is (its kind, size, air, sea, climate, colour, life, name) is the
// world Astra makes at the address, and its ground is Astra's height
// (./hosted.js). It keeps the roster's shape (planetSpec.js's), so the
// flight, the map, its life and its happenings read it as they read any
// planet's; Astra draws it (expanse/flight/hosted/).
//
// A world with a ground (rock, wet, dry, ice) is hosted: charted round dry
// land near its first place, its places gentle ground a few kilometres
// round. A giant is its cloud deck in Astra's colour until Astra's giant is
// hosted from orbit.
//
// Pure: runs in Node and in a worker.
//
//   familyOf(world) → the site's family name for Astra's kind ('rock', 'forest', 'ocean', 'desert', 'lava',
//     'ice', 'gas')
//   profileOf(world) → Astra's numbers as the site's profile names them (lib/space/astra.js's shape)
//   coloursOf(world) → { palette, sky }: the colours the site's things are lit and keyed in (Astra's tint, its air)
//   PLACES → the places a world may have, and their names
//   dayside(world) → where a visit comes down so that it has a day (the equator; 40° off the star on a locked
//     world)
//   astraSpecOf(id, { id: siteId }) → the spec for an Astra world (or an old generated id), or null

import { landsOn, worldOf } from '../../space/world.js';
import { DRY, dryLandNear, hostedOf, placedRound } from './hosted.js';
import { frame } from '../../../astra/catalog.js';
import { updateGenerated } from '../../../astra/generate.js';
import { Vector3 } from 'three';

export const PLACES = Object.freeze({ ruins: 'Ruins', wreck: 'A crashed ship', outpost: 'An outpost', monolith: 'A monolith', signal: 'A signal' });

export function familyOf(o) {
  if (o.k === 3 || o.k === 4) return 'gas';
  if (o.k === 6) return 'ice';
  if (o.k === 1) return (o.ocean ?? 0) > 0.8 ? 'ocean' : 'forest';
  if (o.k === 2) return (o.eq || o.temp || 0) > 1100 ? 'lava' : 'desert';
  return 'rock';
}

const WORLD = ['regime', 'condensate', 'haze', 'column', 'jet', 'stellarLock', 'redistribution', 'storage', 'molarMass'];
const OWN = ['seed', 'k', 'density', 'escape', 'locked', 'spin', 'tilt', 'flux', 'eq', 'internalHeat', 'tidalHeating', 'greenhouse', 'temp', 'pressure', 'albedo', 'geology', 'composition', 'chemistry', 'ocean', 'ice', 'air', 'ray', 'cloud', 'tint', 'scaleHeight', 'atmosphericDensity'];
export function profileOf(o) {
  const p = { radiusKm: o.r, gravity: o.g, massEarth: o.m, age: o.star?.age ?? o.age ?? 0 };
  for (const k of OWN) if (o[k] !== undefined) p[k] = Array.isArray(o[k]) ? [...o[k]] : o[k];
  for (const k of WORLD) if (o.world?.[k] !== undefined) p[k] = o.world[k];
  return p;
}

const hex = (n) => `#${Math.round(Math.max(0, Math.min(0xffffff, n))).toString(16).padStart(6, '0')}`;
const rgbOf = (n) => [(n >> 16) & 255, (n >> 8) & 255, n & 255];
const mix = (a, b, t) => hex(rgbOf(a).reduce((s, v, i) => s * 256 + Math.round(v + (rgbOf(b)[i] - v) * t), 0));
export function coloursOf(o) {
  const tint = Number.isFinite(o.tint) ? o.tint : 0x8a8580;
  // (the sky's colour from the air's own Rayleigh depths: the deepest band is the one scattered most)
  const ray = Array.isArray(o.ray) && o.ray.some((v) => v > 0) ? o.ray : [0, 0, 0];
  const most = Math.max(...ray, 1e-9);
  const sky = ray.reduce((s, v) => s * 256 + Math.round(255 * (0.35 + 0.65 * (v / most))), 0);
  const airless = !o.air;
  const skyHigh = airless ? '#000000' : mix(sky, 0x000000, 0.35);
  const skyLow = airless ? '#000000' : mix(sky, 0xffffff, 0.45);
  const palette = { low: mix(tint, 0x000000, 0.35), high: hex(tint), rock: mix(tint, 0x404040, 0.5), accent: mix(tint, 0xffffff, 0.3), deep: mix(tint, 0x000000, 0.6), skyLow, skyHigh };
  return { palette, sky: { low: skyLow, high: skyHigh, haze: Math.min(1, o.world?.haze ?? 0), clouds: o.cloud ?? 0, cloudColour: '#f2f4f6', rings: Boolean(o.rings), moons: o.moons?.length ?? 0 } };
}

// (a world's places: two to four, by its own seed, set out at three to seven kilometres round the spot)
function placesOf(o) {
  const kinds = Object.keys(PLACES);
  let s = Math.floor(Math.abs(o.seed * 1000)) >>> 0 || 1;
  const rnd = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
  const n = 2 + Math.floor(rnd() * 3);
  const out = [];
  for (let i = 0; i < n; i++) {
    const a = rnd() * Math.PI * 2, d = 3000 + rnd() * 4000;
    const kind = kinds[Math.floor(rnd() * kinds.length)];
    out.push({ id: `poi-${i}`, name: PLACES[kind], kind, off: [Math.round(Math.cos(a) * d), Math.round(Math.sin(a) * d)], r: Math.round(60 + rnd() * 80), edge: Math.round(80 + rnd() * 40) });
  }
  return out;
}

// Where a visit comes down so that it has a day: on a world that turns, the equator of Astra's body frame
// (whose y is the pole), which every turn brings into the light where a spot nearer a pole may stay in
// polar night on a tilted world; on a world locked to its star, 40° from the point under the star, where the
// sun stands high for good. → a unit direction in the body frame
export function dayside(o) {
  if (!o.locked) return [Math.SQRT1_2, 0, Math.SQRT1_2];
  updateGenerated(o.star || o, 0);
  const toward = o.localPos.clone().normalize().negate().applyMatrix3(frame(o, 0).transpose());
  const across = new Vector3(0, 1, 0).cross(toward);
  if (across.lengthSq() < 1e-9) across.set(1, 0, 0);
  across.normalize();
  const c = Math.cos((40 * Math.PI) / 180), s = Math.sin((40 * Math.PI) / 180);
  return toward.multiplyScalar(c).addScaledVector(across, s).normalize().toArray();
}

export function astraSpecOf(id, { id: siteId = id } = {}) {
  // (the world itself, an old id's index wrapped onto what Astra holds: its own address is the spec's)
  const o = worldOf(id);
  if (!o) return null;
  const address = o.id;
  const family = familyOf(o);
  const { palette, sky } = coloursOf(o);
  const wet = o.k === 1 || (o.ocean ?? 0) > 0;
  const life = (o.habitability ?? 0) > 0.05;
  const common = {
    id: siteId,
    address,
    name: o.name,
    seed: o.seed,
    type: family,
    astra: profileOf(o),
    climate: null,
    biomes: [],
    pits: [],
    palette,
    clutter: [],
    step: 0,
    landmarks: [],
    hero: null,
    suns: null,
    kind: o.primary ? 'moon' : 'planet',
    parent: o.primary?.id ?? null,
    buildable: false,
    character: { kind: 'astra', geology: o.geology ?? null, sea: o.ocean ?? 0 },
    sky,
    weather: { kind: (o.cloud ?? 0) < 0.2 ? 'clear' : (o.temp ?? 0) < 268 ? 'snow' : 'rain', amount: o.cloud ?? 0 },
    flora: life ? { family: wet ? 'forest' : 'scrub', density: o.habitability * 1.5, pick: (o.seed % 1) || 0.5 } : null,
    fauna: life ? { density: o.habitability, plans: [{ body: 'beast', role: 'herd', tint: palette.accent, group: [3, 7] }] } : null,
    exotic: null,
    settled: false,
    fog: { near: Math.round(1500 - 900 * sky.haze), far: Math.round(21000 - 9000 * sky.haze) },
    ground: { palette },
  };
  if (!landsOn(o)) return { ...common, pois: [], soft: true, water: null, round: null };
  const hosted = hostedOf(common.astra);
  // (round dry land near where the day comes, the same every visit; a world with none keeps the spot)
  const day = dayside(o);
  const at = dryLandNear(hosted, day, DRY) ?? day;
  const water = wet ? { kind: 'sea', level: 0, colour: palette.deep } : null;
  return placedRound({ ...common, hosted, water, soft: false, pois: placesOf(o), round: { radius: o.r * 1000, at } }, at);
}
