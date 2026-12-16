import { describe, expect, it } from 'vitest';
import { eyeOf, moveView, newView } from './view';

describe('the gaming world’s camera', () => {
  it('moves forward the way it looks, and stays on the patch', () => {
    const v = { ...newView(), yaw: 0 };
    const n = moveView(v, { forward: 1 }, 1);
    expect(n.z).toBeLessThan(v.z);
    expect(n.x).toBeCloseTo(v.x);
    expect(moveView(v, { forward: 1 }, 1e6).z).toBeGreaterThan(-1536);
  });

  it('keeps its pitch and distance in their ranges', () => {
    const v = moveView(newView(), { tilt: 100, zoom: 100 }, 1);
    expect(v.pitch).toBeLessThanOrEqual(1.45);
    expect(v.dist).toBeLessThanOrEqual(900);
  });

  it('never puts the eye under the ground', () => {
    const { eye, target } = eyeOf({ ...newView(), pitch: 0.08 }, (x) => (x > 0 ? 50 : 0));
    expect(eye[1]).toBeGreaterThanOrEqual(2);
    expect(target[1]).toBeCloseTo(1.7 + 50 * 0, 5);
  });
});
