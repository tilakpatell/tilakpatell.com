// What is round the ship, out in the generated universe: every system near
// (with whose it is, its traffic and its hazard), its stations, lane 4a's
// things and lists, the legacy wonders, and the hand-made Maw and nebulae,
// each as a zone the director, whose space it is (holder.js) and the events
// read. Pure (no React, DOM or three.js), tested in Node.
//
// Not lane 3's placesAround: that is what the disc layer draws (every body
// within the far plane, four times a second), and its rows carry no faction,
// traffic or hazard. This wants every system, station and derelict within
// 30,000 with whose it is, once a second, so it is its own sweep over the
// same sectors.
//
// ZONE: how far round the ship it looks (near), and the most lattice things it lists
// WHAT_OF ({ [lattice kind]: what | null }), WONDER_WHAT ({ [legacy wonder kind]: what | null })
//   and EXTRA_WHAT ({ [list]: (row) → what | null }): what each is to an event, one of
//   'derelict', 'field', 'blackhole', 'nebula', 'beacon', 'port' (rigs, shipyards, fleets at
//   anchor), 'storm' and 'wormhole', or nothing an event reads (null). Every kind and list
//   has a row (the test fails on one without), so a later lane's new one is given one.
// HANDMADE: the hand-made places an event reads: the Maw (a black hole, its reach where its
//   pull starts) and the nebulae (their reach how far the gas spreads, deep.js's cloud: inside
//   the gas is inside the nebula). Their gap is null till a sweep measures it.
// Zone = { id, what, src, at: [x, y, z], reach, name, gap, faction, traffic, hazard, system, row }
//   src: 'system', 'station', 'thing', 'wonder', 'extra' or 'handmade'.
//   gap = max(0, |at − p| − reach), from where the zones were gathered.
//   faction, traffic, hazard: a system's own (faction a station's and a fleet's too), else null.
//   system: the id of the system a station or a list's row belongs to (its own `system`), else null.
//   row: what it was made from (a lattice thing's is the face's thingRow).
// zonesAround(sectors, p, { near, t, rowAt }) → Zone[], nearest gap first (then the one p is
//   deepest in). sectors: a Map (its values) or any iterable of sectors. A sector is swept only
//   when something it holds can come within near of p (its cube, grown by what reaches out of
//   it). At most ZONE.things lattice things, the nearest, made into zones only once chosen.
//   rowAt: where a mover is at t (the face's rowAt: comets, storms, herds, swarms); without it
//   every row is where it was made.
// systemAt(zones, p, pad = LINK) → the system whose reach + pad holds p, the one p is deepest
//   in, or null
// nearestOf(zones, what, p) → the zone of that what nearest p (by its gap from p), or null. Its
//   own gap is still from where the zones were gathered.
// NEED_NEAR: how near a station or a derelict (past its reach) and a black hole (in its
//   reaches) must be for the director to bring what needs it
// whereFor({ zones, ship, side, sun, station, gate, docked, jumping }) → { sun, station, gate, near }:
//   the director's withWhere options. near: 'open' unless docked, at a station or in the gate;
//   'jump' while jumping; 'station', 'derelict', 'blackhole' within NEED_NEAR; 'nebula' inside
//   one; 'merchant' when the side has a merchant among its visitors; 'police' when it has police.

import { SECTOR } from '../../../lib/space/address.js';
import { THING_KINDS, systemReach, thingRow } from '../../expanse/shared/gen';
import { WONDERS } from '../deep';
import { MAW } from '../maw';
import { visitorsOf } from '../npcs/index';
import { LINK } from '../regions';

export const ZONE = Object.freeze({ near: 30000, things: 64 });

// (lane 2's four, then lane 4a's: an outpost, a beacon, a relay and a monolith)
export const WHAT_OF = Object.freeze({ rock: 'field', ice: 'field', derelict: 'derelict', rogue: null, outpost: null, beacon: 'beacon', relay: null, monolith: null });
// (a legacy derelict is the biggest there is, 300 to 900 across; a legacy nebula is the bloom's)
export const WONDER_WHAT = Object.freeze({ nebula: 'nebula', derelict: 'derelict', pulsar: null, rogue: null });
const is = (what) => () => what;
const hole = (row) => (row.kind === 'hole' ? 'blackhole' : null);
export const EXTRA_WHAT = Object.freeze({
  gargantuan: hole,
  arrival: hole,
  wormhole: is('wormhole'),
  remnant: is('nebula'),
  pulsar: is(null),
  protostar: is(null),
  storm: is('storm'),
  pocket: is('nebula'),
  swarm: is(null),
  herd: is(null),
  debris: is('derelict'),
  field: is('field'), // (its fields and its ice fields alike)
  comet: is(null),
  rig: is('port'),
  fleet: is('port'),
  shipyard: is('port'),
  // (main's brown dwarfs and quasars, the catalogue's 24 and 25: nothing an event reads yet; a quasar
  // read as a black hole, for the tidal pull, would be a later call)
  dwarf: is(null),
  quasar: is(null),
});

export const NEED_NEAR = Object.freeze({ station: 30000, derelict: 4000, blackhole: 6 });
const STATION_REACH = 1.5; // (of its size: a station's reach)

const far = (at, p) => {
  const dx = at[0] - p[0];
  const dy = (at[1] ?? 0) - (p[1] ?? 0);
  const dz = at[2] - p[2];
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
};
const gapOf = (at, reach, p) => Math.max(0, far(at, p) - reach);

// (every zone has every field, null where it has none, so they all share one shape)
const zone = (src, what, row, at, reach, gap, system = null, faction = null, traffic = null, hazard = null, id = row.id, name = row.name ?? null) => ({ id, what, src, at, reach, name, gap, faction, traffic, hazard, system, row });

const wonderOf = (id) => WONDERS.find((w) => w.id === id);
export const HANDMADE = Object.freeze([
  Object.freeze(zone('handmade', 'blackhole', wonderOf(MAW.id), MAW.at, MAW.reach, null)),
  ...WONDERS.filter((w) => w.kind === 'nebula').map((w) => Object.freeze(zone('handmade', 'nebula', w, w.at, w.cloud ?? w.r, null))),
]);

const WHAT_BY_KIND = THING_KINDS.map((k) => WHAT_OF[k.kind] ?? null);
const MOST_THING = Math.max(...THING_KINDS.map((k) => k.size[1]));
const HALF = SECTOR / 2;

// how far p is from a box [x0, y0, z0, x1, y1, z1], and from a sector's cube
const boxGap = (b, p) => {
  let d2 = 0;
  for (let a = 0; a < 3; a++) {
    const v = Math.max(b[a] - p[a], 0, p[a] - b[a + 3]);
    d2 += v * v;
  }
  return Math.sqrt(d2);
};
const cubeGap = (o, p) => {
  let d2 = 0;
  for (let a = 0; a < 3; a++) {
    const v = Math.max(Math.abs(p[a] - o[a]) - HALF, 0);
    d2 += v * v;
  }
  return Math.sqrt(d2);
};
// where a row can be, whenever it is: a mover anywhere on its path
const spanOf = (row) => {
  const path = row.path;
  if (!path) return null;
  if (path.type === 'kepler') return [path.focus, (path.q / (1 - path.e)) * (1 + path.e) + row.size];
  return [path.centre, path.radius + row.size];
};
// A sector's cube (its lattice fills it), grown by whatever of its own
// reaches out of it: a sector's rows are its own whatever the generator
// lets them stray, so the box is measured, not assumed. Kept per sector.
const boxes = new WeakMap();
function boxOf(s) {
  let b = boxes.get(s);
  if (b) return b;
  const o = s.origin;
  b = [o[0] - HALF, o[1] - HALF, o[2] - HALF, o[0] + HALF, o[1] + HALF, o[2] + HALF];
  const grow = (at, r) => {
    for (let a = 0; a < 3; a++) {
      b[a] = Math.min(b[a], at[a] - r);
      b[a + 3] = Math.max(b[a + 3], at[a] + r);
    }
  };
  for (const sys of s.systems ?? []) grow(sys.at, sys.reach ?? systemReach(sys));
  for (const st of s.stations ?? []) grow(st.at, st.size * STATION_REACH);
  for (const w of s.wonders ?? []) grow(w.at, w.size);
  for (const rows of Object.values(s.extras ?? {}))
    for (const row of rows) {
      grow(row.at, row.size);
      const span = spanOf(row);
      if (span) grow(span[0], span[1]);
    }
  boxes.set(s, b);
  return b;
}

// The nearest lattice things, kept in order in plain arrays as the sweep
// finds them: no object for one it passes over.
function nearestThings(cap) {
  const secs = [];
  const idx = [];
  const gaps = [];
  let n = 0;
  return {
    offer(s, i, gap) {
      if (n === cap && gap >= gaps[n - 1]) return;
      let j = n < cap ? n++ : cap - 1;
      for (; j > 0 && gaps[j - 1] > gap; j--) {
        secs[j] = secs[j - 1];
        idx[j] = idx[j - 1];
        gaps[j] = gaps[j - 1];
      }
      secs[j] = s;
      idx[j] = i;
      gaps[j] = gap;
    },
    *rows() {
      for (let j = 0; j < n; j++) yield thingRow(secs[j], idx[j]);
    },
  };
}

function sweepThings(s, p, near, kept) {
  const t = s.things;
  if (!t?.count) return;
  const o = s.origin;
  const px = p[0] - o[0];
  const py = p[1] - o[1];
  const pz = p[2] - o[2];
  const most = (near + MOST_THING) ** 2;
  for (let i = 0; i < t.count; i++) {
    if (!WHAT_BY_KIND[t.kind[i]]) continue;
    const dx = t.at[i * 3] - px;
    const dy = t.at[i * 3 + 1] - py;
    const dz = t.at[i * 3 + 2] - pz;
    const d2 = dx * dx + dy * dy + dz * dz;
    if (d2 > most) continue;
    const gap = Math.max(0, Math.sqrt(d2) - t.size[i]);
    if (gap <= near) kept.offer(s, i, gap);
  }
}

function sweep(s, p, near, t, rowAt, out, kept) {
  for (const sys of s.systems ?? []) {
    const reach = sys.reach ?? systemReach(sys);
    const gap = gapOf(sys.at, reach, p);
    if (gap <= near) out.push(zone('system', 'system', sys, sys.at, reach, gap, null, sys.faction ?? null, sys.traffic ?? null, sys.hazard ?? null));
  }
  for (const st of s.stations ?? []) {
    const reach = st.size * STATION_REACH;
    const gap = gapOf(st.at, reach, p);
    if (gap <= near) out.push(zone('station', 'station', st, st.at, reach, gap, st.system ?? null, st.faction ?? null));
  }
  for (const w of s.wonders ?? []) {
    const what = WONDER_WHAT[w.kind];
    if (!what) continue;
    const gap = gapOf(w.at, w.size, p);
    if (gap <= near) out.push(zone('wonder', what, w, w.at, w.size, gap));
  }
  for (const [list, rows] of Object.entries(s.extras ?? {})) {
    const whatOf = EXTRA_WHAT[list];
    if (!whatOf) continue; // (a list nobody's named yet: the test names it)
    for (const row of rows) {
      const what = whatOf(row);
      if (!what) continue;
      const at = rowAt ? rowAt(row, t) : row.at;
      const gap = gapOf(at, row.size, p);
      if (gap <= near) out.push(zone('extra', what, row, at, row.size, gap, row.system ?? null, row.faction ?? null));
    }
  }
  if (cubeGap(s.origin, p) - MOST_THING <= near) sweepThings(s, p, near, kept); // (the lattice stays in its cube)
}

export function zonesAround(sectors, p, { near = ZONE.near, t = 0, rowAt = null } = {}) {
  const out = [];
  const kept = nearestThings(ZONE.things);
  for (const s of sectors instanceof Map ? sectors.values() : (sectors ?? [])) {
    if (!s?.origin || boxGap(boxOf(s), p) > near) continue;
    sweep(s, p, near, t, rowAt, out, kept);
  }
  for (const row of kept.rows()) {
    const what = WHAT_OF[row.kind];
    out.push(zone('thing', what, row, row.at, row.size, gapOf(row.at, row.size, p)));
  }
  for (const h of HANDMADE) {
    const gap = gapOf(h.at, h.reach, p);
    if (gap <= near) out.push({ ...h, gap });
  }
  // (nearest gap first; among those it's inside, the one it's deepest in)
  return out.sort((a, b) => a.gap - b.gap || far(a.at, p) - a.reach - (far(b.at, p) - b.reach));
}

// the zone of a what nearest p, by how far p is past its reach (deepest inside first), within limit
function nearest(zones, what, p, limit = Infinity) {
  let best = null;
  let bestPast = Infinity;
  for (const z of zones ?? []) {
    if (z?.what !== what) continue;
    const past = far(z.at, p) - z.reach;
    if (past <= limit && past < bestPast) {
      best = z;
      bestPast = past;
    }
  }
  return best;
}

export const systemAt = (zones, p, pad = LINK) => nearest(zones, 'system', p, pad);
export const nearestOf = (zones, what, p) => nearest(zones, what, p);

// whether a zone is near enough for what needs it
const needed = (z, p) => (z.what === 'blackhole' ? far(z.at, p) <= NEED_NEAR.blackhole * z.reach : far(z.at, p) - z.reach <= NEED_NEAR[z.what]);
const NEEDED = ['station', 'derelict', 'blackhole'];

const merchants = new Map();
const hasMerchant = (side) => {
  if (!merchants.has(side.id)) merchants.set(side.id, visitorsOf(side.id).some((c) => c.brain === 'merchant'));
  return merchants.get(side.id);
};

export function whereFor({ zones = [], ship = null, side = null, sun = false, station = false, gate = false, docked = false, jumping = false } = {}) {
  const near = [];
  if (!docked && !station && !gate) near.push('open');
  if (jumping) near.push('jump');
  if (ship) {
    const p = [ship.x, ship.y ?? 0, ship.z];
    const found = new Set();
    let cloud = false;
    for (const z of zones ?? []) {
      if (z?.what === 'nebula') cloud ||= far(z.at, p) <= z.reach;
      else if (NEEDED.includes(z?.what) && !found.has(z.what) && needed(z, p)) found.add(z.what);
    }
    for (const what of NEEDED) if (found.has(what)) near.push(what);
    if (cloud) near.push('nebula');
  }
  if (side && hasMerchant(side)) near.push('merchant');
  if (side?.police) near.push('police');
  return { sun, station, gate, near };
}
