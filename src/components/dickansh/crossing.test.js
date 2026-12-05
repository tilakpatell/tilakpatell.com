import { describe, expect, it } from 'vitest';
import { ARRIVE, CROSS, SWAP, arrivalAt, crossingAt, skipTo } from './crossing';

describe('the crossing', () => {
  it('is over in under three seconds, the arrival with it', () => {
    expect(CROSS + ARRIVE).toBeLessThanOrEqual(3);
    expect(CROSS + ARRIVE).toBeGreaterThanOrEqual(2);
  });
  it('pushes in all the way, the portal at full power, before the swap', () => {
    const at = crossingAt(SWAP);
    expect(at.push).toBeCloseTo(1);
    expect(at.power).toBeCloseTo(1);
    expect(at.swap).toBe(true);
    expect(crossingAt(SWAP - 0.01).swap).toBe(false);
  });
  it('hides the swap under a white veil', () => {
    expect(crossingAt(0).veil).toBe(0);
    expect(crossingAt(SWAP).veil).toBeCloseTo(1);
    expect(arrivalAt(0).veil).toBeCloseTo(1);
    expect(arrivalAt(1).veil).toBe(0);
  });
  it('never goes backwards on its way in', () => {
    let last = -1;
    for (let t = 0; t <= SWAP; t += 0.02) {
      const { push } = crossingAt(t);
      expect(push).toBeGreaterThanOrEqual(last);
      last = push;
    }
  });
  it('widens the view going in and settles it on arriving', () => {
    expect(crossingAt(SWAP).fov).toBeGreaterThan(crossingAt(0).fov);
    expect(arrivalAt(0).fov).toBeGreaterThan(arrivalAt(1).fov);
    expect(arrivalAt(1).fov).toBe(50);
  });
  it('keeps the field of view still for reduced motion, and has no streaks', () => {
    for (const t of [0, 0.5, SWAP]) {
      expect(crossingAt(t, true).fov).toBe(50);
      expect(crossingAt(t, true).streak).toBe(0);
    }
    expect(arrivalAt(0.3, true).fov).toBe(50);
  });
  it('skips to the veil, never back', () => {
    expect(skipTo(0.1)).toBeGreaterThan(0.1);
    expect(crossingAt(skipTo(0.1)).veil).toBeGreaterThan(0.6);
    expect(skipTo(SWAP)).toBe(SWAP);
  });
});
