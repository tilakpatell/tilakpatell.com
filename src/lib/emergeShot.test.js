import { describe, expect, it } from 'vitest';
import { EMERGE_LENGTH, EMERGE_SHOT, coastAt, emergeAt, shipOut } from './emergeShot';

describe('emergeAt', () => {
  it('starts ahead of the ship, to the side it is given, looking at it', () => {
    const a = emergeAt(0, { side: 1 });
    expect(a.yaw).toBeCloseTo(EMERGE_SHOT.yaw);
    expect(a.dist).toBeCloseTo(EMERGE_SHOT.dist);
    expect(a.look).toBe(0);
    expect(a.done).toBe(false);
    expect(emergeAt(0, { side: -1 }).yaw).toBeCloseTo(-EMERGE_SHOT.yaw);
  });

  it('holds while the ship comes at it', () => {
    expect(emergeAt(EMERGE_SHOT.hold, {})).toEqual(emergeAt(0, {}));
  });

  it('ends as the chase view, and stays it', () => {
    for (const s of [EMERGE_LENGTH, EMERGE_LENGTH + 5]) {
      const a = emergeAt(s, {});
      expect(a.yaw).toBeCloseTo(0);
      expect(a.pitch).toBeCloseTo(0);
      expect(a.dist).toBeCloseTo(1);
      expect(a.look).toBe(1);
      expect(a.done).toBe(true);
    }
  });

  it('swings round one way only, with no jolt at either end', () => {
    let last = emergeAt(0, {}).yaw;
    for (let s = 0.01; s <= EMERGE_LENGTH; s += 0.01) {
      const { yaw } = emergeAt(s, {});
      expect(yaw).toBeLessThanOrEqual(last + 1e-12);
      last = yaw;
    }
    const h = 1e-3;
    const rate = (s) => (emergeAt(s + h, {}).yaw - emergeAt(s, {}).yaw) / h;
    expect(Math.abs(rate(EMERGE_SHOT.hold))).toBeLessThan(1e-3);
    expect(Math.abs(rate(EMERGE_LENGTH - h))).toBeLessThan(1e-2);
  });

  it('goes over the top of the pass, never under the ship', () => {
    for (let s = 0; s <= EMERGE_LENGTH; s += 0.05) expect(emergeAt(s, {}).pitch).toBeGreaterThanOrEqual(0);
  });
});

describe('shipOut', () => {
  it('comes out at a rush and eases to cruise', () => {
    expect(shipOut(0)).toBeCloseTo(EMERGE_SHOT.rush);
    expect(shipOut(EMERGE_SHOT.settle)).toBeCloseTo(1);
    expect(shipOut(10)).toBe(1);
    expect(shipOut(0.5)).toBeLessThan(shipOut(0.2));
  });
});

describe('coastAt', () => {
  it('keeps the whole throttle as the pilot has it back, easing to none with no jolt', () => {
    expect(coastAt(-1)).toBe(1);
    expect(coastAt(0)).toBe(1);
    expect(coastAt(EMERGE_SHOT.coast)).toBe(0);
    expect(coastAt(EMERGE_SHOT.coast + 3)).toBe(0);
    let last = 1;
    for (let u = 0; u <= EMERGE_SHOT.coast; u += 0.05) {
      const c = coastAt(u);
      expect(c).toBeLessThanOrEqual(last + 1e-12);
      expect(last - c).toBeLessThan(0.05);
      last = c;
    }
  });
});
