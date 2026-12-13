import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createCastBudget, TALK } from './budget';

// an eye at the hall's doors, looking up it toward the high table (−z)
const eye = (at = [0, 1.6, 0], look = [0, 1.6, -10]) => {
  const c = new THREE.PerspectiveCamera(60, 1.6, 0.1, 400);
  c.position.set(...at);
  c.lookAt(...look);
  c.updateMatrixWorld(true);
  return c;
};
const one = (x, z, y = 0) => {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.updateMatrixWorld(true);
  return g;
};

describe('createCastBudget', () => {
  it('steps nobody behind the eye, and the far end of the hall at a half or a quarter', () => {
    const b = createCastBudget({ tier: 'low' });
    b.frame(eye());
    expect(b.rate(one(0, 30), 1.8)).toBe(0);
    expect(b.rate(one(-3, 20), 1.8)).toBe(0);
    expect(b.rate(one(0, -30), 1.8)).toBe(0.5);
    expect(b.rate(one(0, -53), 1.8)).toBe(0.25);
    // (a little to the side, still on screen)
    expect(b.rate(one(-6, -50), 1.8)).toBeGreaterThan(0);
  });

  it('keeps whoever is near enough to be spoken to, or is speaking, at full rate', () => {
    const b = createCastBudget({ tier: 'low', near: 2 });
    b.frame(eye());
    expect(b.rate(one(0, -(TALK - 0.5)), 1.8)).toBe(1);
    expect(b.rate(one(0, -30), 1.8, true)).toBe(1);
    // (but not out of view: a line said behind you poses no one you see)
    expect(b.rate(one(0, 30), 1.8, true)).toBe(0);
  });

  it('counts a figure seen by any part of it: a tall one at the frame’s edge is still stepped', () => {
    const b = createCastBudget({ tier: 'high' });
    // looking down at the floor ahead: the feet out of the frame’s top, a head in it
    b.frame(eye([0, 1.6, 0], [0, 6, -4]));
    expect(b.rate(one(0, -1.2), 2.6)).toBe(1);
  });

  it('with no eye given, steps everyone every frame, as before the budget', () => {
    const b = createCastBudget();
    b.frame(null);
    expect(b.rate(one(0, 300), 1.8)).toBe(1);
    expect(b.rate(one(0, -300), 1.8)).toBe(1);
  });

  it('gives no more than the tier’s share full rate a frame, then a half, renewed each frame', () => {
    const b = createCastBudget({ tier: 'low', max: 2 });
    const c = eye();
    for (let frame = 0; frame < 2; frame++) {
      b.frame(c);
      const rates = [-5, -6, -7].map((z) => b.rate(one(0, z), 1.8));
      expect(rates).toEqual([1, 1, 0.5]);
    }
  });

  it('follows the eye as it turns, frame by frame', () => {
    const b = createCastBudget();
    const c = eye();
    b.frame(c);
    expect(b.rate(one(0, 20), 1.8)).toBe(0);
    c.lookAt(0, 1.6, 10);
    c.updateMatrixWorld(true);
    b.frame(c);
    expect(b.rate(one(0, 20), 1.8)).toBeGreaterThan(0);
    expect(b.rate(one(0, -20), 1.8)).toBe(0);
  });
});
