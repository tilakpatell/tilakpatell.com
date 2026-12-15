// The flight's planets: what a planet id flies over. The fifty are the
// roster of docs/research/2026-10-09-planet-geographies.md, in its order:
// the galaxy's 17 worlds, the Rick and Morty sector's 10, the universe map's
// 10 fandom planets (each written out in ./planetTables.js: its biomes,
// POIs, pits, palette, clutter, and `step` or `soft` where it has them),
// then 13 of the Expanse's generated planets. These keep their build
// addresses and use the same world generator as the wider Expanse.
// The Expanse is given, as rows (expanse/flight/planets.js makes them from
// the generator): lib knows no page, and the flight can go without the
// Expanse noticing.
// Scattered islands and craters are placed from the planet's own seed.
//
// Ids are lower case because the shared world's database takes nothing else
// (supabase/migrations' planets check); an Expanse planet is its sector.js id
// lowered, 'e:sx,sz:i:j', and either case is read back.
//
// Pure: no three.js, nothing from a world. An Expanse row is
// { id (lower case), name, type, seed (the generator's bigint, as a string),
// system: { faction, traffic, hazard } }; `expanse` is the rows or a lookup,
// id → row | null.
//
//   planetsOf(rows) → { id, name, type, seed }[]: the named worlds, then the rows'
//   TYPE_BIOMES[type] → an Expanse planet's biomes
//   TERRAIN_VERSION → the ground's version (what's built is put back on a newer one)
//   ROSTER_EXTRA → what the fifty carry beside their seventeen fields
//   planetSpecOf(id, { expanse }) → { id, name, seed, type, climate, biomes, pois, pits,
//     palette, clutter, step, soft, ground, water, fog, landmarks, hero, and ROSTER_EXTRA's keys:
//     kind, parent, buildable, round, character, sky, weather, flora, fauna, exotic } | null
//     (an id in either case, its sector with or without its height; a moon is 'e:sx,sz:i:j:k';
//     a rogue world is 'e:sx,sz:w<n>', flown only from a row that says `rogue: true`)

import { ASTRA_WORLDS } from '../../space/astraWorlds.js';
import { astraSpecOf } from './astraSpec.js';
import { fold } from './fnl.js';
import { canonicalId, expanseLookup } from './expanse.js';
import { hash64 } from './hash.js';
import { generatedSpecOf } from './generated.js';
import { PLANE_CLIMATE, SEEDED_EXPANSE, TYPE_BIOMES, WORLDS, expand, familyOf } from './planetTables.js';

// The ground's version, for what's built on it (the shared world's
// terrain_version): bumped by hand whenever this file or ./planetTables.js
// changes a planet's ground, so a turret stored on the old ground's height is
// put back on the new one's. planetSpec.test.js hashes the ground and fails
// when it moves without this.
// (2: Naboo's land drawn after the game's Theed, lane E2)
// (3: the generated planets' land made again, ./characters.js: ranges cut by valleys, dunes,
// craters, mesas, canyons and terraces of their own, a shore at the water. The fifty's ground
// did not move, so their hash is version 2's.)
// (4: each generated planet's own biomes, climate patchwork and size of land, ./biomeSets.js and
// ./characters.js's scale. The fifty's ground did not move.)
// (5: Astra's ridges, shelves and erosion on generated spherical terrain.
// The fifty keep their planes, including the thirteen seeded Expanse sites.)
// (6: tectonic margins, volcanic provinces and spillways on generated spheres.)
// (7: the 13 seeded roster sites now use their generated surfaces and decks.
// Shared builds keep their local coordinates and resample their height.)
// (8, with Astra's worlds on alone (../../space/astraWorlds.js): a generated planet's ground is Astra's own height,
// ./hosted.js, so what was built on the old generator's ground is put back on it. Off, it is 7 still.)
export const TERRAIN_VERSION = ASTRA_WORLDS ? 8 : 7;

export { TYPE_BIOMES };

const CLIMATE = PLANE_CLIMATE;

// the handcrafted worlds keep their fixed fields and build rights
export const ROSTER_EXTRA = { kind: 'planet', parent: null, buildable: true, round: null, character: null, sky: null, weather: null, flora: null, fauna: null, exotic: null };

const SEEDED = new Set(SEEDED_EXPANSE.map(([id]) => id));

// a named world's seed is its own where it has one (Hoth's), else its id hashed
const seedOf = (w) => w.seed ?? fold(hash64('fly', w.id));

// an Expanse row's seed is the generator's, folded as it always was
const expanseSeed = (row) => fold(BigInt(row.seed));

export const planetsOf = (expanse = []) => [
  ...WORLDS.map((w) => ({ id: w.id, name: w.name, type: w.type, seed: seedOf(w) })),
  ...expanse.map((r) => ({ id: r.id, name: r.name, type: r.type, seed: expanseSeed(r) })),
];

const specOf = ({ id, name, type, seed }, w) => ({
  id,
  name,
  seed,
  type,
  climate: CLIMATE,
  biomes: expand(w.biomes, seed),
  pois: w.pois ?? [],
  pits: w.pits ?? [],
  palette: w.palette,
  clutter: w.clutter,
  step: w.step ?? 0,
  soft: Boolean(w.soft),
  ground: w.ground ?? null,
  water: w.water ?? null,
  fog: w.fog ?? null,
  landmarks: w.landmarks ?? [],
  hero: w.hero ?? null,
  // (its own suns, where the table gives them: the galaxy's worlds')
  suns: w.suns ?? null,
});

// Astra's worlds for generated planets, the switch (the orchestrator's ruling, 2026-12-15): off until the
// map's systems are Astra's too, so the planet seen from the map is the world landed on. It turns on in the
// same pull request as the map's: the switch itself is lib/space/astraWorlds.js, which the map's generator
// reads too; `astra` overrides it for the checks.
export { ASTRA_WORLDS };

export function planetSpecOf(planetId, { expanse = null, astra = ASTRA_WORLDS } = {}) {
  if (typeof planetId !== 'string') return null;
  const named = planetId.toLowerCase();
  const w = WORLDS.find((x) => x.id === named);
  if (w) return { ...specOf({ id: named, name: w.name, type: w.type, seed: seedOf(w) }, w), ...ROSTER_EXTRA };
  // a generated planet or moon is Astra's world at its address (./astraSpec.js), an old id's too
  if (astra && /^u1:/.test(planetId)) return astraSpecOf(planetId);
  const id = canonicalId(planetId);
  if (!id) return null;
  if (astra && !/:w\d+$/.test(id)) {
    const spec = astraSpecOf(id, { id });
    return spec && SEEDED.has(id) ? { ...spec, buildable: true } : spec;
  }
  const p = expanseLookup(expanse)(id);
  // (a wonder's id is flown only as a rogue world, and only from a rogue's row)
  if (!p || /:w\d+$/.test(id) !== (p.rogue === true)) return null;
  // (with Astra asked for, a rogue world is Astra's lone planet for its id, ../../space/oldIds.js's rogueOfOld: the
  // world the map's row names, expanse/shared/rogues.js, under the name its row has there; one Astra has no world
  // for is the site's own, as the map's is)
  if (astra && p.rogue === true) {
    const spec = astraSpecOf(id, { id });
    if (spec) return { ...spec, name: p.name };
  }
  const family = familyOf(p.type);
  if (!TYPE_BIOMES[family]) return null;
  const moon = id.split(':').length === 5;
  const spec = generatedSpecOf({ ...p, id, parent: moon ? (p.parent ?? id.slice(0, id.lastIndexOf(':'))) : null }, family);
  // The roster determines build rights, never the shape of a generated world.
  return SEEDED.has(id) ? { ...spec, buildable: true } : spec;
}
