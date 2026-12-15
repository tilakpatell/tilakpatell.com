import { describe, expect, it } from 'vitest';
import { helmFor, stepHelm } from './helm';

const deg = (r) => (r * 180) / Math.PI;
const run = (helm, input, seconds, opts, dt = 0.1) => {
  let s = { yawRate: 0, pitchRate: 0, speed: 0 };
  const seen = [];
  for (let t = 0; t < seconds; t += dt) {
    s = stepHelm(s, input, helm, dt, opts);
    seen.push(s);
  }
  return { s, seen };
};

describe('a capital hull’s helm', () => {
  const big = helmFor({ length: 1600 });

  it('turns a few degrees a second at most, and never past it', () => {
    expect(deg(big.turnMax)).toBeGreaterThanOrEqual(1);
    expect(deg(big.turnMax)).toBeLessThanOrEqual(6);
    const { seen } = run(big, { yaw: 1, pitch: -1, throttle: 1 }, 60);
    for (const s of seen) {
      expect(Math.abs(s.yawRate)).toBeLessThanOrEqual(big.turnMax + 1e-12);
      expect(Math.abs(s.pitchRate)).toBeLessThanOrEqual(big.turnMax + 1e-12);
    }
  });

  it('builds a turn up over seconds rather than at once', () => {
    expect(big.timeToTurn).toBeGreaterThanOrEqual(3);
    const { s } = run(big, { yaw: 1 }, 1);
    expect(s.yawRate).toBeLessThan(big.turnMax * 0.5);
    const later = run(big, { yaw: 1 }, big.timeToTurn + 0.5).s;
    expect(later.yawRate).toBeCloseTo(big.turnMax, 6);
  });

  it('takes minutes from rest to full speed', () => {
    expect(big.timeToFull).toBeGreaterThanOrEqual(60);
    expect(run(big, { throttle: 1 }, 59).s.speed).toBeLessThan(big.speedMax);
    expect(run(big, { throttle: 1 }, big.timeToFull + 1).s.speed).toBeCloseTo(big.speedMax, 6);
    for (const s of run(big, { throttle: 1 }, big.timeToFull * 2).seen) expect(s.speed).toBeLessThanOrEqual(big.speedMax + 1e-9);
  });

  it('is slower to turn the longer the hull, and slower to answer the heavier it is', () => {
    const small = helmFor({ length: 400 });
    expect(small.turnMax).toBeGreaterThan(big.turnMax);
    const heavy = helmFor({ length: 1600, mass: 4 * 41000 });
    expect(heavy.timeToFull).toBeGreaterThan(big.timeToFull);
    expect(heavy.timeToTurn).toBeGreaterThan(big.timeToTurn);
  });

  it('turns and gathers way slower on damaged engines, and drifts on none', () => {
    const half = run(big, { yaw: 1, throttle: 1 }, 400, { engines: 0.5 }).s;
    expect(half.yawRate).toBeCloseTo(big.turnMax * 0.5, 6);
    expect(half.speed).toBeCloseTo(big.speedMax * 0.5, 6);
    let s = { yawRate: big.turnMax, pitchRate: 0, speed: 100 };
    for (let i = 0; i < 2000; i++) s = stepHelm(s, { yaw: 1, throttle: 1 }, big, 0.1, { engines: 0 });
    expect(s.yawRate).toBe(0);
    expect(s.speed).toBe(100);
  });

  it('slows when the throttle comes back, faster than it gathered way', () => {
    let s = { yawRate: 0, pitchRate: 0, speed: big.speedMax };
    s = stepHelm(s, { throttle: 0 }, big, 10);
    expect(big.speedMax - s.speed).toBeCloseTo(big.decel * 10, 6);
    expect(big.decel).toBeGreaterThan(big.accel);
  });
});
