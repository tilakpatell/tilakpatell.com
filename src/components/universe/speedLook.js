// How fast looks, after the feel: what every map the ship flies on (the
// universe map and its pocket universes, the galaxy's star systems, the
// Curve) draws of a boost, super speed, a brake and a stop, on top of
// lib/flight/speedFeel.js's levels (the lens, the post's rush, the surge, the
// rumble, the moments' flash and jolt), with one set of numbers. The owner,
// 2026-12-14: “acceleration and deceleration effects should be the same
// regardless of pocket universe”. A map keeps its own ship and the colour of
// its trail; how long a thing takes, how strong it is and the curve it
// comes and goes on are these, and no map writes its own
// (speedLook.test.js reads the scenes for it).
//
//   SPEED_LOOK
//     boosting   the boost's eased level (`look.rush`, the scenes' `streak`)
//                past which the engine's sound says boost (driveShip)
//     flare      the bloom's flare (the moments' `flash`, feltBy's), dying away
//                at `fade` a share a second, gone under `rest`, and held to
//                `fight` in a fight on any map (its boosts and hits come often:
//                a battle's flashes stacked into a strobe)
//     kick       the lens's kick (a crash's and a hit's) let go at this a second
//     dust       the dust streaming past: `least` of it at rest, all of it at the
//                cruise, eased at `rate` a share a second
//   boostingAt(streak) → whether the engine sounds the boost
//   fadeFlare(flare, dt) → the flare a frame on (1: none)
//   flareShown(flare, fighting) → the flare the post draws: held to
//     `flare.fight` while there's a fight round the ship
//   fadeKick(kick, dt) → the kick a frame on
//   dustToward(amount, speed, on, dt) → the dust a frame on (`on`: flying,
//     nothing over it, no reduced motion)
//   shakeAtLeast(feel, k): the camera's shake (lib/three/feel.js) held at
//     least at the trauma `k` asked this frame (a hit's, the rumble's)
//   readSpeed(part, ship, { held, tune, mods }) → part: the HUD's speed
//     ({ v, top, boosting }): the ship's speed against its own boost's (the
//     tune's, the tiers', times `mods`: a pickup's), boosting while the boost
//     is held past the cruise

import { SHIP, boostOf } from './ship';

export const SPEED_LOOK = Object.freeze({
  boosting: 0.3,
  flare: Object.freeze({ fade: 2.5, rest: 1.01, fight: 1.25 }),
  kick: 1.8,
  dust: Object.freeze({ least: 0.35, rate: 3 }),
});

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

export const boostingAt = (streak) => streak > SPEED_LOOK.boosting;

export function fadeFlare(flare, dt) {
  if (!(flare > 1)) return 1;
  const next = 1 + (flare - 1) * Math.exp(-dt * SPEED_LOOK.flare.fade);
  return next < SPEED_LOOK.flare.rest ? 1 : next;
}

export const flareShown = (flare, fighting) => (fighting ? Math.min(flare, SPEED_LOOK.flare.fight) : flare);

export const fadeKick = (kick, dt) => (kick > 0 ? Math.max(0, kick - dt * SPEED_LOOK.kick) : 0);

export function dustToward(amount, speed, on, dt) {
  const { least, rate } = SPEED_LOOK.dust;
  const want = on ? least + (1 - least) * clamp01(Math.abs(speed) / SHIP.cruise) : 0;
  return amount + (want - amount) * clamp01(dt * rate);
}

export function shakeAtLeast(feel, k) {
  const has = feel.state().trauma;
  if (k > has) feel.trauma(k - has);
}

export function readSpeed(part, ship, { held = false, tune = null, mods = 1 } = {}) {
  part.v = Number.isFinite(ship?.speed) ? ship.speed : 0; // (never a NaN on the HUD)
  part.top = boostOf(tune) * mods;
  part.boosting = Boolean(held) && part.v > SHIP.cruise;
  return part;
}
