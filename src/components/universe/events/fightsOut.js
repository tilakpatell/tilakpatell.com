// Far fights out among the generated systems: a fight that burns above a
// system for a while and goes out, so wherever you fly there's one to see
// across the dark and go to, above you and below as well as ahead. Pure
// (no React, DOM or three.js), tested in Node; farFights.js draws them.
//
// A fight is a pure function of its system's seed and the shared clock
// (lane 3's spaceTime, state.spaceT in the scene), so every pilot sees the
// same fights on, and nothing of it is ever stored.
//
// FIGHTS_OUT: { every, on, share, lift, size, hot }
//   every, on  a fighting system's fight is on for `on` seconds of every
//              `every`, from a phase its seed gives
//   share      how many systems fight at all, by their hazard: a pirate
//              system most, a storm or a minefield one less, the rest seldom
//   lift       how far above the system's reach it burns, clear of its bodies
//   size, hot  the ships in it (whole) and how fierce it is (0 to 1), from its seed
// fightOf(system, t) → Fight | null: the fight at a system at t (the shared
//   clock, in seconds), null when it fights never or not now. system: a
//   sector's system, or the zone zones.js made from one (its `row`).
// Fight = { id: 'fight:<system id>', at: [x, y + reach + lift, z], size, hot, system: <its id>, name: <its name> }
// fightsAround(systems, cam, t, { max = 3, far, held = false, core = false, gone = null }) → Fight[]:
//   the nearest `max` fights on further than `far` from cam (within it the real
//   one is drawn), nearest first. systems: sector systems or zones (anything
//   but a system zone is passed over); cam: { x, y, z } or [x, y, z], in the
//   map's own frame (the scene's camLocal). far: farFights.js's FAR, passed,
//   as this file can't import three.js; it has no default. None at all while
//   a pose is held (the shared clock is 0 there, and a fight on then would
//   add a draw to the pose) or in the core (a hand-made region or the Rick
//   and Morty pocket, whose pictures stay as they are). gone(at) → true for a place no fight
//   burns: one the Maw has torn up, or past a black hole's point of no return (the scene's).
// fightCycle(system, t) → { cycle, until } while the system's fight is on at t (cycle: which of its
//   fights on the shared clock, the same count for every pilot; until: when it goes out), else null
// fightNode(system) → { id: 'node:<system id>', kind: 'beacon', at, region: null, name }:
//   where its fight burns, as a node farFights.js's pickFightNode takes

import { hash64, rngOf, systemReach } from '../../expanse/shared/gen';

export const FIGHTS_OUT = Object.freeze({
  every: 900,
  on: 240,
  share: Object.freeze({ pirates: 0.45, storm: 0.12, minefield: 0.12, none: 0.06 }),
  lift: 600,
  size: Object.freeze([6, 14]),
  hot: Object.freeze([0.4, 1]),
});

const xyz = (p) => (Array.isArray(p) ? p : [p.x, p.y, p.z]);

// What a system's seed says of its fight, worked once a system: the scene
// asks every frame, and a seeded stream is BigInt work. Kept by the sector's
// own system (a zone's row), so the zones made fresh each second share it.
const seeded = new WeakMap();
function traitsOf(system) {
  const own = system.row ?? system;
  let f = seeded.get(own);
  if (f) return f;
  const rng = rngOf(hash64(own.seed ?? own.id, 'fight'));
  const share = FIGHTS_OUT.share[own.hazard ?? 'none'] ?? FIGHTS_OUT.share.none;
  const [least, most] = FIGHTS_OUT.size;
  const [calm, fierce] = FIGHTS_OUT.hot;
  // (four draws whether it fights or not, so each keeps its place in the stream)
  f = {
    fights: rng() < share,
    phase: rng(),
    size: least + Math.floor(rng() * (most - least + 1)),
    hot: calm + rng() * (fierce - calm),
  };
  seeded.set(own, f);
  return f;
}

const isOn = (phase, t) => {
  const k = t / FIGHTS_OUT.every + phase;
  return k - Math.floor(k) < FIGHTS_OUT.on / FIGHTS_OUT.every;
};

// where a system's fight burns: straight above it, clear of everything it holds
function placeOf(system) {
  const own = system.row ?? system;
  const reach = system.reach ?? own.reach ?? systemReach(own);
  const [x, y, z] = system.at;
  return [x, (y ?? 0) + reach + FIGHTS_OUT.lift, z];
}
const nameOf = (system) => system.name ?? system.row?.name ?? null;

export function fightOf(system, t) {
  const f = traitsOf(system);
  if (!f.fights || !isOn(f.phase, t)) return null;
  return { id: `fight:${system.id}`, at: placeOf(system), size: f.size, hot: f.hot, system: system.id, name: nameOf(system) };
}

export function fightCycle(system, t) {
  const f = traitsOf(system);
  if (!f.fights) return null;
  const k = t / FIGHTS_OUT.every + f.phase;
  const into = k - Math.floor(k);
  const on = FIGHTS_OUT.on / FIGHTS_OUT.every;
  if (!(into < on)) return null;
  return { cycle: Math.floor(k), until: t + (on - into) * FIGHTS_OUT.every };
}

export function fightsAround(systems, cam, t, { max = 3, far, held = false, core = false, gone = null } = {}) {
  if (typeof far !== 'number') throw new TypeError('fightsAround needs far: how far from the camera a fight is drawn as light');
  if (held || core || max < 1) return [];
  const [cx, cy, cz] = xyz(cam);
  const kept = []; // [{ f, d }], nearest first, at most max
  for (const s of systems ?? []) {
    if (!s || (s.what && s.what !== 'system')) continue;
    const f = fightOf(s, t);
    if (!f || gone?.(f.at)) continue;
    const d = Math.hypot(f.at[0] - cx, f.at[1] - cy, f.at[2] - cz);
    if (d <= far || (kept.length === max && d >= kept[max - 1].d)) continue;
    let j = kept.length < max ? kept.length : max - 1;
    for (; j > 0 && kept[j - 1].d > d; j--) kept[j] = kept[j - 1];
    kept[j] = { f, d };
  }
  return kept.map((k) => k.f);
}

export const fightNode = (system) => ({ id: `node:${system.id}`, kind: 'beacon', at: placeOf(system), region: null, name: nameOf(system) });
