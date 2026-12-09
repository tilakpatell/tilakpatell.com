import { describe, expect, it } from 'vitest';
import { PORTAL, arrival, openPortal, portalGone, portalOpen, throughPortal } from './travel';
import { SUN, placeById } from './places';
import { forward } from '../universe/ship';

const ship = { x: 0, y: 0, z: 0, heading: 0, pitch: 0, bank: 0, speed: 30 };

describe('a portal from the gun', () => {
  const p = openPortal(ship, 'birdworld', 10);
  it('opens ahead of the nose, level', () => {
    const [fx, fz] = forward(0);
    expect(p.at[0]).toBeCloseTo(fx * PORTAL.ahead, 6);
    expect(p.at[2]).toBeCloseTo(fz * PORTAL.ahead, 6);
    expect(p.at[1]).toBe(0);
    expect(p.to).toBe('birdworld');
  });
  it('opens, holds, then shuts', () => {
    expect(portalOpen(p, 10)).toBe(0);
    expect(portalOpen(p, 10 + PORTAL.open)).toBe(1);
    expect(portalOpen(p, 10 + PORTAL.held)).toBe(1);
    expect(portalOpen(p, 10 + PORTAL.held + PORTAL.shut)).toBe(0);
    expect(portalGone(p, 10 + PORTAL.held + PORTAL.shut + 0.01)).toBe(true);
    expect(portalGone(p, 12)).toBe(false);
  });
  it('never jumps between frames', () => {
    const dt = 1 / 60;
    let was = portalOpen(p, 10);
    for (let t = 10 + dt; t < 10 + PORTAL.held + PORTAL.shut + 0.5; t += dt) {
      const k = portalOpen(p, t);
      expect(Math.abs(k - was)).toBeLessThan((1.5 * dt * 1.5) / Math.min(PORTAL.open, PORTAL.shut));
      was = k;
    }
  });
  it('takes a ship flown through its middle once it is open, and none wide of it or into it shut', () => {
    const now = 10 + PORTAL.open;
    const a = { x: p.at[0], y: 0, z: p.at[2] + 20 };
    const b = { x: p.at[0], y: 0, z: p.at[2] - 20 };
    expect(throughPortal(a, b, p, now)).toBe(true);
    expect(throughPortal({ ...a, x: a.x + PORTAL.r * 2 }, { ...b, x: b.x + PORTAL.r * 2 }, p, now)).toBe(false);
    expect(throughPortal(a, b, p, 10.05)).toBe(false);
  });
});

describe('arriving at a place', () => {
  it('comes out on its day side, nose on it, a few radii off', () => {
    const w = placeById('birdworld');
    const at = arrival(w);
    const d = [at.x - w.at[0], at.y - w.at[1], at.z - w.at[2]];
    expect(Math.hypot(...d)).toBeCloseTo(PORTAL.shown * w.r, 0);
    const toSun = SUN.at.map((v, i) => v - w.at[i]);
    expect(d[0] * toSun[0] + d[1] * toSun[1] + d[2] * toSun[2]).toBeGreaterThan(0);
    const [fx, fz] = forward(at.heading);
    expect(fx * -d[0] + fz * -d[2]).toBeGreaterThan(0);
  });
  it('comes out by the Citadel, which sits under the sun, to one side of it', () => {
    const at = arrival(placeById('citadel'));
    expect(Math.hypot(at.x, at.z)).toBeGreaterThan(100);
  });
});
