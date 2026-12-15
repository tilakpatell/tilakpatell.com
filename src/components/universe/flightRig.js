// The universe's flight rig: what every map the ship flies on shares with the
// universe map, so it moves, is framed and feels its speed alike wherever it
// flies (the universe map, its pocket universes, the galaxy's star systems,
// the Curve). A map keeps its own places, its own drive's top speed and its
// own look; how the camera rides behind the ship, how a boost and super
// speed read, how the ship's model sits on its pose and how its engines
// answer the stick are these, read by all of them (the owner, 2026-12-10:
// the pocket universes “should use the same fundamental universe stuff like
// how the ship moves and acceleration effect”).
//
//   FLIGHT_FEEL { offset, decay, roll }: the camera's shake (lib/three/feel.js)
//   HITSTOP { crash, kill }: ms the game holds on each
//   SCRAPE_SHAKE: the shake while it scrapes along something solid (scrapeSound.js's rasp with it)
//   newView() → { target, quat, dist }: a view to write into
//   chaseViewOf(ship, camQ, { bias, pace, streak, surge, lean, size, reach, rise }, out) → view:
//     behind the ship and a little above it (above as the ship sees it), the
//     camera's own way round `camQ` (easing after the ship's: createShipFollow),
//     looking down at it by CHASE.tilt, further back the faster it goes
//     (speedFeel's eased `pace`), in the boost's `streak` and its `surge`
//     (flight.js's chaseDist), sliding out the way it leans into a turn, and
//     closer as the pilot leans in (`lean`, seatSwap.js's stepLean); all of it
//     `size` times as far for a ship that many ship lengths long (scale.js's
//     sizeOf: the aim ahead and above it and the distance back alike, so a
//     Star Destroyer fills the view as a fighter does and is never flown from
//     inside its own stern)
//   cockpitViewOf(ship, camQ, eye, out) → view: from the pilot's seat, `eye`
//     { ahead, up } off the ship's middle, the horizon tilting with the lean
//   createShipFollow(camQ) → follow(ship, rate, dt, snap) → camQ: the camera's
//     way round eased after the ship's (chaseFollow.js), at `rate` a second
//     (flight.js's camFollowK); `snap` puts it straight on
//   feelSpeed(feel, ship, input, { pulse, dt, reduced, velocity }) → look: a
//     frame of how fast feels (lib/flight/speedFeel.js), read off the ship's
//     travel (its slide too, flightPath.js's flightVelocity, into `velocity`)
//     and along its nose, against the map's drive (its `pulse`, the space's)
//   lensOf({ look, kick, esc, plunge }) → degrees the lens widens by in flight
//   rushOf(look, blur) → the post's rush, the look's blur times the visitor's
//     Flight motion blur (lib/videoLook.js's universeVideo `flightBlur`)
//   poseShip(model, ship, input, { t, reduced, roll }): the model on the ship's
//     pose, bobbing a little, leaning into the turn and dipping its nose with
//     the throttle; `roll` a power's own roll on top
//   driveShip(model, exhaust, engine, ship, input, { held, spool, dt, streak, warp, on }):
//     the throttle and the afterburner to the model, the exhaust and the
//     engine's sound (`spool`: a jump spooling, flat out; the boost's sound
//     past speedLook.js's boostingAt of the boost's eased level, `streak`)
//   catchUp(ms, wallMs): handling.js's, the ship's step kept on the wall clock

import * as THREE from 'three';
import { CHASE, camFollowK, chaseDist } from './flight';
import { OVERDRIVE, SHIP } from './ship';
import { flightVelocity } from './flightPath';
import { createChaseFollow } from './chaseFollow';
import { boostingAt } from './speedLook';
import { SEAT_LEAN } from '../../lib/flight/seatSwap';

export { catchUp } from './handling';

export const FLIGHT_FEEL = { offset: 0.09, decay: 1.4, roll: 0 };
export const HITSTOP = { crash: 90, kill: 60 };
export const SCRAPE_SHAKE = 0.12; // the camera's shake while the ship scrapes along a solid (a rock's bump is 0.9)

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const clamp01 = (v) => clamp(v, 0, 1);
const NO_BIAS = [0, 0, 0];
const TILT = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -CHASE.tilt); // looking down at the ship a little
const Z_AXIS = new THREE.Vector3(0, 0, 1);
const lean = new THREE.Quaternion();
const f = new THREE.Vector3();
const u = new THREE.Vector3();
const r = new THREE.Vector3();
const p = new THREE.Vector3();

export const newView = () => ({ target: new THREE.Vector3(), quat: new THREE.Quaternion(), dist: 1 });

export function chaseViewOf(ship, camQ, { bias = NO_BIAS, pace = 0, streak = 0, surge = 0, lean: leanIn = 0, size = 1, reach = 1, rise = 1 } = {}, out = newView()) {
  const k = size > 0 ? size : 1; // (a fighter's for no size, or one that isn't)
  // (and a fighter's framing for none of its own: scale.js's CHASE_FIT, a capital ship flown from nearer with the aim on its hull)
  const far = reach > 0 ? reach : 1;
  const over = rise >= 0 ? rise : 1;
  f.set(0, 0, -1).applyQuaternion(camQ);
  u.set(0, 1, 0).applyQuaternion(camQ);
  r.set(1, 0, 0).applyQuaternion(camQ);
  out.target
    .set(ship.x + bias[0], ship.y + bias[1], ship.z + bias[2])
    .addScaledVector(f, CHASE.ahead * k)
    .addScaledVector(u, CHASE.up * k * over)
    .addScaledVector(r, (ship.lean || 0) * 0.45 * k);
  out.quat.copy(camQ).multiply(TILT);
  out.dist = chaseDist({ speed: pace, boost: SHIP.boost, streak, surge }) * (1 - SEAT_LEAN * leanIn) * k * far;
  return out;
}

export function cockpitViewOf(ship, camQ, eye, out = newView()) {
  out.quat.copy(camQ).multiply(lean.setFromAxisAngle(Z_AXIS, -(ship.lean || 0) * 0.85));
  out.target.set(0, eye.up, -eye.ahead).applyQuaternion(camQ).add(p.set(ship.x, ship.y, ship.z)).addScaledVector(f.set(0, 0, -1).applyQuaternion(out.quat), 1);
  out.dist = 1;
  return out;
}

export function createShipFollow(camQ) {
  const turn = createChaseFollow(camQ);
  const shipQ = new THREE.Quaternion();
  const euler = new THREE.Euler(0, 0, 0, 'YXZ');
  return (ship, rate, dt, snap = false) => {
    shipQ.setFromEuler(euler.set(ship.pitch || 0, ship.heading, -(ship.bank || 0), 'YXZ'));
    turn(shipQ, rate, dt, snap);
    return camQ;
  };
}
export { camFollowK };

export const feelSpeed = (feel, ship, input, { pulse = SHIP.pulse, dt, reduced = false, velocity = [0, 0, 0] }) =>
  feel.step({ speed: flightVelocity(ship, velocity), along: ship.speed, cruise: SHIP.cruise, boost: SHIP.boost, top: pulse * OVERDRIVE, pressing: Boolean(input.boost) && input.throttle > 0, dt, reduced });

export const lensOf = ({ look, kick = 0, esc = 0, plunge = 0 }) => look.fov + esc + 4 * kick * (1 - kick * 0.5) + 18 * plunge ** 2;

export const rushOf = (look, blur = 1) => look.blur * blur;

export function poseShip(m, ship, input, { t = 0, reduced = false, roll = 0 } = {}) {
  m.update(t);
  m.group.position.set(ship.x, ship.y + (reduced ? 0 : Math.sin(t * 2.1) * 0.012 / Math.max(1, Number.isFinite(m.size) ? m.size : 1) ** 0.25), ship.z);
  // which way round it is, exactly (loops, rolls, upside down); inside
  // that, the lean into a turn and a dip of the nose with the throttle
  m.group.rotation.set(ship.pitch || 0, ship.heading, -(ship.bank || 0), 'YXZ');
  // (both a fighter's, and less the longer the hull, by the root of its size: a fighter's nod on the 1.6 km Star
  // Destroyer swung its bow some 50 m up and down at a touch of the throttle, the owner's “animation of up and down”,
  // 2026-12-15. The nod eases in, `m.nod`, where it was there the frame the throttle moved)
  const heft = 1 / Math.sqrt(Math.max(1, Number.isFinite(m.size) ? m.size : 1));
  const want = reduced ? 0 : clamp(-(input.throttle ?? 0) * 0.06, -0.08, 0.08) * heft;
  const dt = Number.isFinite(m.posedAt) ? clamp(t - m.posedAt, 0, 0.1) : 1;
  m.posedAt = t;
  m.nod = Number.isFinite(m.nod) ? m.nod + (want - m.nod) * Math.min(1, dt * 6) : want;
  m.pivot.rotation.set(m.nod, 0, -(ship.lean || 0) * heft - roll);
}

export function driveShip(m, exhaust, engine, ship, input, { held = false, spool = 0, dt = 0, streak = 0, warp = 0, on = true } = {}) {
  const drive = Math.max(spool, held ? 0 : clamp01(input.throttle ?? 0));
  const afterburner = Math.max(spool, input.boost ? drive : 0);
  m.setThrottle(drive);
  exhaust?.set(drive, afterburner);
  // the model's own moving parts with the throttle and the stick (the tiers' scanner dish turning)
  m.drive?.(dt, { throttle: drive, boost: afterburner > 0, turn: input.turn || 0, climb: input.climb || 0 });
  // (the engine hears the stick and the boost's and super speed's eased levels: engineMix.js, the same on every map)
  engine?.set({ speed: ship.speed, boost: boostingAt(streak) || spool > 0, on, throttle: held ? 0 : spool > 0 ? 1 : clamp(input.throttle ?? 0, -1, 1), rush: Math.max(streak, spool), warp, burning: afterburner });
  return { drive, afterburner };
}
