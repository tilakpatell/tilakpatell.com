import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { CHASE, FOV, chaseDist } from './flight';
import { chaseFitOf, sizeOf } from './scale';
import { EYE } from './cabs';
import { SHIP } from './ship';
import { SEAT_LEAN } from '../../lib/flight/seatSwap';
import { createSpeedFeel } from '../../lib/flight/speedFeel';
import { SPEED_FOV_MAX, chaseViewOf, cockpitViewOf, createShipFollow, driveShip, feelSpeed, lensOf, newView, poseShip, rushOf, speedFovKick } from './flightRig';

const ship = (o = {}) => ({ x: 1, y: 2, z: 3, heading: 0, pitch: 0, bank: 0, lean: 0, speed: SHIP.cruise, ...o });

describe('the flight rig, every map’s', () => {
  it('frames the ship from behind, a little above, with a small allowance for speed', () => {
    const camQ = new THREE.Quaternion();
    const v = chaseViewOf(ship(), camQ, { pace: SHIP.boost });
    // (camQ level and facing -z: ahead is -z, up is +y)
    expect(v.target.x).toBeCloseTo(1);
    expect(v.target.y).toBeCloseTo(2 + CHASE.up);
    expect(v.target.z).toBeCloseTo(3 - CHASE.ahead);
    expect(v.dist).toBeCloseTo(chaseDist({ speed: SHIP.boost, boost: SHIP.boost }));
    // (looking down at it by the tilt)
    const look = new THREE.Vector3(0, 0, -1).applyQuaternion(v.quat);
    expect(Math.asin(-look.y)).toBeCloseTo(CHASE.tilt);
  });

  it('keeps the lower engines above the flight panel on a 960 × 600 screen', () => {
    const camera = new THREE.PerspectiveCamera(FOV, 960 / 600, 0.001, 100);
    // Allow for the top navigation and the flight panel in the last 108 px.
    camera.setViewOffset(960, 600, 0, -26, 960, 600);
    const s = ship();
    for (const pace of [0, SHIP.cruise, SHIP.boost, 900]) {
      const view = chaseViewOf(s, new THREE.Quaternion(), { pace });
      camera.quaternion.copy(view.quat);
      camera.position.copy(view.target);
      camera.translateZ(view.dist);
      camera.updateMatrixWorld();
      // A reference fighter's stern, half a hull behind and just below centre.
      const engine = new THREE.Vector3(s.x, s.y - 0.035, s.z + 0.13).project(camera);
      const y = (1 - engine.y) * 300;
      expect(y).toBeGreaterThan(300);
      expect(y).toBeLessThan(480);
    }
  });

  it('keeps the Destroyer’s stern above the panel on the shorter boom', () => {
    const camera = new THREE.PerspectiveCamera(FOV, 960 / 600, 0.001, 1000);
    camera.setViewOffset(960, 600, 0, -26, 960, 600);
    const s = ship();
    const size = sizeOf('destroyer');
    for (const pace of [0, 1, 3, 110]) {
      const view = chaseViewOf(s, new THREE.Quaternion(), { pace, size, ...chaseFitOf('destroyer') });
      camera.quaternion.copy(view.quat);
      camera.position.copy(view.target);
      camera.translateZ(view.dist);
      camera.updateMatrixWorld();
      const stern = new THREE.Vector3(s.x, s.y - 0.02 * size, s.z + 0.13 * size).project(camera);
      expect((1 - stern.y) * 300).toBeLessThan(480);
    }
  });

  it('stands off a bigger ship by its size: the aim and the distance both, so it fills the view as a fighter does', () => {
    const camQ = new THREE.Quaternion();
    const one = chaseViewOf(ship(), camQ, { pace: SHIP.boost });
    const dist = one.dist;
    const big = chaseViewOf(ship(), camQ, { pace: SHIP.boost, size: 3.5 });
    expect(big.dist).toBeCloseTo(CHASE.dist * 3.5 + CHASE.speed);
    expect(big.target.y).toBeCloseTo(2 + CHASE.up * 3.5);
    expect(big.target.z).toBeCloseTo(3 - CHASE.ahead * 3.5);
    // (a capital ship's own framing: nearer by its reach, the aim nearer by the same amount and lower by its rise)
    const near = chaseViewOf(ship(), camQ, { pace: SHIP.boost, size: 3.5, reach: 0.58, rise: 0.14 });
    expect(near.dist).toBeCloseTo(big.dist * 0.58);
    expect(near.target.y).toBeCloseTo(2 + CHASE.up * 3.5 * 0.14);
    expect(near.target.z).toBeCloseTo(3 - CHASE.ahead * 3.5 * 0.58);
    for (const reach of [undefined, 1, 0, -2, NaN]) expect(chaseViewOf(ship(), camQ, { pace: SHIP.boost, reach }).dist).toBeCloseTo(dist);
    for (const rise of [undefined, 1, -2, NaN]) expect(chaseViewOf(ship(), camQ, { pace: SHIP.boost, rise }).target.y).toBeCloseTo(one.target.y);
    // (no size, or a size that isn't one, is a fighter's)
    for (const size of [undefined, 1, 0, -2, NaN]) expect(chaseViewOf(ship(), camQ, { pace: SHIP.boost, size }).dist).toBeCloseTo(dist);
  });

  it('comes in as the pilot leans in, and writes into the view it’s given', () => {
    const out = newView();
    const v = chaseViewOf(ship(), new THREE.Quaternion(), { lean: 1 }, out);
    expect(v).toBe(out);
    expect(v.dist).toBeCloseTo(chaseDist({ boost: SHIP.boost }) * (1 - SEAT_LEAN));
  });

  it('sits the pilot’s eye a little ahead of the middle and above it, with crisp 0.35 roll lean', () => {
    const v = cockpitViewOf(ship(), new THREE.Quaternion(), EYE);
    expect(v.dist).toBe(1);
    expect(v.target.y).toBeCloseTo(2 + EYE.up);
    expect(v.target.z).toBeCloseTo(3 - EYE.ahead - 1);

    const leaned = cockpitViewOf(ship({ lean: 0.4 }), new THREE.Quaternion(), EYE);
    expect(2 * Math.asin(leaned.quat.z)).toBeCloseTo(-0.4 * 0.35, 6);

    const chased = chaseViewOf(ship({ lean: 0.5 }), new THREE.Quaternion(), { pace: 0 });
    expect(chased.target.x).toBeCloseTo(1 + 0.5 * 0.28, 6);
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

  it('holds the view through rapid acceleration and braking across frame rates and ship sizes', () => {
    for (const fps of [30, 60, 120]) for (const reduced of [false, true]) {
      const feel = createSpeedFeel();
      const q = new THREE.Quaternion();
      const size = 166;
      const reach = 0.62;
      const base = CHASE.dist * size * reach;
      let last = base;
      for (const speed of [0, 3.3, 12, 0, 900, 0, -1.5, 0]) {
        const s = ship({ speed });
        for (let i = 0; i < fps / 2; i++) {
          const look = feelSpeed(feel, s, { boost: speed >= 12, throttle: Math.sign(speed) }, { reduced, dt: 1 / fps });
          const { dist } = chaseViewOf(s, q, { pace: look.pace, size, reach });
          expect(lensOf({ look })).toBe(0);
          expect(Math.abs(dist - last) / base).toBeLessThan(0.15 / fps);
          expect(dist / base).toBeLessThan(1.05);
          if (reduced) expect(dist).toBeCloseTo(base, 9);
          last = dist;
        }
      }
    }
  });

  it('keeps lens changes for a hit, a break-free and a plunge, with optional edge blur', () => {
    expect(lensOf({ kick: 1, esc: 2, plunge: 1 })).toBeCloseTo(2 + 2 + 18);
    expect(rushOf({ blur: 0.8 }, 0.5)).toBeCloseTo(0.4);
    expect(rushOf({ blur: 0.8 })).toBeCloseTo(0.8);
  });

  it('computes a subtle boost FOV widen suppressed by reduced motion or zero shake', () => {
    expect(speedFovKick({ rush: 0 })).toBe(0);
    expect(speedFovKick({ rush: 0.5 })).toBeGreaterThan(0);
    expect(speedFovKick({ rush: 1 })).toBeCloseTo(SPEED_FOV_MAX, 9);
    expect(speedFovKick({ rush: 1, reduced: true })).toBe(0);
    expect(speedFovKick({ rush: 1, feel: { shake: 0, flash: 1, pause: 1, rumble: 1 } })).toBe(0);
  });

  it('keeps the throttle pitch small and responsive even with the scenery clock stopped', () => {
    const m = { update: () => {}, group: new THREE.Group(), pivot: new THREE.Group() };
    const frame = (throttle, reduced = false) => {
      poseShip(m, ship(), { throttle }, { t: 0, dt: 1 / 60, reduced });
      return m.pivot.rotation.x;
    };
    const first = frame(1);
    expect(first).toBeLessThan(0);
    expect(first).toBeGreaterThan(-0.005);
    for (let i = 0; i < 60; i++) frame(1);
    expect(frame(1)).toBeCloseTo(-0.025, 4);
    expect(frame(-1)).toBeGreaterThan(-0.025);
    for (let i = 0; i < 60; i++) frame(0);
    expect(frame(0)).toBeCloseTo(0, 4);
    expect(frame(1, true)).toBe(0);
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
    poseShip(sd, ship({ lean: 0.2 }), { throttle: 1 }, { dt: 1 / 60 });
    expect(Math.abs(sd.pivot.rotation.x)).toBeLessThan(0.025 / 166 ** 0.5);
    expect(Math.abs(sd.pivot.rotation.x)).toBeGreaterThan(0);
    for (let i = 2; i < 120; i++) poseShip(sd, ship({ lean: 0.2 }), { throttle: 1 }, { dt: 1 / 60 });
    expect(sd.pivot.rotation.x).toBeCloseTo(-0.025 / 166 ** 0.5, 4);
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
    // Maneuvering vectors forward to exhaust only when active (turn left +1 → yaw -1)
    const mSet = [];
    driveShip(m, { set: (...a) => mSet.push(a) }, null, ship(), { throttle: 0.7, strafe: 0.8, hover: -0.4, turn: 0.5, climb: 0.2 }, {});
    expect(mSet).toEqual([[0.7, 0, 1, { strafe: 0.8, hover: -0.4, yaw: -0.5, pitch: 0.2 }]]);
    // Capital hull visual slip bank (~3°) and hover trim (~1.7°), suppressed under reduced motion
    const cap = { update: () => {}, group: new THREE.Group(), pivot: new THREE.Group(), size: 166 };
    const capIn = { throttle: 0, hull: { capital: true, cruise: 1.62 } };
    const strafing = ship({ side: 1.62 * 0.6, lift: 1.62 * 0.35 });
    for (let i = 0; i < 180; i++) poseShip(cap, strafing, capIn, { dt: 1 / 60 });
    expect(cap.pivot.rotation.z).toBeCloseTo(-0.052, 2);
    expect(cap.pivot.rotation.x).toBeCloseTo(0.03, 2);
    poseShip(cap, strafing, capIn, { dt: 1 / 60, reduced: true });
    expect(cap.pivot.rotation.z).toBeCloseTo(0, 9);
    expect(cap.pivot.rotation.x).toBeCloseTo(0, 9);
  });
});
