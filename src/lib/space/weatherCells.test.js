import { describe, expect, it } from 'vitest';
import { seedOf, hash, unit, frame, advect, offset, steering, KINDS, cellsNear, stages, timeNoise, dot } from './weatherCells.js';

const world = { id: 'u1:mw:0:2', r: 6625.84, spin: 1.068 };
const dir = [0.6, 0.35, Math.sqrt(1 - 0.36 - 0.1225)];

describe('the weather’s cells', () => {
  it('seeds by address and hashes the same everywhere', () => {
    expect(seedOf('u1:mw:0:2')).toBe(seedOf('u1:mw:0:2'));
    expect(seedOf('u1:mw:0:2')).not.toBe(seedOf('u1:mw:0:3'));
    expect(hash(7, 1, 2, 3)).toBe(hash(7, 1, 2, 3));
    const u = unit(hash(1, 2));
    expect(u).toBeGreaterThanOrEqual(0);
    expect(u).toBeLessThan(1);
  });

  it('keeps Astra’s frame: east, north and up at right angles, north toward +y', () => {
    const { east, north } = frame(dir);
    expect(dot(east, north)).toBeCloseTo(0, 9);
    expect(dot(east, dir)).toBeCloseTo(0, 9);
    expect(north[1]).toBeGreaterThan(0);
  });

  it('moves a point by metres and measures it back', () => {
    const R = world.r * 1000;
    const moved = advect(dir, 3000, -4000, R);
    const off = offset(dir, moved, R);
    expect(off.distance).toBeCloseTo(5000, -1);
    expect(off.east).toBeCloseTo(3000, -1);
    expect(off.north).toBeCloseTo(-4000, -1);
  });

  it('blows trades from the east, westerlies at 45°, and turns round with the spin', () => {
    expect(steering(world, [1, 0, 0], 10).east).toBeLessThan(0);
    const mid = Math.SQRT1_2;
    expect(steering(world, [mid, mid, 0], 10).east).toBeGreaterThan(0);
    expect(steering({ ...world, spin: -1 }, [1, 0, 0], 10).east).toBeGreaterThan(0);
  });

  it('deals the same cells to every client at the same second', () => {
    const steer = { east: 8, north: 2 };
    const t = 9633 * 86400 + 5000;
    const a = cellsNear(world, dir, t, KINDS.thunder, 0.5, steer, 60e3);
    const b = cellsNear(world, dir, t, KINDS.thunder, 0.5, steer, 60e3);
    expect(a.length).toBeGreaterThan(0);
    expect(b).toEqual(a);
    expect(cellsNear(world, dir, t, KINDS.thunder, 0, steer)).toEqual([]);
  });

  it('carries each cell with the wind, and ends it when its life does', () => {
    const steer = { east: 10, north: 0 };
    const t = 9633 * 86400 + 12345;
    const cells = cellsNear(world, dir, t, KINDS.thunder, 0.6, steer, 80e3);
    const c = cells.find((x) => x.life - x.age > 300);
    expect(c).toBeTruthy();
    const later = cellsNear(world, dir, t + 200, KINDS.thunder, 0.6, steer, 80e3).find((x) => x.id === c.id);
    expect(later).toBeTruthy();
    expect(later.east - c.east).toBeCloseTo(2000, -2);
    expect(Math.abs(later.north - c.north)).toBeLessThan(150);
    const gone = cellsNear(world, dir, c.born + c.life + 1, KINDS.thunder, 0.6, steer, 80e3).find((x) => x.id === c.id);
    expect(gone).toBeUndefined();
  });

  it('runs a cell’s life from towering cumulus to mature to dissipating', () => {
    expect(stages(0.1).mature).toBe(0);
    expect(stages(0.45).mature).toBeCloseTo(1, 5);
    expect(stages(0.8).decay).toBeGreaterThan(0.9);
    expect(stages(1).cloud).toBeCloseTo(0, 5);
  });

  it('makes smooth gust noise in [−1, 1]', () => {
    for (let t = 0; t < 50; t += 0.37) {
      const v = timeNoise(3, t, 4);
      expect(Math.abs(v)).toBeLessThanOrEqual(1);
      expect(Math.abs(timeNoise(3, t + 0.01, 4) - v)).toBeLessThan(0.02);
    }
  });
});
