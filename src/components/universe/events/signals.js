// Signals out in the generated universe, as rules: a distress beacon (a
// ship stranded, its engines gone, and pirates circling: reach it and hold
// them off), a treasure signal (a cache at the end of it, sometimes
// guarded), a wormhole opening for a minute (fly in and it throws you far,
// one way, by lane 4a's one rule) and a trader hailing you (the side's
// merchant at the station nearby, where its deal is offered). Pure (no React, DOM
// or three.js); playSignals.js plays them.
//
// SIGNALS: the kinds of event the signals are (director.js's rows)
// SIGNAL = { near, cone, reach, clear, life }: a signal comes in 600 to
//   1,500 ahead of you, within a cone of acos(0.7) round the nose; you've
//   reached it within `reach`; it keeps `clear` of anything solid past its
//   size; and a call nobody answers goes quiet after `life` seconds
// signalSpot(ship, rand, solids = []) → [x, y, z] | null: a signal's place
//   along the 3D nose (lanes.js's noseFrame), from eight tries
// signalAhead(ship, solids = []) → [x, y, z] | null: a forced one's with no
//   room in the cone, SIGNAL.near[0] straight along the nose; null inside a solid
// STRANDED = { waves, gap, pack, bite, near }: two waves of two pirates, the
//   second `gap` seconds after the first is down; each pirate within `near`
//   of the stranded ship takes `bite` of its hull a second
// createStranded({ at }) → { at, phase, hull, step(dt, { you, on, cleared }) → events }
//   (`you`: the ship's [x, y, z] or null; `on`: how many pirates are on the
//   stranded ship; `cleared`: whether the wave sent is down). Phases
//   'calling' → 'defend' → 'saved' | 'lost', or 'calling' → 'gone'. Events:
//   { type: 'reached' } and { type: 'wave', n: 1 } together, { type: 'wave',
//   n: 2 }, { type: 'saved' }, { type: 'lost' }, { type: 'gone' }
// TREASURE = { reach, pay, guarded, life }: the cache opens within `reach`
//   and pays `pay` founds; `guarded` of them have pirates by them
// createTreasure({ at, rand }) → { at, guarded, phase, step(dt, { you }) → events }:
//   { type: 'reached' } within SIGNAL.reach (the cache seen, and { type:
//   'guards' } with a guarded one), { type: 'opened', pay } within its own
//   reach, { type: 'gone' } past its life unopened
// FOLLOW: what a beacon's lead (lane 4a's traitsOf(row).leads) plays: its
//   distress call is a ship stranded at the beacon, its treasure the cache
// besideBeacon(row, ship, solids = []) → [x, y, z] | null: twice the
//   beacon's size from it toward the ship, clear of every solid but the
//   beacon itself; null when that isn't clear
// WORMHOLE = { life, r, ahead, side, clear }: it holds open `life` seconds,
//   `r` across its throat (the rift's own mesh, three times the size), and
//   opens `ahead` along the nose and `side` off it (twice its size: flying
//   on, you pass it by; steer and you dive in), `clear` past anything solid
// wormholeSpot(ship, rand, solids = []) → [x, y, z] | null: where, from
//   eight tries; null with no room
// wormholeFrom(universe, ship, n) → { seed, sector: [sx, sy, sz] }: what
//   lane 4a's wormholeExit takes for the visit's nth event of a sector (no
//   exit rule of this lane's: the throw is 4a's)
// sectorsApart(a, b) → how many sectors apart two are, straight across,
//   rounded (as wormholeExit measures its 30 to 80)
// TRADER.near: how far past a station’s reach it can still radio a deal.
//   The merchant waits at a berth above its station, NPC.park clear.
// traderPlan({ side, zones, ship }) → { npc, station: { id, name, at }, at:
//   { x, y, z } } | null: the side's merchant (its visitor with the
//   'merchant' brain), the nearest station zone and where the merchant
//   comes in; null with no side, ship, merchant or station near

import { sectorAt, sectorKey } from '../../../lib/space/address.js';
import { hash64 } from '../../expanse/shared/gen';
import { clearance, noseFrame } from '../lanes';
import { NPC } from '../npcs/brains/common';
import { visitorsOf } from '../npcs/index';

export const SIGNALS = Object.freeze(['stranded', 'treasure', 'wormhole', 'trader']);
export const SIGNAL = Object.freeze({ near: Object.freeze([600, 1500]), cone: 0.7, reach: 40, clear: 120, life: 300 });
export const STRANDED = Object.freeze({ waves: 2, gap: 20, pack: 2, bite: 0.012, near: 30 });
export const TREASURE = Object.freeze({ reach: 25, pay: 5, guarded: 0.3, life: 300 });
export const FOLLOW = Object.freeze({ distress: 'stranded', treasure: 'treasure' });
export const WORMHOLE = Object.freeze({ life: 60, r: 12, ahead: Object.freeze([120, 220]), side: 24, clear: 18 });
export const TRADER = Object.freeze({ near: 30000 });
const TRIES = 8;

const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
// clear of every solid by its size and SIGNAL.clear (but the one `skip` names)
const clearOf = (p, solids, skip = null) => solids.every((o) => (skip !== null && o.id === skip) || far(p, o.at) > o.r + SIGNAL.clear);

export function signalSpot(ship, rand, solids = []) {
  const { f, r, u } = noseFrame(ship);
  for (let i = 0; i < TRIES; i++) {
    const d = SIGNAL.near[0] + rand() * (SIGNAL.near[1] - SIGNAL.near[0]);
    const c = 1 - rand() * (1 - SIGNAL.cone); // (the cosine off the nose)
    const s = Math.sqrt(1 - c * c);
    const a = rand() * Math.PI * 2;
    const p = [0, 1, 2].map((k) => [ship.x, ship.y ?? 0, ship.z][k] + (f[k] * c + (r[k] * Math.cos(a) + u[k] * Math.sin(a)) * s) * d);
    if (clearOf(p, solids)) return p;
  }
  return null;
}

// (forced with no room in the cone: the nearest it comes, straight along the
// nose, unless that's inside something)
export function signalAhead(ship, solids = []) {
  const { f } = noseFrame(ship);
  const p = [0, 1, 2].map((k) => [ship.x, ship.y ?? 0, ship.z][k] + f[k] * SIGNAL.near[0]);
  return solids.some((o) => far(p, o.at) < o.r) ? null : p;
}

// A disabled ship waits at its signal, already facing the way it can fly out when rescued.
export function strandedPath(at, ship, solids) {
  const { r, u, f } = noseFrame(ship);
  for (const dir of [r, u, f]) {
    for (const sign of [1, -1]) {
      const path = [0, SIGNAL.clear / 2, SIGNAL.clear].map((d) => at.map((v, k) => v + sign * d * dir[k]));
      if (clearance(path, solids) > 4) return path;
    }
  }
  return null;
}

export function createStranded({ at }) {
  let age = 0;
  let wave = 0;
  let down = null; // (its age when the wave sent was down)
  const call = {
    at,
    phase: 'calling',
    hull: 1,
    step(dt, { you = null, on = 0, cleared = false } = {}) {
      age += dt;
      if (call.phase === 'calling') {
        if (you && far(you, at) <= SIGNAL.reach) {
          call.phase = 'defend';
          wave = 1;
          return [{ type: 'reached' }, { type: 'wave', n: 1 }]; // (this step's `cleared` was before the wave)
        }
        if (age <= SIGNAL.life) return [];
        call.phase = 'gone';
        return [{ type: 'gone' }];
      }
      if (call.phase !== 'defend') return [];
      call.hull = Math.max(0, call.hull - on * STRANDED.bite * dt);
      if (call.hull <= 0) {
        call.phase = 'lost';
        return [{ type: 'lost' }];
      }
      if (down === null && cleared) {
        if (wave >= STRANDED.waves) {
          call.phase = 'saved';
          return [{ type: 'saved' }];
        }
        down = age;
      }
      if (down === null || age - down < STRANDED.gap) return [];
      down = null;
      wave += 1;
      return [{ type: 'wave', n: wave }];
    },
  };
  return call;
}

export function createTreasure({ at, rand = Math.random }) {
  let age = 0;
  const cache = {
    at,
    guarded: rand() < TREASURE.guarded,
    phase: 'calling',
    step(dt, { you = null } = {}) {
      age += dt;
      const out = [];
      const d = you ? far(you, at) : Infinity;
      if (cache.phase === 'calling' && d <= SIGNAL.reach) {
        cache.phase = 'found';
        out.push({ type: 'reached' });
        if (cache.guarded) out.push({ type: 'guards' });
      }
      if (cache.phase === 'found' && d <= TREASURE.reach) {
        cache.phase = 'opened';
        out.push({ type: 'opened', pay: TREASURE.pay });
      } else if ((cache.phase === 'calling' || cache.phase === 'found') && age > TREASURE.life) {
        cache.phase = 'gone';
        out.push({ type: 'gone' });
      }
      return out;
    },
  };
  return cache;
}

export function besideBeacon(row, ship, solids = []) {
  if (!row?.at || !ship) return null;
  const v = [ship.x - row.at[0], (ship.y ?? 0) - row.at[1], ship.z - row.at[2]];
  const l = Math.hypot(v[0], v[1], v[2]);
  const dir = l > 1e-6 ? v.map((c) => c / l) : [0, 1, 0];
  const k = 2 * (row.size ?? 0);
  const p = row.at.map((c, i) => c + dir[i] * k);
  return clearOf(p, solids, row.id ?? null) ? p : null;
}

export function wormholeSpot(ship, rand, solids = []) {
  const { f, r } = noseFrame(ship);
  const at = [ship.x, ship.y ?? 0, ship.z];
  const first = rand() < 0.5 ? -1 : 1;
  for (let i = 0; i < TRIES; i++) {
    const d = WORMHOLE.ahead[0] + rand() * (WORMHOLE.ahead[1] - WORMHOLE.ahead[0]);
    const s = (i % 2 ? -first : first) * WORMHOLE.side;
    const p = at.map((v, k) => v + f[k] * d + r[k] * s);
    if (solids.every((o) => far(p, o.at) > o.r + WORMHOLE.clear)) return p;
  }
  return null;
}

export function wormholeFrom(universe, ship, n) {
  const sector = sectorAt(ship.x, ship.y ?? 0, ship.z);
  return { seed: hash64(universe, 'wormhole', sectorKey(...sector), n), sector };
}

export const sectorsApart = (a, b) => Math.round(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]));

// (each side's merchant, found once)
const merchants = new Map();
const merchantOf = (sideId) => {
  if (!merchants.has(sideId)) merchants.set(sideId, visitorsOf(sideId).find((c) => c.brain === 'merchant')?.id ?? null);
  return merchants.get(sideId);
};

export function traderPlan({ side = null, zones = [], ship = null } = {}) {
  const npc = side && merchantOf(side.id);
  if (!npc || !ship) return null;
  const p = [ship.x, ship.y ?? 0, ship.z];
  let station = null;
  let best = TRADER.near;
  for (const z of zones ?? []) {
    if (z?.what !== 'station') continue;
    const past = far(z.at, p) - z.reach;
    if (past <= best) [station, best] = [z, past];
  }
  if (!station) return null;
  const [x, y, z] = station.at;
  return { npc, station: { id: station.id, name: station.name, at: station.at }, at: { x, y: y + station.reach + NPC.park, z } };
}
