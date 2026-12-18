// The way out of a great portal on the universe map, in the scene: the end
// of a crossing home (lib/emerge.js), emergeOut.js’s numbers turned into the
// ship’s flight, the camera’s view and the portal’s light. Kept beside
// scene.js, which is far past its size; it knows the ship as numbers and the
// camera as the scene’s views ({ target, quat, dist }, applyView’s).
//
// As the map places its ship (a page picked at the place a crossing comes
// out at), begin() takes the crossing, once, and puts the ship in the
// portal’s mouth, nose out: the gate home’s own mouth, or Rick’s portal stood
// open by the Rick and Morty planet (gunPortalFx.js’s, one of its own, so
// the gun’s pull never takes the ship back in), carried with the planet as
// it goes round its star. It holds there, the gate’s mouth lit, till the
// overlay’s way out begins; then the ship comes out at a rush, the gate
// flaring and dying down behind it or Rick’s portal snapping shut a second
// on, and the camera swings round it from a little ahead to the chase view
// (lib/emergeShot.js’s emergeAt, in the ship’s own frame: the chase view’s
// own way round, `base.quat`, is the ship’s, its tilt taken off, swung round
// the ship’s up by `yaw` and tilted down by the chase’s tilt and `pitch`;
// its `dist` the chase distance’s share, its target eased from the ship to
// the chase view’s own). It ends as the chase view, to the number, so the
// camera goes on with no jump. With less motion the ship is put out of the
// mouth, nose out and still, and there’s no shot.
//
// createEmergeShot({ parent, reduced, invalidate, taken }) → {
//   begin(sel) → the ship’s start ({ x, y, z, heading }), or null for an arrival like any other
//   ship(ship, dt) → the ship flown on (held, or out at a rush), while `on`
//   view(base, ship) → the camera’s view: the chase view `base` as it is, or the shot round the ship
//   take() → ms to ease the camera on to the chase view over, if a key or the stick cut the swing short (else 0)
//   frame(dt) → whether there’s still something of it to draw (Rick’s portal shutting)
//   on (it has the ship and the camera), input (the engines’), flash (the gate’s flare, 0 … 1), plan, dispose() }
//   parent: the map’s group; taken(names): lib/emerge.js’s takeEmerge (a test hands its own)

import * as THREE from 'three';
import { takeEmerge } from '../../lib/emerge';
import { EMERGE_LENGTH } from '../../lib/emergeShot';
import { CHASE } from './flight';
import { EMERGE_AT, EMERGE_OUT, createEmergeOut, emergeStart, gateFlash, shipAlong } from './emergeOut';
import { createGunPortal } from './gunPortalFx';
import { goalAt } from './ship';

const NAMES = Object.keys(EMERGE_AT);
const X_AXIS = new THREE.Vector3(1, 0, 0);
const Y_AXIS = new THREE.Vector3(0, 1, 0);
const UNTILT = new THREE.Quaternion().setFromAxisAngle(X_AXIS, CHASE.tilt);

export function createEmergeShot({ parent, reduced = false, invalidate = () => {}, taken = takeEmerge } = {}) {
  const plan = createEmergeOut();
  let unhear = null;
  let after = null; // (seconds since the way out began: the gate’s flare, Rick’s portal’s shutting)
  let gate = false; // (out of the gate: its flare)
  let flash = 0;
  // Rick’s portal: its frame carried with the planet it stands by
  let carrier = null;
  let rick = null;
  let rickAt = null; // (the planet’s place, moved in place as it goes round its star)
  let shut = false;
  const swing = new THREE.Quaternion();
  const tilt = new THREE.Quaternion();

  const standRick = (portal, place) => {
    rickAt = goalAt(place).at;
    carrier = new THREE.Group();
    carrier.name = 'emerge-portal';
    carrier.position.fromArray(rickAt);
    parent.add(carrier);
    rick = createGunPortal(carrier);
    rick.stand([0, 1, 2].map((i) => portal.at[i] - rickAt[i]), portal.normal);
    shut = false;
  };
  const dropRick = () => {
    rick?.dispose();
    carrier?.removeFromParent();
    rick = carrier = rickAt = null;
  };

  return {
    plan,
    begin(sel) {
      const got = taken(NAMES);
      if (!got) return null;
      const start = EMERGE_AT[got.name] === sel ? emergeStart(got.name) : null;
      if (!start) return null; // (taken, so a later visit isn’t taken for it; but not out here)
      if (reduced) return start.ship;
      plan.begin(got.name);
      gate = got.name === 'gatehome';
      after = null;
      if (start.portal) standRick(start.portal, start.place);
      unhear = got.onOut(() => {
        plan.out();
        after = 0;
        invalidate();
      });
      return start.ship;
    },
    ship(ship, dt, cruise) {
      const out = plan.phase === 'out';
      plan.step(dt);
      if (!out) return { ...ship, speed: 0, vy: 0, lift: 0, rate: 0, tipRate: 0, rollRate: 0 };
      return shipAlong(ship, plan.on ? plan.s : EMERGE_LENGTH, dt, cruise); // (its last step at its cruise: the pilot has it from there)
    },
    view(base, ship) {
      if (!plan.on || !ship) return base;
      const e = plan.at;
      const quat = base.quat.clone().multiply(UNTILT).multiply(swing.setFromAxisAngle(Y_AXIS, e.yaw)).multiply(tilt.setFromAxisAngle(X_AXIS, -(CHASE.tilt + e.pitch)));
      return { target: new THREE.Vector3(ship.x, ship.y, ship.z).lerp(base.target, e.look), quat, dist: base.dist * e.dist };
    },
    take() {
      return plan.take() ? EMERGE_OUT.take : 0;
    },
    frame(dt) {
      if (!plan.on && plan.coast > 0) plan.step(dt);
      if (after !== null) after += dt;
      // (lit while it’s held, flaring as it comes out and dying down)
      flash = !gate ? 0 : after === null ? 1 : gateFlash(after);
      if (gate && after !== null && flash <= 0) gate = false;
      if (!rick) return flash > 0;
      carrier.position.fromArray(rickAt);
      // (held, its swirl waits with the ship; out, it snaps shut behind it a second on, or as the pilot takes it)
      const held = plan.phase === 'held';
      if (!held && !shut && (!plan.on || plan.s >= EMERGE_OUT.shut)) {
        rick.shut();
        shut = true;
      }
      if (rick.update(held ? 0 : dt)) return true;
      dropRick();
      return false;
    },
    get on() {
      return plan.on;
    },
    get coast() {
      return plan.coast;
    },
    stopCoast() {
      plan.stopCoast();
    },
    get input() {
      return plan.input;
    },
    get flash() {
      return flash;
    },
    dispose() {
      unhear?.();
      unhear = null;
      plan.end();
      gate = false;
      flash = 0;
      dropRick();
    },
  };
}
