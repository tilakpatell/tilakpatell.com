// The rift’s last moment, played by the Curve. The crossing in from the map
// (hyperspace3d/crossing.js’s 'rift') is one cutscene across two pages
// (lib/emerge.js): the overlay rides the goo while the Curve is made under
// its cover, and the Curve plays its end. The cruiser waits where the Curve
// lets a ship in (travel.js’s arrival: beside its place, nose on it), all of
// it just inside one of Rick’s portals, whose face is the way it will fly;
// still, the pilot’s hands off it, the camera already where the shot opens
// (lib/emergeShot.js), so the overlay opens onto a picture that was there all
// along. As the overlay’s way out begins, the cruiser shoots out nose first
// at emergeShot’s rush, easing to its cruise; the camera, waiting ahead of it
// on the sun’s side (so it sees the cruiser’s lit flank), swings round behind
// it to the chase view, and the portal stays open behind it: the way home
// (below). The shot is drawn on the chase view (its yaw, pitch
// and distance round the chase camera’s own), so the chase view takes over
// with no jump, and the stick is the pilot’s again. A key, the stick or a
// touch button pressed during the swing takes it at once, the camera easing
// to the chase view in a moment; one held since before the way out began
// doesn’t (a key held through the crossing would skip the shot). With less
// motion there’s no shot: the crossing is taken all the same (a later visit
// isn’t it) and the ship waits where it comes out, still, as on the map’s
// own way out of a portal, whose numbers these keep (how deep in the goo,
// the take), so the shot reads alike on every page; the portal home then
// stands behind it where it waits (homeBehind). Pure but for shotView, which
// is three.js’s maths and no drawing.
//
// The portal home left behind. The portal it came out of is the way back to
// the map (the owner: the portal back is behind you, as you came out of it):
// once the pilot has the stick the scene takes it as its own open portal
// (homeFrom: on the scene’s clock, `to` home), flown into turned round as
// the one U opens is (travel.js’s throughPortal and homePull, the page’s
// crossing home). Its life (keepHome, each frame of flight): it takes nothing
// till the ship has been `clear` of its middle once, so the ship in its
// mouth as the shot begins, or the stick taken at once, is never pulled back
// in (the pull’s nose test would let a ship flying away go anyway; this
// holds while the ship is still in the goo); it stays open for good while
// the ship is within `keep` of it, and once the ship is further off than
// that it shuts on the gun’s own shut, as a portal left behind does (at
// that distance it is a speck, and U opens another ahead of the nose); a
// portal opened by the gun or U takes its place at once, as a portal does,
// and going through any portal or landing leaves it.
//
// EMERGE_OUT: the shot’s own numbers (below)
// createEmergeOut(take, ship, { reduced, sun }) → null (no crossing to end, or less motion: an arrival like any other) | {
//   portal, side,          the portal it comes out of (travel.js’s shape, for portalDraw.js); the camera’s side
//   frame(dt, on) → { held, s, step, began, pose, drive, coast, portal, k } | null once it’s all over:
//     `on` the pilot’s hands (handsOn); `held` the pilot’s hands kept off it, the scene moving the ship
//     (flyOut, `step` seconds of it); `s` seconds since the way out began, null while it waits under
//     the cover; `began` this frame it did; `pose` the camera’s (emergeShot’s, for shotView), null
//     for the chase view as it is; `drive` the model’s throttle and burner while held; `coast` the
//     throttle it keeps once the pilot has it back while the pilot sets none (emergeShot’s coastAt:
//     it glides on from its cruise, not braking at once); `portal` and how open it is, `k` (held
//     open: it is the way home)
//   take() → whether the pilot has it now (false while it waits under the cover)
//   dispose()
// }
// homeFrom(portal, now) → the portal home, on the scene’s clock: open, held open for good, not yet clear
// keepHome(portal, ship, now) → the portal home after a frame of flight: clear once the ship has been
//   `clear` of it, shutting once it is past `keep`; the same object when nothing changes (and any other
//   portal, the gun’s, as it is)
// homeBehind(ship, now) → with less motion, the portal home behind the ship where it waits, `behind` off
// flyOut(ship, s, dt, tune) → the ship `dt` seconds on along its nose at shipOut(s) times its cruise
// sideOf(ship, sun) → 1, the camera waits on the ship’s right, or −1, its left: the sun’s side
// handsOn(keys, stick) → the names of what the pilot is pressing (the keys held, and 'stick')
// shotView(pose, ship, camQ, view, out) → out (a camera): put where the shot’s pose has it on the chase view

import * as THREE from 'three';
import { EMERGE_LENGTH, coastAt, emergeAt, shipOut } from '../../lib/emergeShot';
import { cruiseOf, noseOf } from '../universe/ship';
import { PORTAL, portalOpen } from './travel';
import { SUN } from './places';
import { smooth } from './rules';

export const EMERGE_OUT = Object.freeze({
  inside: 0.3, // how far ahead of the cruiser’s middle the portal’s face stands: all of it (0.26 long, universe/scale.js’s LENGTH) unseen in the goo
  clear: 2, // how far from its middle the ship has to have been before the portal home takes it (its catch is 1.43)
  keep: 120, // and how far off it the portal home stays open (some 36 seconds at the cruiser’s cruise): past that it shuts
  behind: PORTAL.near, // with less motion, how far behind the waiting ship it stands
  take: 0.6, // seconds the camera takes to the chase view when the pilot takes the stick mid-swing
  most: 0.1, // seconds of the shot one frame moves it on at most (a long frame doesn’t skip the cutscene)
  burner: 1.5, // the burner lit while it’s out faster than this many cruises
});

// (on the shot’s own clock: open all the while, held open for good)
const BORN = -PORTAL.open;
const CHASE = Object.freeze({ yaw: 0, pitch: 0, dist: 1, look: 1 });
const STILL = Object.freeze({ throttle: 0, turn: 0, climb: 0, boost: false });
const OUT = Object.freeze({ throttle: 1, turn: 0, climb: 0, boost: false });
const BURNING = Object.freeze({ ...OUT, boost: true });
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const blend = (a, b, k) => ({ yaw: a.yaw + (b.yaw - a.yaw) * k, pitch: a.pitch + (b.pitch - a.pitch) * k, dist: a.dist + (b.dist - a.dist) * k, look: a.look + (b.look - a.look) * k });

export function sideOf(ship, sun = SUN.at) {
  const n = noseOf(ship);
  // (the ship’s right, level: its nose crossed with up)
  return (sun[0] - ship.x) * -n[2] + (sun[2] - ship.z) * n[0] < 0 ? -1 : 1;
}

export function flyOut(ship, s, dt, tune) {
  const speed = shipOut(s) * cruiseOf(tune);
  const n = noseOf(ship);
  return { ...ship, x: ship.x + n[0] * speed * dt, y: ship.y + n[1] * speed * dt, z: ship.z + n[2] * speed * dt, speed };
}

export function handsOn(keys, stick) {
  const on = [];
  for (const k of Object.keys(keys ?? {})) if (keys[k]) on.push(k);
  if (stick) on.push('stick');
  return on;
}

export function createEmergeOut(take, ship, { reduced = false, sun = SUN.at } = {}) {
  if (!take || reduced) return null;
  const n = noseOf(ship);
  const inside = EMERGE_OUT.inside;
  const portal = { to: 'home', at: [ship.x + n[0] * inside, ship.y + n[1] * inside, ship.z + n[2] * inside], normal: n, heading: ship.heading, born: BORN, held: Infinity };
  const side = sideOf(ship, sun);
  let heard = false;
  let s = null;
  let takenAt = null;
  let handAt = null; // (when the pilot had it back: taken, or the shot over)
  let quiet = null; // (what the pilot was already pressing as it began: only a new press takes it)
  const unhear = take.onOut(() => {
    heard = true;
  });
  const poseAt = (now) => {
    const p = emergeAt(now, { side });
    if (p.done) return null;
    if (takenAt === null) return p;
    // (from the swing as it goes on, so the camera’s speed carries into the ease: no jolt as the pilot takes it)
    const k = smooth((now - takenAt) / EMERGE_OUT.take);
    return k >= 1 ? null : blend(p, CHASE, k);
  };
  return {
    portal,
    side,
    frame(dt, on = []) {
      let began = false;
      let step = 0;
      if (s === null && heard) {
        s = 0;
        began = true;
        quiet = new Set(on);
      } else if (s !== null) {
        step = clamp(dt, 0, EMERGE_OUT.most);
        s += step;
      }
      if (s !== null && takenAt === null) {
        for (const k of [...quiet]) if (!on.includes(k)) quiet.delete(k); // (let go, a press again counts)
        if (on.some((k) => !quiet.has(k))) takenAt = s;
      }
      const held = s === null || (takenAt === null && s < EMERGE_LENGTH);
      if (!held && handAt === null) handAt = takenAt ?? EMERGE_LENGTH;
      const coast = held ? 0 : coastAt(s - handAt);
      const pose = poseAt(s ?? 0);
      if (!held && !pose && coast <= 0) return null;
      return {
        held,
        s,
        step: held ? step : 0,
        began,
        pose,
        drive: !held ? null : s === null ? STILL : shipOut(s) > EMERGE_OUT.burner ? BURNING : OUT,
        coast,
        portal,
        k: s === null ? 1 : portalOpen(portal, s),
      };
    },
    take() {
      if (s === null) return false;
      if (takenAt === null) takenAt = s;
      return true;
    },
    dispose() {
      unhear();
    },
  };
}

export function homeFrom(portal, now) {
  return { to: 'home', at: [...portal.at], normal: [...portal.normal], heading: portal.heading, born: now - PORTAL.open, held: Infinity, clear: false };
}

export function keepHome(portal, ship, now) {
  if (!portal || portal.clear === undefined) return portal;
  const d = Math.hypot(ship.x - portal.at[0], ship.y - portal.at[1], ship.z - portal.at[2]);
  let next = portal;
  if (!next.clear && d > EMERGE_OUT.clear) next = { ...next, clear: true };
  if (next.held === Infinity && d > EMERGE_OUT.keep) next = { ...next, held: Math.max(0, now - next.born) }; // (it shuts from now)
  return next;
}

export function homeBehind(ship, now) {
  const n = noseOf(ship);
  const b = EMERGE_OUT.behind;
  return homeFrom({ at: [ship.x - n[0] * b, ship.y - n[1] * b, ship.z - n[2] * b], normal: n, heading: ship.heading }, now);
}

// The shot’s pose on the chase view: the chase camera’s own turn (`view`,
// rig.js’s chaseViewOf, its look down at the ship and all) swung `yaw` round
// the ship’s up and lifted `pitch` over it, inside the camera’s way round
// (`camQ`), looking at a point `look` of the way from the ship to where the
// chase view looks, `dist` chase distances off it. At the chase pose (0, 0,
// 1, 1) it is the chase view exactly.
const Y = new THREE.Vector3(0, 1, 0);
const X = new THREE.Vector3(1, 0, 0);
const BACK = new THREE.Vector3(0, 0, 1);
const tilt = new THREE.Quaternion();
const yawQ = new THREE.Quaternion();
const pitchQ = new THREE.Quaternion();
const at = new THREE.Vector3();
const off = new THREE.Vector3();

export function shotView(pose, ship, camQ, view, out) {
  tilt.copy(camQ).invert().multiply(view.quat); // (the chase view’s turn inside the camera’s way round)
  out.quaternion.copy(camQ).multiply(yawQ.setFromAxisAngle(Y, pose.yaw)).multiply(pitchQ.setFromAxisAngle(X, -pose.pitch)).multiply(tilt);
  at.set(ship.x, ship.y, ship.z).lerp(view.target, pose.look);
  out.position.copy(at).addScaledVector(off.copy(BACK).applyQuaternion(out.quaternion), pose.dist * view.dist);
  return out;
}
