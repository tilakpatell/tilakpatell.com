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

  it('fades mines smoothly in and out over 0.8 seconds', () => {
    const seeded = (seed = 1) => () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    const parent = new THREE.Group();
    const mines = createMines(parent);
    const ship = { x: 2000, y: 100, z: -1500, heading: 2.2, speed: 0 };
    expect(mines.lay(ship, seeded(3), [])).toBe(true);
    const lamps = parent.children.find((c) => c.name === 'mine lamps');
    const m4 = new THREE.Matrix4();
    const pos = new THREE.Vector3();
    const q = new THREE.Quaternion();
    const sc = new THREE.Vector3();
    lamps.getMatrixAt(0, m4);
    m4.decompose(pos, q, sc);
    const startScale = sc.x;
    mines.update(0.85, ship);
    lamps.getMatrixAt(0, m4);
    m4.decompose(pos, q, sc);
    const fullScale = sc.x;
    expect(startScale).toBeLessThan(fullScale * 0.05);
    // Past the lifetime, mines begin fading out: excluded from count/targets but still shrinking visually
    mines.update(75, ship);
    expect(mines.count).toBe(0);
    expect(mines.targets).toHaveLength(0);
    expect(lamps.count).toBeGreaterThan(0);
    mines.update(0.4, ship);
    lamps.getMatrixAt(0, m4);
    m4.decompose(pos, q, sc);
    expect(sc.x).toBeLessThan(fullScale);
    expect(sc.x).toBeGreaterThan(fullScale * 0.05);
    mines.update(0.5, ship);
    expect(lamps.count).toBe(0);
    mines.dispose?.();
  });
});

