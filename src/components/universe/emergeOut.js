// The universe map’s end of a crossing home (lib/emerge.js): out of the
// Star Wars gate from the galaxy (`gatehome`), or out of Rick’s portal from
// the Curve (`rifthome`). The overlay rides the inside while the map is made
// under its cover; the map puts the ship in the portal’s mouth, nose out,
// and holds it there till the overlay’s way out begins. Then it comes out at
// a rush, easing to its cruise (lib/emergeShot.js’s shipOut), flown here in a
// straight line as the dock’s launch flies it, while the camera swings round
// it from a little ahead to the chase view (emergeAt; emergeOutScene.js puts
// it in the map’s world), and the pilot has it. A fresh key or the stick in
// the swing cuts it short: the camera eases on to the chase view (the
// scene’s retarget) and the ship flies on as it is. Before the way out
// nothing takes it: the pilot can’t see it yet, and a key still held from
// the page before, repeating, is no fresh press. Pure, tested in Node.
//
// Where each comes out (the owner, 2026-12-10: coming home, the ship sat
// parked still, facing the portal it had just come out of, with no shot of
// it arriving):
// - out of the gate: on its front (gateway.js’s `face`, toward home, the
//   way its visitors come), level with its eye, just outside its solid:
//   flown into, that’s where a ship goes through (the scene’s 'portal'), so
//   it can come no nearer its mouth without being taken back. Its mouth is
//   bigger across than the view there, so it fills the shot behind the ship.
// - out of Rick’s portal: where a ship parks at the Rick and Morty planet,
//   facing it (ship.js’s parkAt), a portal of the gun’s stood open there
//   across its way, the ship just behind its goo, so the planet is ahead
//   once the camera is behind. (The Curve Rift’s own far end, by the Citadel,
//   is a sector away from the planet the page names, and the Rift itself
//   would have the ship back in its grab.)
//
// EMERGE_AT: { crossing: the place it comes out at, the page’s pick }
// EMERGE_OUT: its numbers (map units and seconds)
// emergeStart(name) → { place, ship: { x, y, z, heading }, portal: { at, normal } | null } | null:
//   `portal` Rick’s, as gunPortalFx.js’s spot (`normal` the way into it, against the way out)
// gateFlash(s) → 0 … 1: the gate’s mouth flaring as the ship comes out, `s` seconds on (1 held)
// shipAlong(ship, s, dt, cruise) → the ship flown on dt along its nose, at shipOut(s) of `cruise`
// createEmergeOut() → { begin(name), out(), step(dt), take() → whether a swing was cut short,
//   name, phase ('held' | 'out' | null), s, on, side, at (emergeAt now), input (what the engines are given) }

import { EMERGE_LENGTH, EMERGE_SHOT, coastAt, emergeAt, shipOut } from '../../lib/emergeShot';
import { SHIP, forward, goalAt, headingTo, noseOf, parkAt } from './ship';

export const EMERGE_AT = Object.freeze({ gatehome: 'starwars', rifthome: 'rickmorty' });

export const EMERGE_OUT = Object.freeze({
  clear: 0.3, // how far outside the gate’s solid the ship waits, past its own radius
  inside: 0.3, // how far behind Rick’s portal’s goo its middle waits (it’s 0.26 long: unseen till it comes out)
  shut: 1, // s after the way out begins that Rick’s portal snaps shut behind it
  flare: 1.3, // s the gate’s mouth takes to die down from its flare
  side: Object.freeze({ gatehome: 1, rifthome: -1 }), // the side the camera waits on (emergeAt’s `side`)
  take: 600, // ms the camera takes on to the chase view when the pilot cuts the swing short
});

const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const smooth = (x) => x * x * (3 - 2 * x);

export function emergeStart(name) {
  const place = EMERGE_AT[name];
  const p = place ? goalAt(place) : null;
  if (!p) return null;
  if (name === 'gatehome') {
    // (the gate’s front, as planets.js stands it: from its middle toward the map’s)
    const l = Math.hypot(p.at[0], p.at[2]) || 1;
    const fx = -p.at[0] / l;
    const fz = -p.at[2] / l;
    const d = p.r + SHIP.radius + EMERGE_OUT.clear;
    return { place, ship: { x: p.at[0] + fx * d, y: p.at[1], z: p.at[2] + fz * d, heading: headingTo(fx, fz) }, portal: null };
  }
  const park = parkAt(place);
  if (!park) return null;
  const [fx, fz] = forward(park.heading);
  const back = EMERGE_OUT.inside;
  return {
    place,
    ship: { x: park.x - fx * back, y: park.y, z: park.z - fz * back, heading: park.heading },
    portal: { at: [park.x, park.y, park.z], normal: [-fx, 0, -fz] },
  };
}

export const gateFlash = (s) => 1 - smooth(clamp01(s / EMERGE_OUT.flare));

export function shipAlong(ship, s, dt, cruise = SHIP.cruise) {
  const v = shipOut(s) * cruise;
  const n = noseOf(ship);
  return { ...ship, x: ship.x + n[0] * v * dt, y: ship.y + n[1] * v * dt, z: ship.z + n[2] * v * dt, speed: v, vy: n[1] * v, lift: 0, rate: 0, tipRate: 0, rollRate: 0, lean: 0, leanV: 0, slip: [0, 0, 0], side: 0 };
}

export function createEmergeOut() {
  let shot = null; // { name, side, s, out }
  let coastElapsed = null;
  return {
    // the ship put in the portal’s mouth: held there till out()
    begin(name) {
      shot = EMERGE_AT[name] ? { name, side: EMERGE_OUT.side[name] ?? 1, s: 0, out: false } : null;
      coastElapsed = null;
      return Boolean(shot);
    },
    // the overlay’s way out has begun
    out() {
      if (shot) shot.out = true;
    },
    step(dt) {
      const stepDt = Math.max(0, dt);
      if (!shot) {
        if (coastElapsed !== null) {
          coastElapsed += stepDt;
          if (coastElapsed >= EMERGE_SHOT.coast) coastElapsed = null;
        }
        return;
      }
      if (!shot.out) return;
      shot.s += stepDt;
      if (shot.s >= EMERGE_LENGTH) {
        shot = null; // (the chase view now: emergeAt’s done)
        coastElapsed = 0;
      }
    },
    take() {
      if (!shot?.out) return false;
      shot = null;
      coastElapsed = 0;
      return true;
    },
    stopCoast() {
      coastElapsed = null;
    },
    end() {
      shot = null;
      coastElapsed = null;
    },
    get name() {
      return shot?.name ?? null;
    },
    get phase() {
      return shot ? (shot.out ? 'out' : 'held') : null;
    },
    get on() {
      return Boolean(shot);
    },
    get s() {
      return shot?.s ?? 0;
    },
    get side() {
      return shot?.side ?? 1;
    },
    get coast() {
      return !shot && coastElapsed !== null ? coastAt(coastElapsed) : 0;
    },
    get at() {
      return emergeAt(shot?.s ?? 0, { side: shot?.side ?? 1 });
    },
    // (its engines lit coming out, cold held; a new one each time: fly() writes into it)
    get input() {
      return { throttle: shot?.out ? 1 : 0, turn: 0, climb: 0, roll: 0, boost: false };
    },
  };
}
