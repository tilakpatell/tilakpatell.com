import { describe, expect, it } from 'vitest';
import { PORTAL, arrival, homePull, openPortal, portalGone, portalOpen, throughPortal } from './travel';
import { SUN, placeById } from './places';
import { forward, noseOf, spawn, step } from '../universe/ship';
import { curveSpace } from './space';

const ship = { x: 0, y: 0, z: 0, heading: 0, pitch: 0, bank: 0, speed: 30 };

describe('a portal from the gun', () => {
  const p = openPortal(ship, 'birdworld', 10);
  it('opens ahead of the nose, as far as a little more than a second and a half of flying', () => {
    const n = noseOf(ship);
    const d = Math.max(PORTAL.near, ship.speed * PORTAL.lead);
    p.at.forEach((v, i) => expect(v).toBeCloseTo(n[i] * d, 6));
    expect(p.to).toBe('birdworld');
  });
  it('opens near a ship standing still and no further than far off a fast one', () => {
    expect(Math.hypot(...openPortal({ ...ship, speed: 0 }, 'x', 0).at)).toBeCloseTo(PORTAL.near, 6);
    expect(Math.hypot(...openPortal({ ...ship, speed: 900 }, 'x', 0).at)).toBeCloseTo(PORTAL.far, 6);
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
    expect(throughPortal({ ...a, x: a.x + PORTAL.r * PORTAL.catch * 1.1 }, { ...b, x: b.x + PORTAL.r * PORTAL.catch * 1.1 }, p, now)).toBe(false);
    expect(throughPortal(a, b, p, 10.05)).toBe(false);
  });
});

describe('a portal held longer than the gun holds one', () => {
  const p = { ...openPortal(ship, 'home', 10), held: 60 };
  it('holds open its own while, then shuts on the gun’s shut', () => {
    expect(portalOpen(p, 10 + PORTAL.held + 1)).toBe(1);
    expect(portalGone(p, 10 + PORTAL.held + PORTAL.shut + 1)).toBe(false);
    expect(portalOpen(p, 70 + PORTAL.shut / 2)).toBeGreaterThan(0);
    expect(portalOpen(p, 70 + PORTAL.shut / 2)).toBeLessThan(1);
    expect(portalGone(p, 70 + PORTAL.shut + 0.01)).toBe(true);
  });
  it('held for good never shuts', () => {
    const q = { ...p, held: Infinity };
    expect(portalOpen(q, 1e7)).toBe(1);
    expect(portalGone(q, 1e7)).toBe(false);
  });
  it('takes nothing while it is not yet clear of the ship it let out', () => {
    const now = 10 + PORTAL.open;
    const a = { x: p.at[0], y: 0, z: p.at[2] + 20 };
    const b = { x: p.at[0], y: 0, z: p.at[2] - 20 };
    expect(throughPortal(a, b, { ...p, clear: false }, now)).toBe(false);
    expect(throughPortal(a, b, { ...p, clear: true }, now)).toBe(true);
  });
});

describe('the pull of Rick’s portal home', () => {
  it('takes a parked cruiser through the mouth under its ordinary flight physics', () => {
    const space = curveSpace();
    let cruiser = spawn(null, { x: 500, y: 300, z: 500, heading: 0.7 });
    const portal = openPortal(cruiser, 'home', 0);
    const dt = 1 / 30;
    let crossed = false;
    for (let t = 0; t < PORTAL.held; t += dt) {
      const throttle = homePull(cruiser, portal, t) ? 1 : 0;
      const next = step(cruiser, { throttle }, dt, space.solids, space).ship;
      if (throughPortal(cruiser, next, portal, t)) {
        crossed = true;
        break;
      }
      cruiser = next;
    }
    expect(crossed).toBe(true);
  });

  it('draws only at the mouth, with the nose on the opening', () => {
    const parked = { ...ship, speed: 0 };
    const home = openPortal(parked, 'home', 0);
    expect(homePull(parked, home, PORTAL.open)).toBe(true);
    expect(homePull(parked, home, 0)).toBe(false);
    expect(homePull(parked, home, PORTAL.held + PORTAL.shut)).toBe(false);
    expect(homePull({ ...parked, heading: Math.PI }, home, 1)).toBe(false);
    expect(homePull({ ...parked, z: PORTAL.near }, home, 1)).toBe(false);
    expect(homePull(parked, { ...home, to: 'birdworld' }, 1)).toBe(false);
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
