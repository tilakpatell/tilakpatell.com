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
//   astraSpecOf(id, { id: siteId }) → the spec for an Astra world (or an old generated id), or null
//   MORNING_UP → the star's height over the ground a visit comes down at (hosted/frame.js's MORNING)
//   litStartOf(world, dir) → where a direct route's spot is looked for: `dir`, or on a world turned to its star
//     (its day as long as its year, one face always toward it) the point toward `dir` where the star stands
//     MORNING_UP over the ground, when it stands lower than that at `dir`

import '../../space/astraSwitches.js';
import { coloursOf, familyOf, profileOf, weatherOf } from '../../space/worldProfile.js';
export { coloursOf, familyOf, profileOf };
import { landsOn, worldOf } from '../../space/world.js';
import { PLANE_CLIMATE, TYPE_BIOMES, expand } from './planetTables.js';
import { DRY, dryLandNear, hostedOf, placedRound } from './hosted.js';
import { frame } from '../../../astra/catalog.js';
import { generatedOrbit } from '../../../astra/generate.js';

export const PLACES = Object.freeze({ ruins: 'Ruins', wreck: 'A crashed ship', outpost: 'An outpost', monolith: 'A monolith', signal: 'A signal' });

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
    // The flight's survey and life read slot zero from hostedField.
    // Astra supplies the relief and climate directly, without layer stacks.
    biomes: [{ id: family, base: 0 }],
    pits: [],
    palette,
    clutter: [],
    step: 0,
    landmarks: [],
    hero: null,
    night: null,
    suns: null,
    kind: o.primary ? 'moon' : 'planet',
    parent: o.primary?.id ?? null,
    buildable: false,
    character: { kind: 'astra', geology: o.geology ?? null, sea: o.ocean ?? 0 },
    sky,
    weather: weatherOf(o),
    flora: life ? { family: wet ? 'forest' : 'scrub', density: o.habitability * 1.5, pick: (o.seed % 1) || 0.5 } : null,
    // Empty plans keep the older biome defaults off a lifeless world.
    fauna: life ? { density: o.habitability, plans: [{ body: 'beast', role: 'herd', tint: palette.accent, group: [3, 7] }] } : { density: 0, plans: [] },
    exotic: null,
    settled: false,
    fog: { near: Math.round(1500 - 900 * sky.haze), far: Math.round(21000 - 9000 * sky.haze) },
    ground: { palette },
  };
  if (!landsOn(o)) {
    // Direct links to giants fly over a deck. There is no solid ground.
    return { ...common, climate: PLANE_CLIMATE, biomes: expand(TYPE_BIOMES.gas, o.seed), pois: [], soft: true, water: null, round: null };
  }
  const hosted = hostedOf(common.astra);
  // (round dry land near the planet's own north-east, the same spot every visit; a world with none keeps it.
  // On a world turned to its star the north-east may be its night face for ever: looked for on its lit face)
  const north = [0.57735, 0.57735, 0.57735];
  const start = litStartOf(o, north);
  const at = dryLandNear(hosted, start, DRY) ?? start;
  const water = wet ? { kind: 'sea', level: 0, colour: palette.deep } : null;
  return placedRound({ ...common, hosted, water, soft: false, pois: placesOf(o), round: { radius: o.r * 1000, at } }, at);
}

export const MORNING_UP = 0.7;

// A planet turned to its star (Astra's generator gives it its year for its day) keeps one face toward
// it: the star stands still in its sky, so on the other face it is night for every hour of every day,
// and hosted/frame.js's morningOf, which looks for the hour, has none to find. The direct route's spot
// is looked for where the star stands MORNING_UP over the ground on day 0 (the day morningOf starts
// from), on the great circle from the point under the star toward `dir`, so it stays the same spot every
// visit and as near the planet's north-east as its light allows. A moon turns under its star with its
// planet, and every other world under it with its day: `dir` as it is.
export function litStartOf(o, dir) {
  if (!o || o.primary || !o.star || !(o.period > 0) || o.spin !== o.period) return dir;
  const toward = generatedOrbit(o, 0).normalize().negate().applyMatrix3(frame(o, 0).transpose());
  const n = Math.hypot(dir[0], dir[1], dir[2]);
  const d = [dir[0] / n, dir[1] / n, dir[2] / n];
  const s = [toward.x, toward.y, toward.z];
  const c = d[0] * s[0] + d[1] * s[1] + d[2] * s[2];
  if (c >= MORNING_UP - 1e-9) return dir;
  // (the way from the point under the star toward `dir`; any way at all from its antipode)
  let t = [d[0] - s[0] * c, d[1] - s[1] * c, d[2] - s[2] * c];
  let m = Math.hypot(t[0], t[1], t[2]);
  if (m < 1e-9) [t, m] = [[s[1], -s[0], 0], Math.hypot(s[0], s[1]) || 1];
  const a = Math.acos(MORNING_UP);
  return [0, 1, 2].map((k) => s[k] * Math.cos(a) + (t[k] / m) * Math.sin(a));
}
