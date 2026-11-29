import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createMines } from './mines';

afterEach(() => vi.restoreAllMocks());

describe('the mines', () => {
  it('build their shape without un-indexing a part that has no index (three warns, and the copy is wasted work)', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const mines = createMines(new THREE.Group());
    expect(warn.mock.calls.filter((c) => String(c[0]).includes('toNonIndexed'))).toEqual([]);
    mines.dispose?.();
  });
});

describe('a minefield out there', () => {
  it('is laid clear of the solids it is given (a generated planet’s, the frame’s)', () => {
    const seeded = (seed = 1) => () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    const mines = createMines(new THREE.Group());
    const ship = { x: 2000, y: 100, z: -1500, heading: 2.2, speed: 0 };
    expect(mines.lay(ship, seeded(3), [{ id: 'planet', at: [ship.x, ship.y - 4000, ship.z], r: 4100 }])).toBe(false);
    expect(mines.count).toBe(0);
    expect(mines.lay(ship, seeded(3), [])).toBe(true);
    mines.dispose?.();
  });
});
