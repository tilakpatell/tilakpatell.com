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
// Pure: runs in Node and in a terrain worker. An Expanse row is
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

import { familyOf as namedFamily } from '../../space/families.js';
import { astraSpecOf } from './astraSpec.js';
import { fold } from './fnl.js';
import { canonicalId, expanseLookup } from './expanse.js';
import { hash64 } from './hash.js';
import { generatedSpecOf } from './generated.js';
import { namedSiteOf } from './namedAstra.js';
import { namedAstraSpecOf } from './namedSpec.js';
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
// (8: generated worlds use Astra's own address, terrain and full radius.
// Keep saved local x,z and sample the new height, including on old aliases.)
// (9: Astra's `relief` and `dunes` are on, so its ground carries detail from 6 km down to 0.75 m and dry
// worlds their sand seas. Keep saved local x,z and sample the new height.)
// (10: a generated planet turned to its star is charted round its lit face, not its north-east, so a direct
// route comes down by day; its places move with the spot. Keep saved local x,z and sample the new height.)
// (12: Astra's switches on (the owner: "nothing should be switched off"): `plates` raises belts and arcs,
// `landforms` lays craters by a law and ice ridges, `drainage` cuts the river network; `streams` follows with its
// own version once #3157 lands. 11 was held for #2988's Coruscant. Keep saved local x,z and sample the new height.)
// (16: Coruscant's places at the planet's true size: the Senate's ground 1,250 m round, the Temple 6 km north.)
export const TERRAIN_VERSION = 16;
// the ground version a spec's builds are stored with: the generated worlds' TERRAIN_VERSION, and for a named world
// Astra draws its own count over it (./namedAstra.js's `ground`), so each named world's ground moves alone and a
// build made on the hand-made ground takes its height again the day its world turns on
export const groundVersionOf = (spec) => TERRAIN_VERSION + (spec?.groundVersion ?? 0);

export { TYPE_BIOMES };

const CLIMATE = PLANE_CLIMATE;

// the handcrafted worlds keep their fixed fields and build rights
export const ROSTER_EXTRA = { kind: 'planet', parent: null, buildable: true, round: null, character: null, sky: null, weather: null, flora: null, fauna: null, exotic: null };

const SEEDED = new Set(SEEDED_EXPANSE.map(([id]) => id));

// a named world's seed is its own where it has one (Hoth's), else its id hashed
const seedOf = (w) => w.seed ?? fold(hash64('fly', w.id));

// The map's Astra profile carries the terrain seed. Gameplay rows retain their own
// integer seeds for encounters and for worlds with no Astra address.
const expanseSeed = (row) => row.astra?.seed ?? fold(BigInt(row.seed));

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
  // (a world met at night: the light its own sky and city give, ./planetTables.js's Coruscant)
  night: w.night ?? null,
  // (its own suns, where the table gives them: the galaxy's worlds')
  suns: w.suns ?? null,
});

// The map and flight both resolve generated worlds by address. A restored
// history row can supply traffic, but can never change the world or ground.
export function planetSpecOf(planetId, { expanse = null, asAstra = false, handMade = false } = {}) {
  if (typeof planetId !== 'string') return null;
  if (planetId.startsWith('u1:')) return astraSpecOf(planetId);
  const id = canonicalId(planetId);
  if (!id || /:w\d+$/.test(id) || namedFamily(id)) return rowSpecOf(planetId, { expanse, asAstra, handMade });
  // The unused last slot of a named family is reserved, even on old links.
  if (namedFamily(id.split(':').slice(0, 3).join(':'))) return null;
  const spec = astraSpecOf(id);
  return spec && SEEDED.has(id) ? { ...spec, buildable: true } : spec;
}

// Authored worlds, the named families' satellite worlds and rogue rows.
export function rowSpecOf(planetId, { expanse = null, asAstra = false, handMade = false } = {}) {
  if (typeof planetId !== 'string') return null;
  const named = planetId.toLowerCase();
  const w = WORLDS.find((x) => x.id === named);
  // (a named world Astra draws, once its own switch is on: ./namedSpec.js; off, the hand-made spec as it always
  // was. `asAstra` asks for it before its switch is on, for the checks and the shots; `handMade` for the hand-made
  // one after it is on, which the tests that hold every authored world as it was made read)
  if (w) return (handMade ? null : namedAstraSpecOf(w, { force: asAstra })) ?? { ...specOf({ id: named, name: w.name, type: w.type, seed: seedOf(w) }, w), ...ROSTER_EXTRA };
  // (a world new to the site, Astra's alone: its row carries its own places and things, ./namedAstra.js's `site`.
  // With its switch off the site has no such world)
  const own = namedSiteOf(named);
  if (own) return namedAstraSpecOf(own, { force: asAstra });
  const id = canonicalId(planetId);
  if (!id) return null;
  const p = expanseLookup(expanse)(id);
  // (a wonder's id is flown only as a rogue world, and only from a rogue's row)
  if (!p || /:w\d+$/.test(id) !== (p.rogue === true)) return null;
  const family = familyOf(p.type);
  if (!TYPE_BIOMES[family]) return null;
  const moon = id.split(':').length === 5;
  const spec = generatedSpecOf({ ...p, id, parent: moon ? (p.parent ?? id.slice(0, id.lastIndexOf(':'))) : null }, family);
  // The roster determines build rights, never the shape of a generated world.
  return SEEDED.has(id) ? { ...spec, buildable: true } : spec;
}
