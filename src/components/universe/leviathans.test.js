import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { createLeviathans, pastShip } from './leviathans';

describe('pastShip', () => {
  // a pod going along +x, the ship at the middle
  const ship = { x: 0, y: 0, z: 0 };
  const dir = [1, 0, 0];

  it('is not past while the lead is still coming, and past once it has gone by', () => {
    expect(pastShip([-30, 0, 20], dir, ship)).toBe(false);
    expect(pastShip([-1, 0, 20], dir, ship)).toBe(false);
    expect(pastShip([12, 0, 20], dir, ship)).toBe(true);
  });

  it('gives it a margin past you before it counts', () => {
    expect(pastShip([4, 0, 0], dir, ship, 6)).toBe(false);
    expect(pastShip([7, 0, 0], dir, ship, 6)).toBe(true);
  });
});

describe('a pass out there', () => {
  it('flies its lane clear of the solids it is given (a generated planet’s, the frame’s)', () => {
    const seeded = (seed = 1) => () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    const ship = { x: 2000, y: 100, z: -1500, heading: 2.2, speed: 0 };
    const planet = { id: 'planet', at: [ship.x, ship.y - 4000, ship.z], r: 4100 };
    for (const leviathan of ['purrgil', 'bear']) {
      const l = createLeviathans(new THREE.Group(), { small: true });
      expect(l.pass(ship, { leviathan }, seeded(3), [planet]), leviathan).toBe(null);
      expect(l.pass(ship, { leviathan }, seeded(3), []), leviathan).toBe(leviathan);
      l.dispose?.();
    }
  });
});
