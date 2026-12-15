import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { CHASE, chaseDist } from './flight';
import { EYE } from './cabs';
import { SHIP } from './ship';
import { SEAT_LEAN } from '../../lib/flight/seatSwap';
import { createSpeedFeel } from '../../lib/flight/speedFeel';
import { chaseViewOf, cockpitViewOf, createShipFollow, driveShip, feelSpeed, lensOf, newView, poseShip, rushOf } from './flightRig';

const ship = (o = {}) => ({ x: 1, y: 2, z: 3, heading: 0, pitch: 0, bank: 0, lean: 0, speed: SHIP.cruise, ...o });

describe('the flight rig, every map’s', () => {
  it('frames the ship from behind, a little above, back by the speed, the streak and the surge', () => {
    const camQ = new THREE.Quaternion();
    const v = chaseViewOf(ship(), camQ, { pace: SHIP.boost, streak: 1, surge: 1 });
    // (camQ level and facing -z: ahead is -z, up is +y)
    expect(v.target.x).toBeCloseTo(1);
    expect(v.target.y).toBeCloseTo(2 + CHASE.up);
    expect(v.target.z).toBeCloseTo(3 - CHASE.ahead);
    expect(v.dist).toBeCloseTo(chaseDist({ speed: SHIP.boost, boost: SHIP.boost, streak: 1, surge: 1 }));
    // (looking down at it by the tilt)
    const look = new THREE.Vector3(0, 0, -1).applyQuaternion(v.quat);
    expect(Math.asin(-look.y)).toBeCloseTo(CHASE.tilt);
  });

  it('stands off a bigger ship by its size: the aim and the distance both, so it fills the view as a fighter does', () => {
    const camQ = new THREE.Quaternion();
    const one = chaseViewOf(ship(), camQ, { pace: SHIP.boost, streak: 1 });
    const dist = one.dist;
    const big = chaseViewOf(ship(), camQ, { pace: SHIP.boost, streak: 1, size: 3.5 });
    expect(big.dist).toBeCloseTo(dist * 3.5);
    expect(big.target.y).toBeCloseTo(2 + CHASE.up * 3.5);
    expect(big.target.z).toBeCloseTo(3 - CHASE.ahead * 3.5);
    // (a capital ship's own framing: nearer by its reach, the aim lower over it by its rise, nothing else moved)
    const near = chaseViewOf(ship(), camQ, { pace: SHIP.boost, streak: 1, size: 3.5, reach: 0.58, rise: 0.14 });
    expect(near.dist).toBeCloseTo(dist * 3.5 * 0.58);
    expect(near.target.y).toBeCloseTo(2 + CHASE.up * 3.5 * 0.14);
    expect(near.target.z).toBeCloseTo(big.target.z);
    for (const reach of [undefined, 1, 0, -2, NaN]) expect(chaseViewOf(ship(), camQ, { pace: SHIP.boost, streak: 1, reach }).dist).toBeCloseTo(dist);
    for (const rise of [undefined, 1, -2, NaN]) expect(chaseViewOf(ship(), camQ, { pace: SHIP.boost, streak: 1, rise }).target.y).toBeCloseTo(one.target.y);
    // (no size, or a size that isn't one, is a fighter's)
    for (const size of [undefined, 1, 0, -2, NaN]) expect(chaseViewOf(ship(), camQ, { pace: SHIP.boost, streak: 1, size }).dist).toBeCloseTo(dist);
  });

  it('comes in as the pilot leans in, and writes into the view it’s given', () => {
    const out = newView();
    const v = chaseViewOf(ship(), new THREE.Quaternion(), { lean: 1 }, out);
    expect(v).toBe(out);
    expect(v.dist).toBeCloseTo(chaseDist({ boost: SHIP.boost }) * (1 - SEAT_LEAN));
  });

  it('sits the pilot’s eye a little ahead of the middle and above it', () => {
    const v = cockpitViewOf(ship(), new THREE.Quaternion(), EYE);
    expect(v.dist).toBe(1);
    expect(v.target.y).toBeCloseTo(2 + EYE.up);
    expect(v.target.z).toBeCloseTo(3 - EYE.ahead - 1);
  });

  it('eases the camera round after the ship, or puts it straight on', () => {
    const camQ = new THREE.Quaternion();
    const follow = createShipFollow(camQ);
    const turned = ship({ heading: 1 });
    follow(turned, 6.5, 1 / 60);
    const part = camQ.angleTo(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), 1));
    expect(part).toBeGreaterThan(0.5); // (a frame on, still most of the way behind)
    follow(turned, 6.5, 1 / 60, true);
    expect(camQ.angleTo(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), 1))).toBeCloseTo(0);
  });

  it('feels the speed against the map’s own drive, its slide too', () => {
    const a = createSpeedFeel();
    const b = createSpeedFeel();
    const fast = ship({ speed: 40 });
    const vel = [0, 0, 0];
    for (let i = 0; i < 60; i++) {
      feelSpeed(a, fast, { boost: true, throttle: 1 }, { pulse: 120, dt: 1 / 60, velocity: vel });
      feelSpeed(b, fast, { boost: true, throttle: 1 }, { pulse: 300, dt: 1 / 60, velocity: vel });
    }
    expect(vel[2]).toBeCloseTo(-40); // (its travel, written where it's asked)
    expect(a.look.warp).toBeGreaterThan(b.look.warp); // (the same speed is more of a smaller drive)
  });

  it('widens the lens with the look, a kick, a break-free and a plunge', () => {
    const look = { fov: 3 };
    expect(lensOf({ look })).toBe(3);
    expect(lensOf({ look, kick: 1, esc: 2, plunge: 1 })).toBeCloseTo(3 + 2 + 2 + 18);
    expect(rushOf({ blur: 0.8 }, 0.5)).toBeCloseTo(0.4);
    expect(rushOf({ blur: 0.8 })).toBeCloseTo(0.8);
  });

  it('puts the model on the pose and its engines on the stick', () => {
    const m = { update: () => {}, group: new THREE.Group(), pivot: new THREE.Group(), throttle: -1, setThrottle(k) { this.throttle = k; } };
    poseShip(m, ship({ heading: 0.5, lean: 0.2 }), { throttle: 1 }, { t: 0, reduced: true });
    expect(m.group.position.toArray()).toEqual([1, 2, 3]);
    expect(m.group.rotation.y).toBeCloseTo(0.5);
    expect(m.pivot.rotation.z).toBeCloseTo(-0.2);
    // (a capital hull barely nods with the throttle, and eases into it: the Star Destroyer's bow doesn't swing)
    const sd = { update: () => {}, group: new THREE.Group(), pivot: new THREE.Group(), size: 166 };
    poseShip(sd, ship({ lean: 0.2 }), { throttle: 0 }, { t: 0 });
    poseShip(sd, ship({ lean: 0.2 }), { throttle: 1 }, { t: 1 / 60 });
    expect(Math.abs(sd.pivot.rotation.x)).toBeLessThan(0.06 / 166 ** 0.5);
    expect(Math.abs(sd.pivot.rotation.x)).toBeGreaterThan(0);
    for (let i = 2; i < 120; i++) poseShip(sd, ship({ lean: 0.2 }), { throttle: 1 }, { t: i / 60 });
    expect(sd.pivot.rotation.x).toBeCloseTo(-0.06 / 166 ** 0.5, 4);
    expect(sd.pivot.rotation.z).toBeCloseTo(-0.2 / 166 ** 0.5, 6);
    const set = [];
    const sound = [];
    const out = driveShip(m, { set: (...a) => set.push(a) }, { set: (o) => sound.push(o) }, ship(), { throttle: 0.5, boost: true }, { streak: 1 });
    expect(out).toEqual({ drive: 0.5, afterburner: 0.5 });
    expect(set).toEqual([[0.5, 0.5]]);
    expect(m.throttle).toBe(0.5);
    expect(sound[0]).toMatchObject({ boost: true, on: true });
    expect(driveShip(m, null, null, ship(), { throttle: 0.5, boost: true }, { held: true })).toEqual({ drive: 0, afterburner: 0 });
    expect(driveShip(m, null, null, ship(), {}, { spool: 1 })).toEqual({ drive: 1, afterburner: 1 }); // (a jump spooling: flat out)
  });
});
