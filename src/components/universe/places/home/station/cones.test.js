import { describe, expect, it } from 'vitest';
import { CONE, LIE, createCone, knock, stepCone } from './cones';

const ROOM = { x0: -50, x1: 50, z0: -50, z1: 50 };
const settle = (cone) => {
  for (let i = 0; i < 60 * 20 && cone.moving; i++) stepCone(cone, 1 / 60, ROOM);
  return cone;
};

describe('a cone a skidding hull runs into', () => {
  it('stands where it was put until something reaches it', () => {
    const c = createCone(3, 4);
    expect(knock(c, { min: [10, 0, 10], max: [20, 3, 20] }, [0, 0, 20])).toBe(false);
    stepCone(c, 1, ROOM);
    expect([c.x, c.y, c.z, c.tilt]).toEqual([3, 0, 4, 0]);
  });

  it('is not struck by a hull that passes over it, or one standing still', () => {
    const c = createCone(0, 0);
    expect(knock(c, { min: [-5, 2, -5], max: [5, 6, 5] }, [0, 0, 20])).toBe(false);
    expect(knock(c, { min: [-5, 0.3, -5], max: [5, 6, 5] }, [0, 0, 0])).toBe(false);
  });

  it('is thrown ahead of the hull and out of its way, and comes to lie on its side on the deck', () => {
    const c = createCone(4, 0);
    expect(knock(c, { min: [-5, 0.3, -5], max: [5, 6, 5] }, [0, -0.5, 18])).toBe(true);
    expect(c.vz).toBeGreaterThan(18); // (faster than the hull: ahead of it)
    expect(c.vx).toBeGreaterThan(0); // (out, the side it stood on)
    expect(c.vy).toBeGreaterThan(0);
    let high = 0;
    for (let i = 0; i < 60 * 20 && c.moving; i++) high = Math.max(high, stepCone(c, 1 / 60, ROOM).y);
    expect(high).toBeGreaterThan(0.2);
    expect(high).toBeLessThan(3);
    expect(c.moving).toBe(false);
    expect(c.lying).toBe(true);
    expect(c.y).toBe(0);
    expect(c.z).toBeGreaterThan(5);
    expect([LIE, 2 * Math.PI - LIE]).toContainEqual(c.tilt);
  });

  it('stays in the room: a wall sends it back', () => {
    const c = createCone(48, 0);
    knock(c, { min: [40, 0, -5], max: [47.9, 4, 5] }, [25, 0, 0]);
    settle(c);
    expect(c.x).toBeLessThanOrEqual(ROOM.x1 - CONE.h / 2);
    expect(c.lying).toBe(true);
  });
});
