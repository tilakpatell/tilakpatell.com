import { describe, expect, it } from 'vitest';
import { boltAt, lead, missBy, travelTime } from './bolts';

const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

describe('a battery’s bolt', () => {
  it('takes real time to cross the range', () => {
    expect(travelTime(3000, 600)).toBe(5);
    expect(travelTime(-5, 600)).toBe(0);
    expect(travelTime(100, 0)).toBe(Infinity);
  });

  it('leads a target crossing at speed, and meets it where it will be', () => {
    const from = [0, 0, 0];
    const target = { at: [0, 0, -3000], velocity: [150, 0, 0] };
    const sol = lead(from, target, 600);
    expect(sol).not.toBeNull();
    expect(sol.t).toBeGreaterThan(5); // (longer than the straight shot: it has gone on across)
    expect(sol.aim[0]).toBeGreaterThan(0); // (ahead of it, the way it is crossing)
    const bolt = boltAt(from, sol.aim, 600, sol.t);
    expect(dist(bolt, sol.at)).toBeLessThan(1e-6);
    expect(missBy(from, sol.aim, 600, target)).toBeLessThan(1e-6);
  });

  it('misses a crossing target when fired straight at it', () => {
    const target = { at: [0, 0, -3000], velocity: [150, 0, 0] };
    expect(missBy([0, 0, 0], [0, 0, -1], 600, target)).toBeGreaterThan(500);
  });

  it('fires straight at a still target, the time the range over the speed', () => {
    const sol = lead([0, 0, 0], { at: [0, 0, -1200], velocity: [0, 0, 0] }, 600);
    expect(sol.t).toBeCloseTo(2, 9);
    expect(sol.aim).toEqual([0, 0, -1]);
  });

  it('allows for the shooter’s own way, which the bolt carries', () => {
    const target = { at: [0, 0, -3000], velocity: [100, 0, 0] };
    const sol = lead([0, 0, 0], target, 600, { shooterVelocity: [100, 0, 0] });
    expect(sol.aim[0]).toBeCloseTo(0, 9); // (both moving alike: straight at it)
    expect(missBy([0, 0, 0], sol.aim, 600, target, [100, 0, 0])).toBeLessThan(1e-6);
  });

  it('cannot catch a target outrunning the bolt away from it', () => {
    expect(lead([0, 0, 0], { at: [0, 0, -1000], velocity: [0, 0, -900] }, 600)).toBeNull();
  });
});
