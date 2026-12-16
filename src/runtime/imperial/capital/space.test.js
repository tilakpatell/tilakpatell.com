import { describe, expect, it } from 'vitest';
import { createShip, order, stepShip } from '../../../lib/capital/orders';
import { forwardOf, fromShip, outsideFor, PITCH_MAX, stepPose, toShip, turnFromShip, turnToShip, velocityOf } from './space';

const near = (a, b) => a.forEach((v, i) => expect(v).toBeCloseTo(b[i], 9));

describe('the flown hull in space', () => {
  it('heads along −z at rest, to starboard (+x) as its yaw grows and up as it pitches', () => {
    near(forwardOf({ yaw: 0, pitch: 0 }), [0, 0, -1]);
    near(forwardOf({ yaw: Math.PI / 2, pitch: 0 }), [1, 0, 0]);
    expect(forwardOf({ yaw: 0, pitch: 0.3 })[1]).toBeGreaterThan(0);
  });

  it('carries the bow of the ship’s frame to the way it heads, and back', () => {
    const pose = { at: [100, -20, 7], yaw: 0.7, pitch: -0.2 };
    near(turnFromShip(pose, [0, 0, -1]), forwardOf(pose));
    const p = [120, 33, -410];
    near(toShip(pose, fromShip(pose, p)), p);
    near(turnToShip(pose, turnFromShip(pose, p)), p);
  });

  it('moves by the helm’s motion and no faster', () => {
    const pose = stepPose({ at: [0, 0, 0], yaw: 0, pitch: 0 }, { yawRate: 0.05, pitchRate: 0, speed: 100 }, 2);
    expect(pose.yaw).toBeCloseTo(0.1, 12);
    expect(Math.hypot(...pose.at)).toBeCloseTo(200, 9);
    near(velocityOf(pose, { speed: 50 }), forwardOf(pose).map((v) => v * 50));
  });

  it('holds its pitch inside the limit', () => {
    let pose = { at: [0, 0, 0], yaw: 0, pitch: 0 };
    for (let i = 0; i < 600; i++) pose = stepPose(pose, { yawRate: 0, pitchRate: 0.05, speed: 0 }, 0.1);
    expect(pose.pitch).toBe(PITCH_MAX);
  });

  it('turns a 1,600 m hull a few degrees a second at most, and takes minutes to full speed', () => {
    let ship = order(createShip({ length: 1600 }), { type: 'course', by: 'officer', yaw: 1, pitch: 0, throttle: 1 }, 0).ship;
    let pose = { at: [0, 0, 0], yaw: 0, pitch: 0 };
    let t = 0;
    for (; t < 60; t += 0.1) {
      ship = stepShip(ship, 0.1, t);
      pose = stepPose(pose, ship.motion, 0.1);
    }
    // a minute hard over: under 180° round, and well short of full speed
    expect(pose.yaw).toBeLessThan((3 * Math.PI) / 180 * 60 + 1e-9);
    expect(pose.yaw).toBeGreaterThan(2);
    expect(ship.motion.speed).toBeLessThan(ship.helm.speedMax * 0.5);
  });

  it('brings what lies outside the windows round as the ship turns', () => {
    const standing = { sun: [0, 0, -1], world: { dir: [1, 0, 0], radius: 0.6 } };
    const still = outsideFor({ at: [5, 5, 5], yaw: 0, pitch: 0 }, standing);
    near(still.sun, [0, 0, -1]);
    // a quarter turn to starboard: the sun that was dead ahead is on the port beam, the world that
    // was to starboard is dead ahead
    const turned = outsideFor({ at: [9000, 0, 0], yaw: Math.PI / 2, pitch: 0 }, standing);
    near(turned.sun, [-1, 0, 0]);
    near(turned.world.dir, [0, 0, -1]);
    expect(turned.world.radius).toBe(0.6);
    expect(outsideFor({ at: [0, 0, 0], yaw: 1, pitch: 0 }, { sun: [0, 1, 0], world: null }).world).toBeNull();
  });
});
