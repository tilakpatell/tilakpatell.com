// A generated world, read from Astra: the one way into one. The generated
// worlds are Astra's alone (the owner, 2026-12-15: "replace tilakpatells
// logic for astra for world generation completely"; "its much superior in
// astra and looks better"), so whatever reads a generated planet or moon (the
// flight, the landing, collision, the walker, placement, the weather and the
// wind, the descent, the map's bodies) reads it here, from Astra's own
// generator and CPU functions (src/astra), and nowhere else.
//
// An address is Astra's (`u1:mw:<n>[:<planet>[:<moon>]]`); an old generated
// id (`E:sx,sz[,sy]:i[:planet[:moon]]`, any case) is the Astra system it maps
// to (./oldIds.js, the real-galaxy lane's rule), so a save or a link made
// before the switch opens an Astra world. A rogue world's id (a wonder with no
// star, `E:sx,sz:w<n>`) is Astra's lone planet for it; any other wonder's id is not a generated
// system. An old id's planet index past what Astra's system holds wraps round
// its planets, and a moon index past its planet's moons round its moons (a
// planet with none stands in for its moon), so every old place is a world;
// Astra's own addresses are taken as they are, and one past is no world.
//
// Pure: Astra's modules alone, no page; runs in Node and in a worker.
//
//   addressOf(id) → Astra's address for an id, old or new, or null
//   worldOf(id) → Astra's planet or moon at that address, or null (a star or a system is no world)
//   LANDS → Astra's kinds with a ground to stand on (rock, wet, dry, ice)
//   landsOn(world) → whether a world has ground (a giant has none)
//   familyOf(world) → the site's family for it ('gas', 'ice', 'ocean', 'forest', 'lava', 'desert', 'rock')
//   heightOf(world, dir) → metres over the world's datum at a unit direction [x, y, z] (Astra's terrainHeight,
//     with the climate its own navigation hands it; the sea's level is the datum)
//   climateOf(world, dir, { light, local, dayNumber }) → Astra's climate there (°C, m/s, cover, the biome):
//     its own climateAt, on the world at its real size, so the wind is Astra's own number
//   AIR → the constants the wind aloft is worked from (./jet.js)
//   jetOf(world) → { jet (m/s), top (m) }: the jet stream at the tropopause, by the thermal wind (./jet.js)
//     from the world's real radius, rotation, gravity and temperature; none where there is no air
//   windOf(world, dir, { height, ...frame }) → { surface, jet, top, speed }: the wind `height` metres over the
//     ground: Astra's surface wind at 10 m, the jet at the tropopause, a smooth climb between
//   profileWorld(profile) → the world Astra's climate reads, made from the site's profile of a planet
//     (lib/space/astra.js's astraOf: the same planet the map draws), at its real radius: the seam the flight's
//     weather reads its wind through until generated worlds are Astra's own (a weather of its own replaces it)

import { lookup } from '../../astra/expedition.js';
import { terrainHeight } from '../../astra/terrain.js';
import { climateAt } from '../../astra/climate.js';
import { Vector3 } from 'three';
import { astraOfOld, rogueOfOld } from './oldIds.js';
import { AIR, jetSpeed, windAt } from './jet.js';

const ASTRA = /^u1:mw:\d+(?::\d+(?::\d+)?)?$/;

export function addressOf(id) {
  if (typeof id !== 'string') return null;
  if (ASTRA.test(id)) return id;
  if (!/^e:/i.test(id)) return null;
  // (a rogue world, a wonder of the old lattice with no star: Astra's lone planet for its id, oldIds.js)
  return astraOfOld(`E:${id.slice(2)}`) ?? rogueOfOld(id);
}

// (an old id's indices wrapped onto what Astra's system holds)
function heldOf(address) {
  const [, , n, p, m] = address.split(':');
  const system = lookup(`u1:mw:${n}`);
  const count = system?.planets?.length ?? 0;
  if (!count) return null;
  const planet = system.planets[Number(p) % count];
  if (m === undefined) return planet.id;
  const moons = planet.moons?.length ?? 0;
  return moons ? `${planet.id}:${Number(m) % moons}` : planet.id;
}

export function worldOf(id) {
  let address = addressOf(id);
  if (!address || address.split(':').length < 4) return null;
  if (address !== id) address = heldOf(address);
  if (!address) return null;
  const o = lookup(address);
  // (an index past the system's own resolves to nothing, or to the system: neither is a world)
  if (!o || o.id !== address || o.planets !== undefined || o.star === undefined) return null;
  return o;
}

export const LANDS = Object.freeze([0, 1, 2, 6]);
export const landsOn = (o) => Boolean(o) && LANDS.includes(o.k);
// (the site's family for one of Astra's worlds, by Astra's kind: what the map types it by and the flight dresses it as)
export function familyOf(o) {
  if (o.k === 3 || o.k === 4) return 'gas';
  if (o.k === 6) return 'ice';
  if (o.k === 1) return (o.ocean ?? 0) > 0.8 ? 'ocean' : 'forest';
  if (o.k === 2) return (o.eq || o.temp || 0) > 1100 ? 'lava' : 'desert';
  return 'rock';
}

export function heightOf(o, [x, y, z]) {
  // (nav.js's own call: the world's kind, seed, radius in km, a mapped world, its climate; no tide)
  return terrainHeight({ x, y, z }, o.k, o.seed, o.r, !!o.map, o.eq || o.temp || 0) * o.r * 1000;
}

export function climateOf(o, [x, y, z], { light = null, local = null, dayNumber = 0 } = {}) {
  return climateAt({ obj: o, eye: new Vector3(x, y, z), light, local, dayNumber });
}

export { AIR };

// (the world's numbers the thermal wind reads; a Solar System body that has none takes Earth's air: AIR's defaults)
export function jetOf(o) {
  if (!o?.air) return { jet: 0, top: 0 };
  const T = o.temp || o.eq || AIR.temp;
  const g = o.g || AIR.gravity;
  const molar = (o.world?.molarMass ?? AIR.molar) / 1000;
  const H = o.scaleHeight ? o.scaleHeight * 1000 : (AIR.R * T) / (molar * g);
  const redistribution = o.world?.redistribution ?? AIR.redistribution;
  const day = Math.abs(o.spin || 1) * 86400;
  return jetSpeed({ g, T, dT: AIR.polar * T * (1 - redistribution), radius: o.r * 1000, omega: (2 * Math.PI) / day, top: AIR.top * H });
}

export function windOf(o, dir, { height = AIR.ground, ...frame } = {}) {
  const surface = climateOf(o, dir, frame).wind || 0;
  const { jet, top } = jetOf(o);
  return { surface, jet, top, speed: windAt(surface, jet, top, height) };
}

const WORLD_KEYS = ['regime', 'condensate', 'haze', 'column', 'jet', 'stellarLock', 'redistribution', 'storage', 'molarMass'];
export function profileWorld(p) {
  if (!p) return null;
  const world = {};
  for (const k of WORLD_KEYS) if (p[k] !== undefined) world[k] = p[k];
  return { ...p, r: p.radiusKm, g: p.gravity, m: p.massEarth, world };
}
