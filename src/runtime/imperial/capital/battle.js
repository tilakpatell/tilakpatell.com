// The fight round the flown ship, as plain state: who is out there, and every bolt in flight. Pure,
// no three.js; metres and seconds in space (./space.js's). The state is changed in place (a fight
// holds hundreds of bolts: nothing is copied a frame) and stepped once a frame; what happened in a
// step comes back as events for whoever draws it.
//
//   createBattle() → battle: { foes: [foe], bolts: [bolt], time }
//   addFoe(battle, { id, kind, small = false, at, velocity = [0, 0, 0], radius, hull, shields = 0, orbit })
//     a foe: a ship (struck anywhere inside its radius) or a fighter (`small`); `orbit`
//     ({ round: () => [x, y, z], r, rate, phase, lift }) flies it round a moving point instead of straight
//   spawnBolt(battle, { kind, at, velocity, by }) → bolt   kind: lib/capital/batteries.js's KINDS
//   stepBattle(battle, dt) → [event]   foes moved, bolts flown, hits taken
//     event: { type: 'hit' | 'kill' | 'spent', at, kind, foe, shield: bool }
//     A bolt strikes the first foe whose sphere its step crosses. An ion bolt takes shields and
//     nothing else; a heavy bolt takes shields first and hull after; a point-defence bolt harms only
//     a fighter. A bolt is spent at RANGE metres flown.
//   foeById(battle, id) → foe | null; nearest(battle, at, pick) → the nearest foe `pick` allows | null

import { KINDS } from '../../../lib/capital/batteries';

export const RANGE = 14000;

export const createBattle = () => ({ foes: [], bolts: [], time: 0 });

export function addFoe(battle, { id, kind, small = false, at, velocity = [0, 0, 0], radius, hull, shields = 0, orbit = null }) {
  const foe = { id, kind, small, at: [...at], velocity: [...velocity], radius, hull, hullMax: hull, shields, shieldsMax: shields, orbit };
  battle.foes.push(foe);
  return foe;
}

export function spawnBolt(battle, { kind, at, velocity, by = 'ship' }) {
  const bolt = { kind, at: [...at], velocity: [...velocity], by, flown: 0 };
  battle.bolts.push(bolt);
  return bolt;
}

export const foeById = (battle, id) => battle.foes.find((f) => f.id === id) ?? null;

export function nearest(battle, at, pick = () => true) {
  let best = null, d2 = Infinity;
  for (const f of battle.foes) {
    if (!pick(f)) continue;
    const d = (f.at[0] - at[0]) ** 2 + (f.at[1] - at[1]) ** 2 + (f.at[2] - at[2]) ** 2;
    if (d < d2) d2 = d, best = f;
  }
  return best;
}

function moveFoe(f, dt, time) {
  if (f.orbit) {
    const o = f.orbit;
    const c = o.round();
    const a = o.phase + o.rate * time;
    const next = [c[0] + Math.cos(a) * o.r, c[1] + (o.lift ?? 0) + Math.sin(a * 0.7) * o.r * 0.25, c[2] + Math.sin(a) * o.r];
    if (dt > 0) f.velocity = [(next[0] - f.at[0]) / dt, (next[1] - f.at[1]) / dt, (next[2] - f.at[2]) / dt];
    f.at = next;
    return;
  }
  for (let i = 0; i < 3; i++) f.at[i] += f.velocity[i] * dt;
}

// where along its step (0 … 1) a bolt first enters a foe's sphere, the foe's own motion taken off; or −1
function crosses(bolt, foe, dt) {
  const px = bolt.at[0] - foe.at[0], py = bolt.at[1] - foe.at[1], pz = bolt.at[2] - foe.at[2];
  const vx = (bolt.velocity[0] - foe.velocity[0]) * dt, vy = (bolt.velocity[1] - foe.velocity[1]) * dt, vz = (bolt.velocity[2] - foe.velocity[2]) * dt;
  const a = vx * vx + vy * vy + vz * vz;
  const b = 2 * (px * vx + py * vy + pz * vz);
  const c = px * px + py * py + pz * pz - foe.radius * foe.radius;
  if (c <= 0) return 0;
  if (a < 1e-12) return -1;
  const disc = b * b - 4 * a * c;
  if (disc < 0) return -1;
  const t = (-b - Math.sqrt(disc)) / (2 * a);
  return t >= 0 && t <= 1 ? t : -1;
}

function strike(bolt, foe) {
  const k = KINDS[bolt.kind];
  if (k.small && !foe.small) return false;
  if (k.against === 'shields') {
    foe.shields = Math.max(0, foe.shields - k.damage);
    return true;
  }
  const through = Math.max(0, k.damage - foe.shields);
  foe.shields = Math.max(0, foe.shields - k.damage);
  foe.hull = Math.max(0, foe.hull - through);
  return true;
}

export function stepBattle(battle, dt) {
  const t = Math.max(0, dt);
  const events = [];
  // (the bolts are tried against where the foes were at the step's start, each foe's motion in the test)
  const kept = [];
  for (const bolt of battle.bolts) {
    let first = null, at = 2;
    if (bolt.by === 'ship') {
      for (const foe of battle.foes) {
        const u = crosses(bolt, foe, t);
        if (u >= 0 && u < at) at = u, first = foe;
      }
    }
    if (first) {
      const where = [bolt.at[0] + bolt.velocity[0] * t * at, bolt.at[1] + bolt.velocity[1] * t * at, bolt.at[2] + bolt.velocity[2] * t * at];
      const shield = first.shields > 0;
      if (strike(bolt, first)) events.push({ type: first.hull <= 0 ? 'kill' : 'hit', at: where, kind: bolt.kind, foe: first, shield });
      else events.push({ type: 'spent', at: where, kind: bolt.kind, foe: first, shield: false });
      continue;
    }
    for (let i = 0; i < 3; i++) bolt.at[i] += bolt.velocity[i] * t;
    bolt.flown += Math.hypot(bolt.velocity[0], bolt.velocity[1], bolt.velocity[2]) * t;
    if (bolt.flown < RANGE) kept.push(bolt);
  }
  battle.bolts = kept;
  battle.time += t;
  for (const foe of battle.foes) moveFoe(foe, t, battle.time);
  if (events.some((e) => e.type === 'kill')) battle.foes = battle.foes.filter((f) => f.hull > 0);
  return events;
}
