// The ship hurt: where each of its systems sits on the hull, which one a hit is nearest, what a hit
// does (the shields take it while they stand), who out there is shooting at what, and how far the
// sensors still see. Pure. The systems, their health, what the ship loses with each and the crews'
// repairs are lib/capital/systems.js's, through the ship's one state; this is the scene's part.
//
//   MOUNTS: { [system]: { at: [x, y, z], size } }   the core systems on the Star Destroyer's hull
//     (ship's frame, metres; measured on the model: the tower's head and its globes, the bay under
//     the keel, the drives), for a hit to be nearest to and a mark to be drawn at
//   mountsOf(ship, guns) → MOUNTS and each battery's (`battery:<id>`), at its place on the plating
//   nearestSystem(at, mounts) → system id   the system whose mount a point of the ship's frame is nearest
//   takeHit(watch, system, kind) → { system, shield, amount }   a bolt of that kind landing by that
//     system (TAKEN of its damage reaches a system of a hull this size): with the shields up they take SHIELDED of it and the system the rest through them; with
//     them down the system takes it all (an ion bolt harms shields alone)
//   SENSORS: metres the sensors see at full health; sensorReach(ship) → metres (0: blind)
//   enemyFire(watch, fight, cursor, slice) → cursor   the enemy's guns, a few foes looked at a frame:
//     a ship within GUN_RANGE fires a heavy bolt every FOE_RELOAD seconds at one of the ship's
//     systems, taken in turn down AIMS (the shields first, then what flies and fights her), from
//     one of its own guns where its model has them (the nearest few to the ship, in turn: nearGun); a
//     fighter within FIGHTER_RANGE fires its own guns at the nearest battery or the sensors, or, while the
//     ship's own fighter is out (watch.fighter) and within FIGHTER_RANGE of it, at that fighter, led
//     where it will be (lib/combat/aim.js's lead)
//   strikes(watch, fight, dt) → [event]   the enemy's bolts that have reached the system they were laid
//     on, taken out of flight and their hits taken: { type: 'struck', system, at, kind, shield }; a bolt
//     laid on the flown fighter that passed within FIGHTER_REACH of it over its last step (dt) is
//     { type: 'fighter-hit', at, kind, damage, from, by } (from: where it was fired, metres in space),
//     one that missed flies on, laid on nothing
//   outWords(ship) → what is knocked out, in a line ('' when nothing is)

import { BOLTS, gunAt, gunWorks } from './battle';
import { effectsOf } from '../../../lib/capital/systems';
import { fromShip, turnFromShip } from './space';
import { lead } from '../../../lib/combat/aim';
import { velocityOfFighter } from './sortieRules';

export const MOUNTS = Object.freeze({
  shields: Object.freeze({ at: Object.freeze([0, 120, 250]), size: 160 }),
  bridge: Object.freeze({ at: Object.freeze([0, 290, 520]), size: 60 }),
  sensors: Object.freeze({ at: Object.freeze([0, 335, 560]), size: 40 }),
  engines: Object.freeze({ at: Object.freeze([0, 0, 740]), size: 150 }),
  hangar: Object.freeze({ at: Object.freeze([0, -55, -118]), size: 90 }),
  tractor: Object.freeze({ at: Object.freeze([0, -45, -330]), size: 50 }),
});
export const SHIELDED = 0.8;
// the share of a bolt's damage that reaches a system of a hull this size (a system's 100 is not a
// ship's tonnage: at the bolt's whole 40 a line of four stripped the shields in 14 s, found in the browser)
export const TAKEN = 0.25;
export const SENSORS = 12000;
export const GUN_RANGE = 9000;
export const FIGHTER_RANGE = 1200;
export const FOE_RELOAD = 9;
export const FIGHTER_RELOAD = 2;
export const AIMS = Object.freeze(['shields', 'engines', 'bridge', 'hangar', 'sensors']);
export const REACHED = 45;
// how near a bolt laid on the flown fighter must pass it to hit (the TIE Advanced is about 9 m long)
export const FIGHTER_REACH = 8;

export function mountsOf(ship, guns = null) {
  const out = { ...MOUNTS };
  for (const b of Object.values(ship.batteries)) out[`battery:${b.id}`] = { at: guns?.[b.id] ?? b.at, size: 30 };
  return out;
}

export function nearestSystem(at, mounts = MOUNTS) {
  let best = null, least = Infinity;
  for (const [id, m] of Object.entries(mounts)) {
    const d = Math.hypot(at[0] - m.at[0], at[1] - m.at[1], at[2] - m.at[2]);
    if (d < least) least = d, best = id;
  }
  return best;
}

export function takeHit(watch, system, kind) {
  const k = BOLTS[kind] ?? BOLTS.fighter;
  const dealt = k.damage * TAKEN;
  const up = effectsOf(watch.ship().systems).shields;
  if (k.against === 'shields') {
    if (up) watch.holder.hurt('shields', dealt);
    return { system: 'shields', shield: up, amount: up ? dealt : 0 };
  }
  if (up && system !== 'shields') {
    watch.holder.hurt('shields', dealt * SHIELDED);
    watch.holder.hurt(system, dealt * (1 - SHIELDED));
    return { system, shield: true, amount: dealt * (1 - SHIELDED) };
  }
  watch.holder.hurt(system, dealt);
  return { system, shield: up, amount: dealt };
}

export const sensorReach = (ship) => SENSORS * effectsOf(ship.systems).sensors;

// the index of one of the foe's working guns on the side nearest a point: its nearest NEAR taken in turn (−1: none works)
export const NEAR = 4;
export function nearGun(foe, to, turn = 0) {
  const order = foe.guns.map((_, i) => i).filter((i) => gunWorks(foe, i)).sort((a, b) => dist(gunAt(foe, a), to) - dist(gunAt(foe, b), to));
  return order.length ? order[turn % Math.min(NEAR, order.length)] : -1;
}
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

export function enemyFire(watch, fight, cursor, slice = 2) {
  const foes = fight.battle.foes;
  if (!foes.length) return 0;
  const ship = watch.ship();
  const mounts = mountsOf(ship, fight.mounts);
  let at = cursor % foes.length;
  for (let n = 0; n < Math.min(slice, foes.length); n++, at = (at + 1) % foes.length) {
    const foe = foes[at];
    if (fight.battle.time < (foe.next ?? 0)) continue;
    const own = foe.small && watch.fighter;
    if (own && Math.hypot(own.at[0] - foe.at[0], own.at[1] - foe.at[1], own.at[2] - foe.at[2]) <= FIGHTER_RANGE) {
      // the flown fighter first: led where it will be, if it holds its course
      const to = lead(own.at, velocityOfFighter(own), foe.at, BOLTS.fighter.speed);
      const d = [to[0] - foe.at[0], to[1] - foe.at[1], to[2] - foe.at[2]];
      const len = Math.hypot(d[0], d[1], d[2]) || 1;
      foe.next = fight.battle.time + FIGHTER_RELOAD;
      fight.battle.bolts.push({ kind: 'fighter', at: [...foe.at], velocity: d.map((v) => (v / len) * BOLTS.fighter.speed), by: foe.id, aim: 'fighter', from: [...foe.at], flown: 0 });
      continue;
    }
    const range = Math.hypot(foe.at[0] - watch.pose.at[0], foe.at[1] - watch.pose.at[1], foe.at[2] - watch.pose.at[2]);
    if (range > (foe.small ? FIGHTER_RANGE : GUN_RANGE)) continue;
    let aim;
    if (foe.small) {
      // a fighter goes for the guns and the eyes: whichever battery is nearest it, or the sensors
      const local = [foe.at[0] - watch.pose.at[0], foe.at[1] - watch.pose.at[1], foe.at[2] - watch.pose.at[2]];
      const pick = Object.fromEntries(Object.entries(mounts).filter(([id]) => id.startsWith('battery:') || id === 'sensors'));
      aim = nearestSystem(local, pick);
    } else {
      foe.turn = ((foe.turn ?? -1) + 1) % AIMS.length;
      aim = AIMS[foe.turn];
    }
    const kind = foe.small ? 'fighter' : 'heavy';
    const to = fromShip(watch.pose, mounts[aim].at);
    // from one of its own guns where its model has them: of those on the side that faces the ship, in turn
    // (a ship with guns of its own and every one knocked out has nothing left to fire)
    const gun = foe.guns?.length ? nearGun(foe, watch.pose.at, foe.shot++) : null;
    if (gun === -1) continue;
    const from = gun == null ? foe.at : gunAt(foe, gun);
    const d = [to[0] - from[0], to[1] - from[1], to[2] - from[2]];
    const len = Math.hypot(d[0], d[1], d[2]) || 1;
    foe.next = fight.battle.time + (foe.small ? FIGHTER_RELOAD : FOE_RELOAD);
    fight.battle.bolts.push({ kind, side: foe.fire ?? null, at: [...from], velocity: d.map((v) => (v / len) * BOLTS[kind].speed), by: foe.id, aim, flown: 0 });
  }
  return at;
}

// the least distance from p to the segment a → b
function passed(p, a, b) {
  const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const ap = [p[0] - a[0], p[1] - a[1], p[2] - a[2]];
  const l2 = ab[0] * ab[0] + ab[1] * ab[1] + ab[2] * ab[2];
  const t = l2 > 0 ? Math.min(1, Math.max(0, (ap[0] * ab[0] + ap[1] * ab[1] + ap[2] * ab[2]) / l2)) : 0;
  return Math.hypot(ap[0] - ab[0] * t, ap[1] - ab[1] * t, ap[2] - ab[2] * t);
}

function atFighter(watch, bolt, dt, events) {
  const f = watch.fighter;
  if (!f) {
    bolt.aim = null;
    return;
  }
  const back = [bolt.at[0] - bolt.velocity[0] * dt, bolt.at[1] - bolt.velocity[1] * dt, bolt.at[2] - bolt.velocity[2] * dt];
  if (passed(f.at, back, bolt.at) <= FIGHTER_REACH) {
    events.push({ type: 'fighter-hit', at: [...f.at], kind: bolt.kind, damage: BOLTS[bolt.kind].damage, from: bolt.from ?? back, by: bolt.by });
    return true;
  }
  // gone by it: a miss flies on, laid on nothing
  const d = [f.at[0] - bolt.at[0], f.at[1] - bolt.at[1], f.at[2] - bolt.at[2]];
  if (d[0] * bolt.velocity[0] + d[1] * bolt.velocity[1] + d[2] * bolt.velocity[2] <= 0) bolt.aim = null;
}

export function strikes(watch, fight, dt = 0) {
  const events = [];
  const mounts = mountsOf(watch.ship(), fight.mounts);
  const kept = [];
  for (const bolt of fight.battle.bolts) {
    if (bolt.aim === 'fighter') {
      if (!atFighter(watch, bolt, Math.max(0, dt), events)) kept.push(bolt);
      continue;
    }
    const m = bolt.aim && mounts[bolt.aim];
    if (!m) {
      kept.push(bolt);
      continue;
    }
    const to = fromShip(watch.pose, m.at);
    const d = [to[0] - bolt.at[0], to[1] - bolt.at[1], to[2] - bolt.at[2]];
    const gone = d[0] * bolt.velocity[0] + d[1] * bolt.velocity[1] + d[2] * bolt.velocity[2] <= 0;
    if (Math.hypot(d[0], d[1], d[2]) > REACHED && !gone) {
      kept.push(bolt);
      continue;
    }
    const hit = takeHit(watch, bolt.aim, bolt.kind);
    // (the way off the plating there, in space: from the hull's middle, as the plating's mark faces; the part it met)
    const off = [m.at[0], m.at[1] - 40, m.at[2] - 200];
    const l = Math.hypot(off[0], off[1], off[2]) || 1;
    const normal = turnFromShip(watch.pose, off.map((v) => v / l));
    events.push({ type: 'struck', system: hit.system, at: to, local: m.at, kind: bolt.kind, shield: hit.shield, normal, part: hit.system, from: bolt.from ?? null });
  }
  fight.battle.bolts = kept;
  return events;
}

const NAMES = { shields: 'shields', bridge: 'bridge', engines: 'engines', hangar: 'hangar', sensors: 'sensors', tractor: 'tractor' };

export function outWords(ship) {
  const core = Object.keys(NAMES).filter((id) => ship.systems[id]?.out).map((id) => NAMES[id]);
  const guns = Object.keys(ship.systems).filter((id) => id.startsWith('battery:') && ship.systems[id].out).length;
  const all = [...core, ...(guns ? [`${guns} ${guns === 1 ? 'battery' : 'batteries'}`] : [])];
  return all.length ? `Out of action: ${all.join(', ')}` : '';
}
