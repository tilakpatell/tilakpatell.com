import { describe, expect, it } from 'vitest';
import { COCKPIT_FEEL, createCockpitFeel } from './cockpitFeel';

const normEllipsoid = (o) =>
  (o.x / COCKPIT_FEEL.rx) ** 2 + (o.y / COCKPIT_FEEL.ry) ** 2 + (o.z / COCKPIT_FEEL.rz) ** 2;

describe('createCockpitFeel', () => {
  it('reuses a single output object with zero drift at rest', () => {
    const feel = createCockpitFeel();
    const ref = feel.out;
    const a = feel.step({ rate: 0, tipRate: 0, accel: 0, boost: 0 }, 1 / 60);
    expect(a).toBe(ref);
    expect(a).toEqual({ x: 0, y: 0, z: 0, yaw: 0, pitch: 0 });
  });

  it('clamps head shift strictly inside the ellipsoid even under a 100g impulse', () => {
    const feel = createCockpitFeel();
    for (let i = 0; i < 120; i++) {
      const o = feel.step({ rate: 200, tipRate: -200, accel: 1200, boost: 1 }, 1 / 60);
      expect(normEllipsoid(o)).toBeLessThanOrEqual(1 + 1e-9);
      expect(Math.abs(o.x)).toBeLessThanOrEqual(COCKPIT_FEEL.rx + 1e-9);
      expect(Math.abs(o.y)).toBeLessThanOrEqual(COCKPIT_FEEL.ry + 1e-9);
      expect(Math.abs(o.z)).toBeLessThanOrEqual(COCKPIT_FEEL.rz + 1e-9);
    }
    // Returning to zero settles smoothly without snapping past the headrest/canopy
    for (let i = 0; i < 180; i++) {
      const o = feel.step({ rate: 0, tipRate: 0, accel: 0, boost: 0 }, 1 / 60);
      expect(normEllipsoid(o)).toBeLessThanOrEqual(1 + 1e-9);
    }
    expect(Math.hypot(feel.out.x, feel.out.y, feel.out.z)).toBeLessThan(1e-3);
  });

  it('pushes head right on left turn, down on pull-up and back on boost surge', () => {
    const feel = createCockpitFeel();
    for (let i = 0; i < 60; i++) feel.step({ rate: 2, tipRate: 2.1, accel: 12, boost: 1 }, 1 / 60);
    expect(feel.out.x).toBeGreaterThan(0.01);
    expect(feel.out.y).toBeLessThan(-0.008);
    expect(feel.out.z).toBeGreaterThan(0.015);
    expect(feel.out.yaw).toBeGreaterThan(0.04);
    expect(feel.out.pitch).toBeGreaterThan(0.02);
    expect(feel.out.yaw).toBeLessThanOrEqual(COCKPIT_FEEL.glanceYawMax + 1e-6);
    expect(feel.out.pitch).toBeLessThanOrEqual(COCKPIT_FEEL.glancePitchMax + 1e-6);
  });

  it('stays consistent across 30, 60 and 120 Hz frame rates', () => {
    const runAt = (fps, input) => {
      const feel = createCockpitFeel();
      for (let i = 0; i < fps * 0.5; i++) feel.step(input, 1 / fps);
      return { ...feel.out };
    };
    // Strictly inside the ellipsoid, the closed-form analytical oscillators match to float precision.
    const interior = { rate: 1.0, tipRate: 0.6, accel: 4, boost: 0.2 };
    const i30 = runAt(30, interior);
    const i60 = runAt(60, interior);
    const i120 = runAt(120, interior);
    for (const k of ['x', 'y', 'z', 'yaw', 'pitch']) {
      expect(i30[k]).toBeCloseTo(i60[k], 10);
      expect(i120[k]).toBeCloseTo(i60[k], 10);
    }
    // Even while grazing the ellipsoid clamp boundary, 30/60/120 Hz agree within 0.0005 m.
    const boundary = { rate: 1.5, tipRate: 1.0, accel: 8, boost: 0.6 };
    const b30 = runAt(30, boundary);
    const b60 = runAt(60, boundary);
    const b120 = runAt(120, boundary);
    for (const k of ['x', 'y', 'z', 'yaw', 'pitch']) {
      expect(b30[k]).toBeCloseTo(b60[k], 3);
      expect(b120[k]).toBeCloseTo(b60[k], 3);
    }
  });

  it('dampens look-into-turn apex glance by 65% while firing or locked tightly on-bore', () => {
    const free = createCockpitFeel();
    const firing = createCockpitFeel();
    const locked = createCockpitFeel();
    for (let i = 0; i < 90; i++) {
      free.step({ rate: 2, tipRate: 2.1 }, 1 / 60);
      firing.step({ rate: 2, tipRate: 2.1, firing: true }, 1 / 60);
      locked.step({ rate: 2, tipRate: 2.1, lockAngle: 0.05 }, 1 / 60);
    }
    expect(firing.out.yaw).toBeCloseTo(free.out.yaw * 0.35, 3);
    expect(firing.out.pitch).toBeCloseTo(free.out.pitch * 0.35, 3);
    expect(locked.out.yaw).toBeCloseTo(free.out.yaw * 0.35, 3);
    expect(locked.out.pitch).toBeCloseTo(free.out.pitch * 0.35, 3);
  });

  it('suppresses all motion and resets immediately when reduced or feel.shake === 0', () => {
    const feel = createCockpitFeel();
    for (let i = 0; i < 30; i++) feel.step({ rate: 2, tipRate: 2.1, boost: 1 }, 1 / 60);
    expect(Math.abs(feel.out.x)).toBeGreaterThan(0.01);

    expect(feel.step({ rate: 2, tipRate: 2.1, boost: 1, reduced: true }, 1 / 60)).toEqual({ x: 0, y: 0, z: 0, yaw: 0, pitch: 0 });
    // After re-enabling, starts cleanly from zero (no jump back to stale spring state)
    const after = feel.step({ rate: 0, tipRate: 0, boost: 0, reduced: false }, 1 / 60);
    expect(after).toEqual({ x: 0, y: 0, z: 0, yaw: 0, pitch: 0 });

    for (let i = 0; i < 30; i++) feel.step({ rate: 2, tipRate: 2.1, boost: 1 }, 1 / 60);
    expect(feel.step({ rate: 2, tipRate: 2.1, boost: 1, shake: 0 }, 1 / 60)).toEqual({ x: 0, y: 0, z: 0, yaw: 0, pitch: 0 });
    expect(feel.step({ rate: 0, tipRate: 0, boost: 0, shake: 1 }, 1 / 60)).toEqual({ x: 0, y: 0, z: 0, yaw: 0, pitch: 0 });
  });
});
