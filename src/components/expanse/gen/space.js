// One sector of the one space: today's middle layer exactly as it was (legacy
// first), then systems appended in 3D, the lattice of small things, and a
// resolver for any generated id. makeSector stays as it is; this composes it.
// Pure (no React, DOM or three.js), so it runs in Node.
//
// fullSector(universe, sx, sy, sz, { things = true, lattice = things, extras = SECTOR_EXTRAS, arrivals, clearings } = {}) → {
//   id: sectorKey, sx, sy, sz, seed, origin: [x, y, z],
//   systems (legacy first on sy 0, then appended, then named families with reserved numbers),
//   wonders (today's on the middle layer, [] elsewhere),
//   stations (stations.js's, one system in three; made whether or not things is),
//   things (a ThingSet, empty when things is false), extras ({ [list]: rows }),
//   beacons (today's on the middle layer, the same rule at the sector's height elsewhere),
//   legacy: { systems, wonders } (where the appended part begins) }
//   things: false makes neither the lattice nor any list; lattice: false (things true) makes the
//   lists alone; extras is for tests. What appended systems keep out of holds whatever they are,
//   so a system's id never depends on them. arrivals (for tests) is the arrival's gargantuan
//   rows: ARRIVAL_GARGANTUANS in the shared universe's core, [] elsewhere; more than one throws.
//   The sector's gargantuan (gargantuans.js) and the arrival's are the lists `gargantuan` (w3)
//   and `arrival` (w4); appended systems keep their size + 2,000 off them, and the lattice and
//   the lists keep off their solid parts (ctx.keeps). clearings (for tests) is spheres
//   [{ id, at, r, bare? }] the sector's generated content keeps off: appended systems by their reach
//   off `bare` where a row has it (else r), the lattice by (THING_NEAR + 1) × size, the lists by size
//   and extent, a comet by its path (ctx.clearings). It is the arrival's line of sight from home to
//   its giant (arrivalGiant.js's arrivalClearings) in the shared universe's core, [] elsewhere, as
//   arrivals is. A system turned away moves every system darted after it, and a comet turned away
//   renumbers every comet after it, so the sight is made to turn neither away in the core: its
//   systems, stations and the lists that follow them are the core's without the giant. The shared
//   core's lattice is main's as it was before the giant (live links name its slots), so there the
//   lattice keeps off neither the arrival's rows nor the sight (ctx.latticeKeeps: [], what it keeps off).
// leadSystems(universe, sx, sy, sz, most = LEAD) → [{ id, i, at, star: { class, color, size } }]: that
//   sector's first `most` systems, each where fullSector puts it and with the star it gives it, and
//   nothing else of the sector made: a fortieth of a millisecond where a whole sector is thirty. What
//   the sky's far stars are read from (universe/sky/), so a star seen from ten sectors off is a system
//   that is there on arrival. The middle layer gives its legacy systems only (eight to two dozen, so
//   `most` of them while most ≤ 8; the Core's own sector, which has none, gives none); any other layer
//   its first appended ones. LEAD, 6: how many a sector lends the sky
// leadSystem(universe, id) → the system a far star's id names, made alone (systemAt's row: its name, its
//   star, its planets), or null for an id that is not a system among its sector's first LEAD: what the
//   sky says of a star the nose is on, before its sector has been made
// wonderPlace(sector, n, extras = SECTOR_EXTRAS) → placeIn's answer for w<n>. The lists come
//   first: a high list's numbers are past the stations' base too, and the station branch would
//   read w20001 as station 10001. Then lane 3's stations, the lattice and the legacy wonders.
// placeOf(universe, id) → { kind: 'system' | 'planet' | 'moon' | 'station' | 'wonder' | 'thing' | 'extra', row, sector } | null
//   (keeps the last 8 sectors it built: its rows are shared with that cache, so treat them as
//   read-only; a cache miss builds a whole sector synchronously)
// placeIn(sector, parsed) → the same, on a sector already made (the one parseSpaceId's
//   parsed id names); it builds nothing, and a part the sector hasn't got yet (a 2D
//   sector's lattice and stations, a worker's moons before withMoons) is null, not a throw

import { parseSpaceId, sectorCentre, sectorKey } from '../../../lib/space/address.js';
import { systemAtNumber } from '../../../lib/space/families';
import { appendFamilies } from './families';
import { CUBE_HALF } from './cube';
import { ARRIVAL_GARGANTUANS, ARRIVAL_MAX, GARGANTUAN, gargantuanKeeps, gargantuanOf } from './gargantuans';
import { arrivalClearings } from './arrivalGiant';
import { SECTOR_EXTRAS } from './extras';
import { ASTRA_WORLDS } from '../../../lib/space/astraWorlds.js';
import { clearOfKeepOuts, keepOutsNear } from './keepOuts';
import { UNIVERSE, hash64, int, range, rngOf, sectorSeedOf, systemSeed } from './seed';
import { beaconsOf, legacyLead, makeSector } from './sector';
import { STATION_BASE, stationsOf } from './stations';
import { WIDE_MAX, addBodies, localFactions, starOf, systemAt } from './systems';
import { factionBand } from './tables';
import { THING_BASE, thingRow, thingsOf } from './things';
import { regionFor } from './extras/region';

// (appended systems stay CUBE_HALF from the middle, each way: cube.js, a leaf, since lane 4a's
// lists need it too and importing this file from them would be a cycle)
const GAP = 6000; // between systems, in 3D
const NEAR = 3000; // between a system and a wonder or beacon
const TRIES = 60; // darts a system
const KEPT = 8; // sectors placeOf remembers

const noThings = () => ({
  count: 0,
  slot: new Uint16Array(0),
  kind: new Uint8Array(0),
  at: new Float32Array(0),
  size: new Float32Array(0),
});

const near = (a, b, r) => {
  const dx = a[0] - b[0];
  const dy = a[1] - b[1];
  const dz = a[2] - b[2];
  return dx * dx + dy * dy + dz * dz < r * r;
};

// A coarse grid of the systems placed so far, cells GAP wide, so "is anything
// within GAP" looks in 27 cells and not at every system.
function gridOf() {
  const cells = new Map();
  const cellOf = (at) => at.map((v) => Math.floor(v / GAP));
  // Each sector spans 20 cells per axis. Include the one-cell search
  // border and all three coordinates still fit in five bits each. This
  // map belongs to one sector, so the same key elsewhere cannot collide.
  const key = (x, y, z) => ((x & 31) << 10) | ((y & 31) << 5) | (z & 31);
  return {
    add(at) {
      const k = key(...cellOf(at));
      const list = cells.get(k);
      if (list) list.push(at);
      else cells.set(k, [at]);
    },
    clear(at) {
      const [cx, cy, cz] = cellOf(at);
      for (let x = cx - 1; x <= cx + 1; x++)
        for (let y = cy - 1; y <= cy + 1; y++)
          for (let z = cz - 1; z <= cz + 1; z++) {
            const list = cells.get(key(x, y, z));
            if (list) for (const o of list) if (near(at, o, GAP)) return false;
          }
      return true;
    },
  };
}

// (reach doesn't change with where a system is, so a probe built at the
// sector's middle gives it before the dart is thrown)
const built = (sSeed, ctx, at) => addBodies({ systems: [systemAt(sSeed, { ...ctx, at })] }).systems[0];

// (most: stop once the sector has that many, the same systems a whole run begins with, every draw
// being in order; light: each as its place and its star alone, for the sky's far stars)
function appendSystems(sector, outs, { most = Infinity, light = false } = {}) {
  const { id, seed, origin, sx, sy, sz } = sector;
  const rng = rngOf(hash64(seed, 'more'));
  const home = !sx && !sy && !sz;
  const attempts = home ? int(rng, 100, 150) : int(rng, 200, 300);
  const d = Math.max(Math.abs(sx), Math.abs(sy), Math.abs(sz));
  // (the factions are a stream of their own, and a star needs none of them)
  const base = light && !outs.length ? { id, d } : { id, d, band: factionBand(d), local: localFactions(rngOf(seed), id, d) };
  const grid = gridOf();
  for (const s of sector.systems) grid.add(s.at);
  const fixed = [...sector.wonders.map((w) => w.at), ...Object.values(sector.beacons).map((b) => b.at)];
  // (a place's sphere is kept by a system's claim; the band a hand-made world sweeps going round its star by
  // the system's whole reach, so no planet of it goes round in that band: keepOuts.test.js)
  const spheres = outs.filter((k) => !k.ring);
  const rings = outs.filter((k) => k.ring);

  for (let a = 0; a < attempts && sector.systems.length < most; a++) {
    const i = sector.systems.length;
    const sSeed = systemSeed(seed, i);
    const ctx = { ...base, i };
    let claim = -1; // (only a sector with keep-outs near it needs the system's claim and reach before the dart)
    let reach = -1;
    let at = null;
    for (let t = 0; t < TRIES && !at; t++) {
      const p = [
        origin[0] + range(rng, -CUBE_HALF, CUBE_HALF),
        origin[1] + range(rng, -CUBE_HALF, CUBE_HALF),
        origin[2] + range(rng, -CUBE_HALF, CUBE_HALF),
      ];
      if (!grid.clear(p) || fixed.some((f) => near(p, f, NEAR))) continue;
      if (outs.length) {
        if (claim < 0) ({ claim, reach } = built(sSeed, ctx, origin)); // (its claim, the reach it had before its planets were spaced out: systems.js)
        if (!clearOfKeepOuts(p, claim, spheres) || (rings.length && !clearOfKeepOuts(p, reach, rings))) continue;
      }
      at = p;
    }
    if (!at) continue;
    grid.add(at);
    sector.systems.push(light ? { id: `${id}:${i}`, i, at, star: starOf(sSeed, d) } : built(sSeed, ctx, at));
  }
}

export const LEAD = 6;

export function leadSystems(universe, sx, sy, sz, most = LEAD, { whole = false } = {}) {
  if (!(most > 0)) return [];
  const id = sectorKey(sx, sy, sz);
  if (sy === 0) {
    if (whole) return legacyLead(universe, sx, sz, most, { whole });
    const d = Math.max(Math.abs(sx), Math.abs(sz));
    return legacyLead(universe, sx, sz, most).map(({ i, at, seed }) => ({ id: `${id}:${i}`, i, at, star: starOf(seed, d) }));
  }
  const seed = sectorSeedOf(universe, sx, sy, sz);
  const sector = { id, sx, sy, sz, seed, origin: sectorCentre(sx, sy, sz), systems: [], wonders: [], beacons: beaconsOf(sx, sz, seed, sy) };
  // (as fullSector: the gargantuan first, and what a system keeps off; no layer but the middle has
  // legacy systems for it to keep off, an arrival's giant or its sight)
  const outs = keepOutsNear(sx, sy, sz);
  const g = gargantuanOf(universe, sx, sy, sz, sector);
  const walls = g ? [{ id: 'gargantuan', at: g.at, r: g.size + GARGANTUAN.systems }] : [];
  appendSystems(sector, walls.length ? [...outs, ...walls] : outs, { most, light: !whole });
  return sector.systems;
}

export function leadSystem(universe, id) {
  const p = parseSpaceId(id);
  if (!p || p.system === undefined || p.planet !== undefined || p.system >= LEAD) return null;
  return leadSystems(universe, p.sx, p.sy, p.sz, p.system + 1, { whole: true })[p.system] ?? null;
}

export function fullSector(universe, sx, sy, sz, { things = true, lattice = things, extras = SECTOR_EXTRAS, arrivals = null, clearings = null } = {}) {
  const id = sectorKey(sx, sy, sz);
  const seed = sectorSeedOf(universe, sx, sy, sz);
  const origin = sectorCentre(sx, sy, sz);
  const sector = { id, sx, sy, sz, seed, origin };
  if (sy === 0) {
    const old = addBodies(makeSector(universe, sx, sz));
    sector.systems = old.systems;
    sector.wonders = old.wonders;
    sector.beacons = old.beacons;
  } else {
    sector.systems = [];
    sector.wonders = [];
    sector.beacons = beaconsOf(sx, sz, seed, sy);
  }
  sector.legacy = { systems: sector.systems.length, wonders: sector.wonders.length };
  const outs = keepOutsNear(sx, sy, sz);
  // (the gargantuan comes before the appended systems: a system appended into a black hole's
  // disc couldn't be moved after. The arrival's, lane 4c's, likewise in the shared core.)
  const g = gargantuanOf(universe, sx, sy, sz, sector);
  const shared = !sx && !sy && !sz && universe === UNIVERSE;
  const came = arrivals ?? (shared ? ARRIVAL_GARGANTUANS : []);
  if (came.length > ARRIVAL_MAX) throw new RangeError('at most one gargantuan a sector (spec C): the core holds the arrival’s one only');
  // (and the arrival's line of sight, lane 4c's: a system keeps off its spheres less their pad)
  const clear = clearings ?? (shared ? arrivalClearings() : []);
  const big = g ? [g, ...came] : [...came];
  const walls = [...big.map((b) => ({ id: 'gargantuan', at: b.at, r: b.size + GARGANTUAN.systems })), ...clear.map(({ id, at, r, bare = r }) => ({ id, at, r: bare }))];
  appendSystems(sector, walls.length ? [...outs, ...walls] : outs);
  sector.stations = stationsOf(sector);
  if (things) {
    const d = Math.max(Math.abs(sx), Math.abs(sy), Math.abs(sz));
    // (the shared core's lattice is main's, made before the arrival's giant: live links name its slots, so it keeps off
    // neither the giant nor its sight, `latticeKeeps`; the lists and the appended systems keep off both)
    // (region: the Expanse's region the sector's in, which shapes how much of each list it makes: extras/region.js)
    const ctx = { sx, sy, sz, origin, seed, universe, systems: sector.systems, wonders: sector.wonders, beacons: sector.beacons, stations: sector.stations, outs, d, core: !d, gargantuan: g, arrivals: came, keeps: big.flatMap(gargantuanKeeps), clearings: clear, region: regionFor(sx, sy, sz), ...(shared ? { latticeKeeps: [] } : {}) };
    const made = thingsOf(ctx, extras, undefined, { lattice });
    sector.things = made.things;
    sector.extras = made.extras;
  } else {
    sector.things = noThings();
    sector.extras = {};
  }
  // Keep every ordinary stream, station and slot in its original order.
  appendFamilies(sector, universe);
  if (ASTRA_WORLDS) roomRound(sector); // (the room Astra's bodies are laid within: only where they are made)
  return sector;
}

const kept = new Map();
function sectorFor(universe, p) {
  const k = `${universe}|${p.key}`;
  let s = kept.get(k);
  if (s) kept.delete(k);
  else s = fullSector(universe, p.sx, p.sy, p.sz);
  kept.set(k, s);
  if (kept.size > KEPT) kept.delete(kept.keys().next().value);
  return s;
}

// where key(list[i]) is k, in a list sorted by key: the slot a lattice wonder number
// names among the slots that hold something, or the station a system's number names
function indexOf(list, k, key = (v) => v) {
  let lo = 0;
  let hi = list.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const at = key(list[mid]);
    if (at === k) return mid;
    if (at < k) lo = mid + 1;
    else hi = mid - 1;
  }
  return -1;
}

export function wonderPlace(sector, n, extras = SECTOR_EXTRAS) {
  for (const e of extras) {
    if (n >= e.base && n < e.base + e.max) {
      const row = sector.extras?.[e.list]?.[n - e.base];
      return row ? { kind: 'extra', row, sector } : null;
    }
  }
  if (n >= STATION_BASE) {
    const list = sector.stations ?? [];
    const i = indexOf(list, n - STATION_BASE, (st) => st.i);
    return i < 0 ? null : { kind: 'station', row: list[i], sector };
  }
  if (n >= THING_BASE) {
    const i = indexOf(sector.things?.slot ?? [], n - THING_BASE);
    return i < 0 ? null : { kind: 'thing', row: thingRow(sector, i), sector };
  }
  const row = sector.wonders?.[n];
  return row ? { kind: 'wonder', row, sector } : null;
}

export function placeOf(universe, id) {
  const p = parseSpaceId(id);
  return p ? placeIn(sectorFor(universe, p), p) : null;
}

export function placeIn(sector, p) {
  if (!p) return null;
  if (p.wonder !== undefined) return wonderPlace(sector, p.wonder);
  const system = systemAtNumber(sector, p.system);
  if (!system) return null;
  if (p.planet === undefined) return { kind: 'system', row: system, sector };
  const planet = system.planets?.[p.planet];
  if (!planet) return null;
  if (p.moon === undefined) return { kind: 'planet', row: planet, sector };
  const moon = planet.moonList?.[p.moon];
  return moon ? { kind: 'moon', row: moon, sector } : null;
}

// Each system's room (`room`, enumerable, so it goes over from a worker with the row): how far out from its star
// nothing else stands, everything placed round it in the sector (the lattice's things, the lists' rows, the
// stations, every other system's star and reach, and no more than half the way to it), less each one's size. Its bodies are Astra's, made when first
// read, and laid within the further of its old reach and this room (systems.js's astraBodiesOf): nothing in the
// sector comes near them, and making it reads no Astra. Measured on a grid of the systems, ROOM_CELL a side.
const ROOM_CELL = 9000;
function roomRound(sector) {
  // (cells counted from the sector's own corner, so a key is one small number: no string is made for each of a
  // sector's eight thousand things, which the budget for making a sector has no room for)
  const grid = new Map();
  const [ox, oy, oz] = sector.origin;
  const cell = (v, o) => Math.floor((v - o) / ROOM_CELL);
  const key = (x, y, z) => ((x + 512) * 1024 + (y + 512)) * 1024 + (z + 512);
  for (const s of sector.systems) {
    s.room = Infinity;
    const k = key(cell(s.at[0], ox), cell(s.at[1], oy), cell(s.at[2], oz));
    if (!grid.has(k)) grid.set(k, []);
    grid.get(k).push(s);
  }
  // (`half`: another system, which may grow into its own room too: each keeps to its half of the gap)
  const touch = (ax, ay, az, size, own, half = false) => {
    const cx = cell(ax, ox);
    const cy = cell(ay, oy);
    const cz = cell(az, oz);
    for (let x = cx - 1; x <= cx + 1; x++)
      for (let y = cy - 1; y <= cy + 1; y++)
        for (let z = cz - 1; z <= cz + 1; z++) {
          const row = grid.get(key(x, y, z));
          if (!row) continue;
          for (const s of row) {
            if (s === own) continue;
            const gap = Math.hypot(ax - s.at[0], ay - s.at[1], az - s.at[2]);
            const d = half ? Math.min(gap - size, gap / 2) : gap - size;
            if (d < s.room) s.room = d;
          }
        }
  };
  const t = sector.things;
  for (let i = 0; i < (t?.count ?? 0); i++) touch(ox + t.at[i * 3], oy + t.at[i * 3 + 1], oz + t.at[i * 3 + 2], t.size[i], null);
  for (const rows of Object.values(sector.extras ?? {})) for (const e of rows) touch(e.at[0], e.at[1], e.at[2], e.size ?? 0, null);
  for (const st of sector.stations ?? []) touch(st.at[0], st.at[1], st.at[2], st.size, null);
  for (const w of sector.wonders ?? []) touch(w.at[0], w.at[1], w.at[2], w.size ?? 0, null);
  for (const o of sector.systems) touch(o.at[0], o.at[1], o.at[2], Math.max(o.reach ?? 0, o.star.size), o, true);
  for (const s of sector.systems) {
    s.room = Math.min(s.room, WIDE_MAX);
    // (and a row whose bodies are Astra's has `span`, as far as they may go: what looks for its bodies, the places
    // round the ship, the build and the discs, reads that; its reach and claim, which the sector was placed by, are
    // the old law's: systems.js's astraBodiesOf)
    if (Object.prototype.hasOwnProperty.call(s, 'oldPlanets')) s.span = Math.max(s.reach, s.room);
  }
}
