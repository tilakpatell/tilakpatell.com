import { describe, it, expect } from 'vitest';
import { grazeHit, hullFromTriangles, segmentHit } from './hulls.js';
import { ZONES, zoneHit, zoneOf } from './zones.js';

const I = new Float32Array([1, 0, 0, 0, 1, 0, 0, 0, 1]);

// a fighter as a box: 1 long (z, nose +z), 0.8 across (x), 0.2 deep (y)
function fighter() {
  const [hx, hy, hz] = [0.4, 0.1, 0.5];
  const p = [];
  for (let i = 0; i < 8; i++) p.push(i & 1 ? hx : -hx, i & 2 ? hy : -hy, i & 4 ? hz : -hz);
  const quads = [
    [0, 2, 6, 4],
    [1, 3, 7, 5],
    [0, 1, 5, 4],
    [2, 3, 7, 6],
    [0, 1, 3, 2],
    [4, 5, 7, 6],
  ];
  return hullFromTriangles(Float32Array.from(p), Uint32Array.from(quads.flatMap(([a, b, c, d]) => [a, b, c, a, c, d])));
}
const hull = fighter();
const here = { at0: [0, 0, 0], at1: [0, 0, 0], basis: I, scale: 1 };

describe('which part of a fighter a point is on', () => {
  it('is the cockpit at the front near the middle line', () => {
    expect(zoneOf(hull, [0, 0.1, 0.3])).toBe('cockpit');
    expect(zoneOf(hull, [0.1, 0.1, 0.5])).toBe('cockpit');
  });
  it('is the engine at the back, short of the tips', () => {
    expect(zoneOf(hull, [0, 0, -0.5])).toBe('engine');
    expect(zoneOf(hull, [0.2, 0.1, -0.4])).toBe('engine');
  });
  it('is a wing out toward a tip, front or back', () => {
    expect(zoneOf(hull, [0.38, 0.1, 0])).toBe('wing');
    expect(zoneOf(hull, [-0.38, 0.1, 0.4])).toBe('wing');
    expect(zoneOf(hull, [-0.38, 0, -0.5])).toBe('wing');
  });
  it('is the body otherwise', () => {
    expect(zoneOf(hull, [0.05, 0.1, 0])).toBe('body');
    expect(zoneOf(hull, [0.18, 0.1, 0.3])).toBe('body');
  });
  it('is never the cockpit for a graze: that one is earned', () => {
    expect(zoneOf(hull, [0, 0.1, 0.3], true)).toBe('body');
  });
  it('is the body where there is no hull or no point', () => {
    expect(zoneOf(null, [0, 0, 0.4])).toBe('body');
    expect(zoneOf(hull, null)).toBe('body');
  });
});

describe('a hit weighed by its part', () => {
  it('doubles a bolt into the cockpit, from above onto the front', () => {
    const hit = segmentHit(hull, here, [0, 2, 0.3], [0, -2, 0.3]);
    expect(hit.local[1]).toBeCloseTo(0.1, 5);
    const w = zoneHit(hull, hit, 1);
    expect(w).toMatchObject({ zone: 'cockpit', damage: ZONES.cockpit.damage, crit: true, limp: 0, kick: 0 });
  });
  it('limps one hit in the engine, from behind', () => {
    const w = zoneHit(hull, segmentHit(hull, here, [0, 0, -3], [0, 0, 3]), 2);
    expect(w).toMatchObject({ zone: 'engine', damage: 2, crit: false, limp: ZONES.engine.limp, slow: ZONES.engine.slow });
  });
  it('kicks one hit on a wing', () => {
    const w = zoneHit(hull, segmentHit(hull, here, [0.36, 2, 0], [0.36, -2, 0]), 1);
    expect(w).toMatchObject({ zone: 'wing', damage: 1, kick: ZONES.wing.kick });
  });
  it('reads a turned, moved, bigger ship in its own frame', () => {
    // nose along −x (z → −x, x → +z), 3 long, at (10, 0, 0): its nose is at x = 8.5
    const basis = new Float32Array([0, 0, 1, 0, 1, 0, -1, 0, 0]);
    const pose = { at0: [10, 0, 0], at1: [10, 0, 0], basis, scale: 3 };
    const front = segmentHit(hull, pose, [9.1, 5, 0], [9.1, -5, 0]);
    expect(zoneHit(hull, front, 1).zone).toBe('cockpit');
    const back = segmentHit(hull, pose, [11.4, 5, 0], [11.4, -5, 0]);
    expect(zoneHit(hull, back, 1).zone).toBe('engine');
  });
  it('lands a graze on a part, but never as a cockpit hit', () => {
    const hit = grazeHit(hull, here, [-2, 0.15, 0.3], [2, 0.15, 0.3], 0.2);
    expect(hit.graze).toBe(true);
    expect(zoneHit(hull, hit, 1).crit).toBe(false);
  });
  it('is the body’s row with no hull hit to read', () => {
    expect(zoneHit(null, null, 3)).toEqual({ zone: 'body', damage: 3, crit: false, limp: 0, slow: 1, kick: 0 });
  });
});
