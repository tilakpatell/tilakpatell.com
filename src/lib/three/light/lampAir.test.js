import { describe, expect, it } from 'vitest';
import { AIR, airFor, beamBox, beamDensity, rayBox, spawnMotes } from './lampAir';

const lamp = { at: [0, 3.4, 0], size: [0.8, 0.7], drop: 3.4, spread: 0.9, colour: [0.8, 0.9, 1], strength: 1 };

describe('every level draws the air', () => {
  it('has steps, a picture and motes on each, fewer going down', () => {
    const order = ['ultra', 'high', 'mid', 'low'];
    for (const level of order) {
      const row = airFor(level);
      expect(row.steps).toBeGreaterThan(0);
      expect(row.scale).toBeGreaterThan(0);
      expect(row.motes).toBeGreaterThan(0);
    }
    for (let i = 1; i < order.length; i++) {
      expect(AIR[order[i]].steps).toBeLessThanOrEqual(AIR[order[i - 1]].steps);
      expect(AIR[order[i]].motes).toBeLessThanOrEqual(AIR[order[i - 1]].motes);
    }
    expect(airFor('nonsense')).toBe(AIR.high);
  });
});

describe('beamBox', () => {
  it('hangs the box under the lamp, as wide as its spread at the floor', () => {
    const { centre, size, top } = beamBox(lamp);
    expect(centre).toEqual([0, 1.7, 0]);
    expect(size[0]).toBeCloseTo(2.6);
    expect(size[1]).toBeCloseTo(3.4);
    expect(size[2]).toBeCloseTo(2.5);
    expect(top[0]).toBeCloseTo(0.4 / 2.6);
    expect(top[1]).toBeCloseTo(0.35 / 2.5);
  });
});

describe('beamDensity', () => {
  const { top } = beamBox(lamp);
  it('is brightest under the lamp and thins as it falls', () => {
    const atLamp = beamDensity([0, 0.49, 0], top);
    const half = beamDensity([0, 0, 0], top);
    const floor = beamDensity([0, -0.49, 0], top);
    expect(atLamp).toBeGreaterThan(half);
    expect(half).toBeGreaterThan(floor);
    expect(floor).toBeGreaterThan(0);
  });
  it('has a soft edge and nothing outside the frustum', () => {
    expect(beamDensity([0.3, 0.45, 0], top)).toBe(0); // beside the lamp, near the roof
    expect(beamDensity([0.3, -0.45, 0], top)).toBeGreaterThan(0); // widened by the floor
    expect(beamDensity([0, 0.6, 0], top)).toBe(0);
    const centre = beamDensity([0, -0.2, 0], top);
    const nearEdge = beamDensity([0.3, -0.2, 0], top);
    expect(nearEdge).toBeLessThan(centre);
  });
  it('stays within 0 … 1', () => {
    for (let i = 0; i < 200; i++) {
      const p = [(i % 7) / 7 - 0.5, ((i * 3) % 11) / 11 - 0.5, ((i * 5) % 13) / 13 - 0.5];
      const d = beamDensity(p, top);
      expect(d).toBeGreaterThanOrEqual(0);
      expect(d).toBeLessThanOrEqual(1);
    }
  });
});

describe('rayBox', () => {
  it('finds the stretch of a ray inside the unit box', () => {
    expect(rayBox([-2, 0, 0], [1, 0, 0])).toEqual([1.5, 2.5]);
    expect(rayBox([0, 0, 0], [0, 1, 0])).toEqual([0, 0.5]);
  });
  it('misses a box beside the ray, or behind it', () => {
    expect(rayBox([-2, 1, 0], [1, 0, 0])).toBeNull();
    expect(rayBox([2, 0, 0], [1, 0, 0])).toBeNull();
  });
});

describe('spawnMotes', () => {
  let s = 1;
  const rand = () => ((s = Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296;
  it('puts every mote inside a beam, lit by it', () => {
    const other = { ...lamp, at: [4, 3.4, 0], strength: 2 };
    const { positions, light, count } = spawnMotes([lamp, other], 300, rand);
    expect(count).toBe(300);
    for (let i = 0; i < count; i++) {
      const [x, y, z] = positions.subarray(i * 3, i * 3 + 3);
      const inFirst = Math.abs(x) <= 1.3 && Math.abs(z) <= 1.25;
      const inSecond = Math.abs(x - 4) <= 1.3 && Math.abs(z) <= 1.25;
      expect(inFirst || inSecond).toBe(true);
      expect(y).toBeGreaterThanOrEqual(0);
      expect(y).toBeLessThanOrEqual(3.4);
      expect(light[i * 3 + 1]).toBeGreaterThanOrEqual(0);
    }
  });
  it('gives a brighter beam more of them', () => {
    const other = { ...lamp, at: [4, 3.4, 0], strength: 3 };
    const { positions, count } = spawnMotes([lamp, other], 2000, rand);
    let second = 0;
    for (let i = 0; i < count; i++) if (positions[i * 3] > 2) second++;
    expect(second / count).toBeGreaterThan(0.65);
  });
  it('gives none when there are no beams', () => {
    expect(spawnMotes([], 10, rand).count).toBe(0);
  });
});
