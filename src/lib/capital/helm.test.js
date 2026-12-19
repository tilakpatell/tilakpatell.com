import { describe, expect, it } from 'vitest';
import { FLOWN, helmFor, stepHelm } from './helm';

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

describe('a capital the player flies', () => {
  it('leaves a hull that is not flown exactly as it was', () => {
    const was = helmFor({ length: 1600 });
    expect(helmFor({ length: 1600, flown: false })).toEqual(was);
    expect(was.turnMax).toBeCloseTo((3 * Math.PI) / 180, 12);
    expect(was.timeToTurn).toBeCloseTo(8, 12);
    expect(was.turnAccel).toBeCloseTo(was.turnMax / 8, 12);
  });

  it('turns three times her true rate and builds it three times as fast: 9° a second, 8/3 s', () => {
    expect(FLOWN).toEqual({ turn: 3, build: 3, buildLeast: 2 });
    const h = helmFor({ length: 1600, flown: true });
    expect(Math.abs(h.turnMax - (9 * Math.PI) / 180)).toBeLessThan(1e-9);
    expect(h.timeToTurn).toBeCloseTo(8 / 3, 12);
    expect(h.turnAccel).toBeCloseTo(h.turnMax / h.timeToTurn, 12);
  });

  it('never turns past 12° a second nor builds it in under two seconds, and drives are untouched', () => {
    const h = helmFor({ length: 400, flown: true });
    expect(h.turnMax).toBeLessThanOrEqual((12 * Math.PI) / 180 + 1e-12);
    expect(h.timeToTurn).toBeGreaterThanOrEqual(FLOWN.buildLeast);
    const was = helmFor({ length: 1600 });
    const now = helmFor({ length: 1600, flown: true });
    for (const k of ['speedMax', 'accel', 'decel', 'timeToFull']) expect(now[k]).toBe(was[k]);
  });

  it('scales lateral and dorsal/ventral maneuvering thrusters smoothly over 2.5–3.5 s when flown', () => {
    const h = helmFor({ length: 1600, flown: true });
    expect(h.strafeMax).toBeCloseTo(h.speedMax * 0.45, 9);
    expect(h.hoverMax).toBeCloseTo(h.speedMax * 0.35, 9);
    expect(h.timeToStrafe).toBeGreaterThanOrEqual(2.5);
    expect(h.timeToStrafe).toBeLessThanOrEqual(3.5);
    // Simultaneous forward + lateral + vertical command builds smoothly and stays bounded
    const mid = run(h, { throttle: 1, strafe: 1, hover: -1 }, h.timeToStrafe / 2).s;
    expect(mid.strafeSpeed).toBeGreaterThan(h.strafeMax * 0.35);
    expect(mid.strafeSpeed).toBeLessThan(h.strafeMax * 0.65);
    expect(mid.hoverSpeed).toBeLessThan(-h.hoverMax * 0.35);
    expect(mid.hoverSpeed).toBeGreaterThan(-h.hoverMax * 0.65);
    const full = run(h, { throttle: 1, strafe: 2, hover: -2 }, h.timeToStrafe + 1).s;
    expect(full.strafeSpeed).toBeCloseTo(h.strafeMax, 6);
    expect(full.hoverSpeed).toBeCloseTo(-h.hoverMax, 6);
    // Release decelerates back to 0 even with zero main drive
    let s = full;
    for (let i = 0; i < 200; i++) s = stepHelm(s, { strafe: 0, hover: 0 }, h, 0.1, { engines: 0 });
    expect(s.strafeSpeed).toBe(0);
    expect(s.hoverSpeed).toBe(0);
  });
});
