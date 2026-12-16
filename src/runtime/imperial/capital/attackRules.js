// The ship's heavy attacks in the scene: what the scene knows that an attack needs (lib/capital/
// attacks.js's facts: the target, the heavy guns that bear on it from each beam, whether the ship
// holds over a world, a ground target), the one order that readies it, and what each does to the
// fight while it lasts. Pure.
//
//   HOLD: the ship holds over a world at this speed or less (metres a second)
//   factsFor(watch, fight) → { target, inArc: { port, starboard }, side, holding, ground }
//     inArc: the working heavy guns of each beam whose lead bears on the target now; side: the beam
//     with more; holding: a world under the ship (fight.world) and the ship at HOLD or less;
//     ground: the ground target marked (fight.ground)
//   readyAttack(watch, fight, id, by = 'player') → { ok, why }   lib/capital/orders.js's `attack` order
//     with those facts (the player's from the command station, or the officer's); taken, its side is
//     remembered for its time (fight.sides[id])
//   stepAttacks(watch, fight) → [started]   once a frame, before the ship's fire: while an attack is
//     active it does its work through the same guns and the same orders
//       broadside: every heavy gun of its beam that bears fires as its reload allows, all at once
//       ionBarrage: every ion gun that bears
//       tractor: the target moves as the ship does (its `held`), let go when the hold ends
//       squadrons: once, the bay's squadron (SQUADRON fighters) sent at the target
//       orbitalStrike: a heavy bolt down the way to the world every STRIKE_EVERY seconds
//   attackRows(ship, now) → [{ id, label, wait }]   each attack and the seconds until it is ready (0: now)

import { ATTACKS } from '../../../lib/capital/attacks';
import { effectsOf } from '../../../lib/capital/systems';
import { addFriend, foeById, spawnBolt } from './battle';
import { boltFrom, leadOn } from './gunnery';
import { fromShip, velocityOf } from './space';
import { MOUTH } from './sortieRules';

export const HOLD = 5;
export const SQUADRON = 6;
export const STRIKE_EVERY = 1.25;

const beamOf = (battery) => (battery.facing >= 0 ? 'starboard' : 'port');

export function factsFor(watch, fight) {
  const ship = watch.ship();
  const foe = ship.target ? foeById(fight.battle, ship.target) : null;
  const works = new Set(effectsOf(ship.systems).batteries);
  const inArc = { port: 0, starboard: 0 };
  if (foe) {
    for (const b of Object.values(ship.batteries)) {
      if (b.kind !== 'heavy' || !works.has(b.id)) continue;
      if (leadOn(watch, b, foe, fight.mounts)?.bears) inArc[beamOf(b)]++;
    }
  }
  return {
    target: foe ? foe.id : null,
    inArc,
    side: inArc.port > inArc.starboard ? 'port' : 'starboard',
    holding: Boolean(fight.world) && ship.motion.speed <= HOLD,
    ground: fight.ground ?? null,
  };
}

export function readyAttack(watch, fight, id, by = 'player') {
  const facts = factsFor(watch, fight);
  const o = { type: 'attack', id, facts };
  const r = by === 'player' ? watch.give(o) : watch.holder.give({ ...o, by: 'officer' }, watch.now);
  if (r.ok) {
    fight.sides = { ...fight.sides, [id]: facts.side };
    fight.fresh = [...(fight.fresh ?? []), id];
  }
  return r;
}

// every gun of a kind (on one beam, where given) that bears on the foe, fired as the officer's order
function salvo(watch, fight, foe, kind, side = null) {
  for (const b of Object.values(watch.ship().batteries)) {
    if (b.kind !== kind || (side && beamOf(b) !== side) || b.id === fight.manned) continue;
    const aim = leadOn(watch, b, foe, fight.mounts);
    if (!aim?.bears) continue;
    const r = watch.holder.give({ type: 'fire', by: 'officer', battery: b.id, target: { dir: aim.dir, small: foe.small } }, watch.now);
    if (r.ok) spawnBolt(fight.battle, { ...boltFrom(watch, b, aim.dir, fight.mounts), by: 'ship' });
  }
}

export function stepAttacks(watch, fight) {
  const ship = watch.ship();
  const active = ship.active ?? {};
  const started = fight.fresh ?? [];
  fight.fresh = [];
  const foe = ship.target ? foeById(fight.battle, ship.target) : null;
  if (foe && active.broadside != null) salvo(watch, fight, foe, 'heavy', fight.sides?.broadside);
  if (foe && active.ionBarrage != null) salvo(watch, fight, foe, 'ion');
  // the hold: taken up on the target, and let go of whatever it held when its time is up
  for (const f of fight.battle.foes) if (f.held && (active.tractor == null || f !== foe)) f.held = null;
  if (foe && active.tractor != null && !foe.held) foe.held = () => velocityOf(watch.pose, watch.ship().motion);
  if (foe && started.includes('squadrons')) {
    const bay = fromShip(watch.pose, MOUTH.at);
    for (let i = 0; i < SQUADRON; i++) addFriend(fight.battle, { id: `tie-${fight.battle.time.toFixed(1)}-${i + 1}`, kind: 'tie', at: [bay[0] + (i - 2.5) * 30, bay[1] - 40 - (i % 2) * 25, bay[2]], target: foe.id });
  }
  if (active.orbitalStrike != null && fight.world && watch.now >= (fight.strikeAt ?? 0)) {
    fight.strikeAt = watch.now + STRIKE_EVERY;
    // down the way to the world, from under the keel: the ship's frame, so it falls where the ship holds
    const down = fight.world.dir ?? [0, -1, 0];
    const at = fromShip(watch.pose, [MOUTH.at[0] + (Math.sin(watch.now * 7.3) * 120), MOUTH.at[1] - 10, MOUTH.at[2] + Math.cos(watch.now * 5.1) * 160]);
    const way = boltFrom(watch, { kind: 'heavy', at: MOUTH.at, id: 'strike' }, down, null).velocity;
    spawnBolt(fight.battle, { kind: 'heavy', at, velocity: way, by: 'strike' });
    fight.strikes = (fight.strikes ?? 0) + 1;
  }
  return started;
}

export const attackRows = (ship, now) => Object.entries(ATTACKS).map(([id, a]) => ({ id, label: a.label, wait: Math.max(0, Math.ceil((ship.attacks[id]?.ready ?? 0) - now)) }));
