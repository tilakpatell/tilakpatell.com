// The lattice's own creatures (shapes.js's herd and swarm), as rules: who a
// herd is (species.js's dwellers: drift whales in the reefs and the deep,
// rime rays in the ice, stone grazers among the graveyards' and the forges'
// wrecks), the same for a row every visit; a swarm's ember skitters, each on
// its own loop round the swarm; and where each is now for a ship near, as its
// kind takes one (temper.js): a slow ship paced by a whale, a fast one
// scattering the rays, a hard one charged by the biggest grazer, a boost
// through a swarm circled by its skitters. Pure (no three.js), tested in Node.
//
// HERD_PARTS: { [species]: the herd's part it's drawn in (shapes.js's) }
// SKITTERS: a swarm's skitters at most (fewer by the budget's bodies); SKITTER: one's size, of the swarm's
// herdSpecies(row) → a dweller's species id: the row's region's, picked by its seed
// createLife({ memory }) → {
//   see(at, t) → view { ship, speed, dt }: where the one looking is (map units) and how fast it goes,
//     from where it was the last time asked (a first look, a jump or a stopped clock is still)
//   herd(e, bodies, view, t) → [{ at, size, look, heading }]: each of a herd's bodies (layout.js's
//     herdBodies, `size` its length) where its kind's mood has it now, `look` a way it faces (a unit
//     vector) or null for its own heading (its nose along it)
//   swarm(e, n, view, t) → [{ at, size, look, heading }]: n skitters round a swarm, the same
//   mood(id) → the mood of the herd or swarm with that entry id (temper.js's), or null;
//   species(id) → the herd's species with that entry id, once it's been drawn, or null
// }
// Each mood is kept by the entry's id while it's near (the oldest let go past KEEP), under
// `herd:<id>` in the visit's memory (temper.js's VISIT): one shot at stays wary.

import { sectorAt } from '../../../lib/space/address.js';
import { SPECIES, dwellerOf } from '../events/species';
import { bend, createMood, sense } from '../events/temper';
import { regionOf } from '../regionOf';
import { seededRng } from './layout';

export const HERD_PARTS = Object.freeze({ whale: 'whales', ray: 'rays', grazer: 'grazers' });
export const SKITTERS = 8;
export const SKITTER = 0.03;
const KEEP = 32; // (moods kept at most: the herds and swarms near, and a few just left)
const JUMP = 2000; // (map units a second past which a move is a jump, not a flight: a pulse is 300)
const LONG = 1; // (seconds between looks past which it's a stopped clock, not a frame)
const SALT = 0x5bd1e995;
const TAU = 2 * Math.PI;
const frac = (x) => x - Math.floor(x);
const UP = Object.freeze([0, 1, 0]);

// (a second stream from a row's seed, so the pick isn't body 0's sway)
const rngOf = (row, salt = SALT) => seededRng((Number(BigInt.asUintN(32, BigInt(row?.seed ?? 1))) ^ salt) >>> 0);

export function herdSpecies(row) {
  const at = row?.at ?? [0, 0, 0];
  return dwellerOf({ region: regionOf(sectorAt(at[0], at[1], at[2])), u: rngOf(row)() });
}

export function createLife({ memory } = {}) {
  const moods = new Map(); // id → { mood, seen }
  const kinds = new Map(); // row id → species
  const view = { ship: null, speed: 0, dt: 0 };
  let last = null; // { at, t }
  const moodOf = (id, temper, t) => {
    let m = moods.get(id);
    if (!m || m.mood.temper !== temper) {
      m = { mood: createMood(temper, { id, ...(memory ? { memory } : {}) }), seen: t };
      moods.set(id, m);
      if (moods.size > KEEP) {
        let oldest = null;
        for (const [k, v] of moods) if (k !== id && (!oldest || v.seen < moods.get(oldest).seen)) oldest = k;
        moods.delete(oldest);
      }
    }
    m.seen = t;
    return m.mood;
  };
  // each member bent by the group's mood, sensed first from how near the nearest is
  const live = (mood, list, size, view, leadOf) => {
    const ship = view.ship;
    let near = Infinity;
    let nearest = 0;
    if (ship)
      list.forEach((m, i) => {
        const d = Math.hypot(m.at[0] - ship[0], m.at[1] - ship[1], m.at[2] - ship[2]);
        if (d < near) [near, nearest] = [d, i];
      });
    sense(mood, { dt: view.dt, size, near, speed: view.speed, lead: leadOf(nearest) });
    return list.map((m, i) => {
      const out = bend(mood, { at: m.at, size: m.size, i, up: UP, ahead: [Math.sin(m.heading), 0, Math.cos(m.heading)], lead: i === mood.lead }, ship, { at: [0, 0, 0], size: 1, glow: 1, look: null, sync: 0 });
      let look = out.look ? [...out.look] : null;
      // (a skitter circling you looks at your drive)
      if (mood.temper === 'seeker' && mood.lure > 0.5 && ship) {
        const d = [ship[0] - out.at[0], ship[1] - out.at[1], ship[2] - out.at[2]];
        const l = Math.hypot(...d);
        if (l > 1e-9) look = d.map((v) => v / l);
      }
      return { at: out.at, size: m.size * out.size, look, heading: m.heading };
    });
  };
  return {
    see(at, t) {
      if (!at) {
        last = null;
        view.ship = null;
        view.speed = 0;
        view.dt = 0;
        return view;
      }
      const dt = last ? t - last.t : 0;
      if (dt > 0 && dt < LONG) {
        const v = Math.hypot(at[0] - last.at[0], at[1] - last.at[1], at[2] - last.at[2]) / dt;
        view.speed = v > JUMP ? 0 : v;
        view.dt = dt;
      } else if (dt !== 0) {
        view.speed = 0;
        view.dt = 0;
      } else view.dt = 0; // (asked again in the same frame: the same speed, no time gone)
      view.ship = [at[0], at[1], at[2]];
      if (dt !== 0 || !last) last = { at: [...view.ship], t };
      return view;
    },
    herd(e, bodies, view, t = 0) {
      const row = e.row ?? e;
      if (!kinds.has(e.id)) kinds.set(e.id, herdSpecies(row));
      const temper = SPECIES[kinds.get(e.id)].temper;
      const mood = moodOf(`herd:${e.id}`, temper, t);
      const list = bodies.map((b) => ({ at: b.at, size: e.size * b.k, heading: b.heading }));
      const mean = list.reduce((a, m) => a + m.size, 0) / Math.max(1, list.length);
      // (the one that comes to you: the nearest for the curious, the biggest for the territorial)
      const biggest = list.reduce((best, m, i) => (m.size > list[best].size ? i : best), 0);
      return live(mood, list, mean, view, (nearest) => (temper === 'territorial' ? biggest : nearest));
    },
    swarm(e, n, view, t = 0) {
      const row = e.row ?? e;
      const r = rngOf(row, SALT ^ 0x2545f491);
      const size = e.size * SKITTER;
      const list = [];
      for (let i = 0; i < n; i++) {
        // (each on a loop round the swarm's middle, its own way round and as fast)
        const way = r() < 0.5 ? -1 : 1;
        const a = TAU * frac((way * t) / (14 + 20 * r()) + r());
        const d = e.size * (0.3 + 0.9 * r());
        const y = (r() - 0.5) * e.size * 0.6;
        list.push({ at: [e.at[0] + Math.cos(a) * d, e.at[1] + y, e.at[2] + Math.sin(a) * d], size, heading: Math.atan2(-Math.sin(a) * way, Math.cos(a) * way) });
      }
      return live(moodOf(`swarm:${e.id}`, SPECIES.skitter.temper, t), list, size, view, (nearest) => nearest);
    },
    mood: (id) => moods.get(`herd:${id}`)?.mood ?? moods.get(`swarm:${id}`)?.mood ?? null,
    species: (id) => kinds.get(id) ?? null,
  };
}
