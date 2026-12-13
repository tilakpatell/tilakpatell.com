import { describe, expect, it } from 'vitest';
import { FLARE, REACH, flare, keepInside, nearness, smooth } from './rules';
import { CURVE_EDGE } from './places';
import { noseOf } from '../universe/ship';

describe('smooth', () => {
  it('runs 0 to 1, clamped', () => {
    expect(smooth(-1)).toBe(0);
    expect(smooth(0)).toBe(0);
    expect(smooth(0.5)).toBe(0.5);
    expect(smooth(1)).toBe(1);
    expect(smooth(2)).toBe(1);
  });
});

describe('nearness', () => {
  it('is nothing in the middle and short of its reach, all of it at the wall', () => {
    expect(nearness(0)).toBe(0);
    expect(nearness(CURVE_EDGE - REACH)).toBe(0);
    expect(nearness(CURVE_EDGE)).toBe(1);
    expect(nearness(CURVE_EDGE + 50)).toBe(1);
  });
  it('never falls as the ship closes', () => {
    let was = -1;
    for (let i = 0; i <= 200; i++) {
      const k = nearness((CURVE_EDGE * i) / 200);
      expect(k).toBeGreaterThanOrEqual(was);
      was = k;
    }
  });
});

describe('flare', () => {
  it('starts whole and is gone by its time, never rising', () => {
    expect(flare(0)).toBe(1);
    expect(flare(FLARE)).toBe(0);
    expect(flare(FLARE * 3)).toBe(0);
    let was = 2;
    for (let i = 0; i <= 100; i++) {
      const k = flare((FLARE * i) / 100);
      expect(k).toBeLessThanOrEqual(was);
      was = k;
    }
  });
});

const ship = (x, y, z, heading, speed = 40) => ({ x, y, z, heading, pitch: 0, bank: 0, speed, vy: 0 });

describe('keepInside', () => {
  it('leaves a ship well inside alone', () => {
    const s = ship(100, 0, 0, 1);
    const out = keepInside(s);
    expect(out.hit).toBeNull();
    expect(out.ship).toBe(s);
  });
  it('puts a ship past the wall back inside, facing in, slower', () => {
    // heading 0 flies toward -z (ship.js's forward), so a ship out on -z flying 0 is going out
    const s = ship(0, 0, -(CURVE_EDGE + 100), 0, 80);
    const { ship: t, hit } = keepInside(s);
    expect(Math.hypot(t.x, t.y, t.z)).toBeLessThanOrEqual(CURVE_EDGE - 2 + 1e-6);
    const n = noseOf(t);
    expect(n[0] * -t.x + n[1] * -t.y + n[2] * -t.z).toBeGreaterThan(0);
    expect(Math.abs(t.speed)).toBeLessThanOrEqual(40);
    expect(Math.hypot(...hit)).toBeCloseTo(CURVE_EDGE, 6);
  });
  it('turns back a ship high up the ball, at a slant', () => {
    const r = CURVE_EDGE + 10;
    const s = ship(r * 0.6, r * 0.8, 0, 2.2, 60);
    const { ship: t } = keepInside(s);
    expect(Math.hypot(t.x, t.y, t.z)).toBeLessThanOrEqual(CURVE_EDGE - 2 + 1e-6);
    const n = noseOf(t);
    expect(n[0] * -t.x + n[1] * -t.y + n[2] * -t.z).toBeGreaterThan(0);
  });
});
