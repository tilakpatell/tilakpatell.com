// The one way orders reach a capital ship, whoever gives them: the player at a station and the
// bridge officer (the ship's own command, while the player is away or not at that station) call the
// same `order`, so the two can never drive two different ships. Pure, no three.js; the scene steps
// the ship once a frame and draws what it says.
//
//   createShip({ length, mass, batteries = layoutFor(length), fighters = 1, flown = false }) → ship
//     (`flown`: the hull the player flies, whose helm is helm.js's flown one)
//     { helm, motion: { yawRate, pitchRate, speed, strafeSpeed, hoverSpeed }, course: { yaw, pitch, throttle, strafe, hover }, target,
//       bay, batteries: { [id]: battery }, attacks (attacks.js's), active: { [attack]: ends },
//       systems (systems.js's, a battery a system of its own), last: { type, by } | null }
//   STATION_OF: { course: 'command', target: 'command', attack: 'command', fire: 'gunnery', launch: 'hangar', land: 'hangar' }
//     the station a player must be at to give each order; the officer needs none
//   order(ship, o, now, { effects = effectsOf(ship.systems), hangar = effects.launches } = {}) → { ship, ok, why }
//     effects: what the ship still has (systems.js's effectsOf of its own systems unless a scene
//     says otherwise); hangar: whether the hangar works
//     o: { type, by: 'player' | 'officer', station (the player's), …the order's own }
//       course: { yaw, pitch, throttle, strafe, hover } (−1 … 1, −1 … 1, 0 … 1, −1 … 1, −1 … 1; what the helm steers toward)
//       target: { id, part } (what the batteries and attacks are laid on; null clears it. `part`: one
//         of the target's own systems to take it apart by, kept as ship.targetPart; null for the whole ship)
//       launch: {} and land: { mouth, fighter } (hangar.js's)
//       fire: { battery, target: { dir, small } } (a battery laid by hand; batteries.js's canFire)
//       attack: { id, facts } (one of attacks.js's ATTACKS, with the scene's facts: the target, the
//         heavy guns bearing on each beam, the side, holding over a world, a ground target)
//     why: 'station' (a player away from the order's station), 'away' (a player in the fighter giving
//       the ship's orders), 'type', 'battery' (none such), 'out' (that battery knocked out), or the
//       refusing rule's own (hangar.js's, batteries.js's, attacks.js's: 'cooldown', a system it needs,
//       'hover', 'target')
//   allWorking(ship) → effects   every system whole, every battery working
//   damage(ship, id, amount) → ship   a hit on one system (systems.js's hit)
//   stepShip(ship, dt, now, { engines = effects' turn, crews = 2 } = {}) → ship   the helm toward the
//     course on what is left of the engines, the bay's launch and landing on, every battery cooled, an
//     attack whose time is up taken off `active`, and the crews' repairs (`ship.crews`, once an end
//     has set them, over the scene's); a lost ship neither steers nor repairs
//   endShip(ship, end) → ship   the engagement's end on the ship (./outcome.js's { how, why, t }), once:
//     its orders refused by outcome.js's `refusal` from then on ('lost', 'ended'), its crews ENDS gives
//   beginShip(ship) → ship   a new engagement: the end and its crews taken off, all else as it was

import { createAttacks, ready } from './attacks';
import { cool, canFire, fire, layoutFor } from './batteries';
import { createBay, commandOf, land, launch, stepBay } from './hangar';
import { helmFor, stepHelm } from './helm';
import { createSystems, effectsOf, hit, repair } from './systems';
import { ENDS, refusal } from './outcome';

export const STATION_OF = Object.freeze({ course: 'command', target: 'command', attack: 'command', fire: 'gunnery', launch: 'hangar', land: 'hangar' });

const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, Number(x) || 0));

export function createShip({ length, mass, batteries, fighters = 1, flown = false } = {}) {
  const guns = batteries ?? layoutFor(length);
  return {
    helm: helmFor({ length, mass, flown }),
    motion: { yawRate: 0, pitchRate: 0, speed: 0, strafeSpeed: 0, hoverSpeed: 0 },
    course: { yaw: 0, pitch: 0, throttle: 0, strafe: 0, hover: 0 },
    target: null,
    targetPart: null,
    bay: createBay({ fighters }),
    batteries: Object.fromEntries(guns.map((b) => [b.id, b])),
    attacks: createAttacks(),
    active: {},
    systems: createSystems({ batteries: guns }),
    last: null,
    lastAt: null,
    end: null,
  };
}

export const allWorking = (ship) => ({ shields: true, bridge: true, turn: 1, thrust: 1, launches: true, sensors: 1, tractor: true, batteries: Object.keys(ship.batteries) });

// (when the last order was given beside it: `lastAt`, so `last` itself stays { type, by })
const done = (ship, o, patch, now) => ({ ship: { ...ship, ...patch, last: { type: o.type, by: o.by }, lastAt: now ?? null }, ok: true, why: null });
const no = (ship, why) => ({ ship, ok: false, why });

const effectsOfShip = (ship) => (ship.systems ? effectsOf(ship.systems) : allWorking(ship));

export const damage = (ship, id, amount) => ({ ...ship, systems: hit(ship.systems, id, amount) });

export function order(ship, o, now, { effects = effectsOfShip(ship), hangar = effects.launches !== false } = {}) {
  if (!o || !Object.hasOwn(STATION_OF, o.type)) return no(ship, 'type');
  const ended = refusal(ship.end, o.type, now);
  if (ended) return no(ship, ended);
  if (o.by === 'player') {
    // the player flies the fighter or stands at one station; the ship's own orders are the officer's then
    const out = commandOf(ship.bay) === 'ship';
    if (out && o.type !== 'land') return no(ship, 'away');
    if (!out && o.station !== STATION_OF[o.type]) return no(ship, 'station');
  }
  switch (o.type) {
    case 'course':
      return done(ship, o, {
        course: {
          yaw: clamp(o.yaw, -1, 1),
          pitch: clamp(o.pitch, -1, 1),
          throttle: clamp(o.throttle, 0, 1),
          strafe: clamp(o.strafe ?? 0, -1, 1),
          hover: clamp(o.hover ?? 0, -1, 1),
        },
      }, now);
    case 'target':
      return done(ship, o, { target: o.id ?? null, targetPart: o.id != null ? (o.part ?? null) : null }, now);
    case 'launch': {
      const r = launch(ship.bay, now, { hangar });
      return r.ok ? done(ship, o, { bay: r.bay }, now) : no(ship, r.why);
    }
    case 'land': {
      const r = land(ship.bay, now, o.mouth, o.fighter, { hangar });
      return r.ok ? done(ship, o, { bay: r.bay }, now) : no(ship, r.why);
    }
    case 'fire': {
      const b = ship.batteries[o.battery];
      if (!b) return no(ship, 'battery');
      if (!(effects.batteries ?? []).includes(b.id)) return no(ship, 'out');
      const can = canFire(b, now, { target: o.target });
      return can.ok ? done(ship, o, { batteries: { ...ship.batteries, [b.id]: fire(b, now) } }, now) : no(ship, can.why);
    }
    case 'attack': {
      const r = ready(ship.attacks, o.id, now, { effects, facts: { target: ship.target, ...o.facts } });
      return r.ok ? done(ship, o, { attacks: r.attacks, active: { ...ship.active, [o.id]: r.ends } }, now) : no(ship, r.why);
    }
    default:
      return no(ship, 'type');
  }
}

export function stepShip(ship, dt, now, { engines = effectsOfShip(ship).turn, crews = 2 } = {}) {
  const batteries = {};
  for (const [id, b] of Object.entries(ship.batteries)) batteries[id] = cool(b, dt);
  const active = Object.fromEntries(Object.entries(ship.active ?? {}).filter(([, ends]) => now < ends));
  const lost = ship.end?.how === 'lost';
  // (a lost ship drifts as she was: nobody is at the helm or the repairs)
  const systems = ship.systems && !lost ? repair(ship.systems, dt, { crews: ship.crews ?? crews }) : ship.systems;
  const motion = lost ? ship.motion : stepHelm(ship.motion, ship.course, ship.helm, dt, { engines });
  return { ...ship, motion, bay: stepBay(ship.bay, now), batteries, active, systems };
}

export function beginShip(ship) {
  if (!ship.end) return ship;
  const rest = { ...ship, end: null };
  delete rest.crews;
  return rest;
}

export function endShip(ship, end) {
  if (ship.end || !end || !Object.hasOwn(ENDS, end.how)) return ship;
  return { ...ship, end: { how: end.how, why: end.why ?? null, t: end.t ?? 0 }, crews: ENDS[end.how].crews };
}
