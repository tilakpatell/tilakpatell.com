import { describe, expect, it } from 'vitest';
import { Euler, MathUtils, Quaternion, Vector3 } from 'three';
import { camFollowK } from './flight';
import { createChaseFollow } from './chaseFollow';

const turnAxis = new Vector3(0.2, 1, -0.3).normalize();
const turnRate = MathUtils.degToRad(100);
const start = new Quaternion().setFromEuler(new Euler(-0.6, 3.05, 0.4, 'YXZ'));

function fly(frameTimes, rate) {
  const camera = start.clone();
  const follow = createChaseFollow(camera);
  const ship = start.clone();
  let elapsed = 0;
  for (const dt of frameTimes) {
    elapsed += dt;
    ship.setFromAxisAngle(turnAxis, elapsed * turnRate).premultiply(start);
    follow(ship, rate, dt);
  }
  return { camera, ship, follow, elapsed };
}

const cruise = (fps) => Array(3 * fps).fill(1 / fps);

describe('the chase camera following a banked turn', () => {
  it.each([camFollowK(0.5), camFollowK(), camFollowK(1, true)])('holds the same lag at a follow rate of %s on steady and uneven frames', (rate) => {
    for (const frames of [cruise(120), cruise(60), cruise(30), cruise(10), Array(18).fill([1 / 60, 0.15]).flat()]) {
      const { camera, ship, elapsed } = fly(frames, rate);
      const expectedLag = (turnRate / rate) * (1 - Math.exp(-rate * elapsed));
      expect(camera.angleTo(ship)).toBeCloseTo(expectedLag, 5);
    }
  });

  it('keeps a combined pitch, yaw and roll within a tenth of a degree of a high-refresh run', () => {
    const viewAt = (fps) => {
      const angles = new Euler(0, 0, 0, 'YXZ');
      const ship = new Quaternion();
      const camera = ship.clone();
      const follow = createChaseFollow(camera);
      for (let frame = 1; frame <= fps * 2; frame++) {
        const t = frame / fps;
        ship.setFromEuler(angles.set(0.5 * Math.sin(t * 1.1), t, 0.3 * Math.sin(2 * t)));
        follow(ship, camFollowK(), 1 / fps);
      }
      return camera;
    };
    expect(MathUtils.radToDeg(viewAt(10).angleTo(viewAt(240)))).toBeLessThan(0.1);
  });

  it('settles on a stopped ship at the chosen follow rate without crossing the heading', () => {
    const rate = camFollowK();
    const { camera, ship, follow } = fly(cruise(30), rate);
    let gap = camera.angleTo(ship);
    for (const dt of [0.1, 1 / 120, 0.15, 1 / 30]) {
      const before = camera.clone();
      follow(ship, rate, dt);
      const left = camera.angleTo(ship);
      expect(left).toBeCloseTo(gap * Math.exp(-rate * dt), 5);
      expect(before.angleTo(camera) + left).toBeCloseTo(gap, 5);
      gap = left;
    }
  });

  it('snaps across a camera cut, discards the old turn, and stays still on a paused frame', () => {
    const rate = camFollowK();
    const { camera, follow } = fly(cruise(30), rate);
    const jumped = new Quaternion().setFromEuler(new Euler(0.4, -2.8, -0.9));
    follow(jumped, rate, 0.15, true);
    expect(camera.equals(jumped)).toBe(true);
    follow(jumped, rate, 0.1);
    expect(camera.angleTo(jumped)).toBeLessThan(1e-7);
    follow(start, rate, 0);
    expect(camera.angleTo(jumped)).toBeLessThan(1e-7);
  });
});
