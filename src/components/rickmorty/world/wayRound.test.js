import { describe, expect, it } from 'vitest';
import { WAY, crossesWall, wayGrid, wayRound } from './wayRound';
import { solidsOf } from './solid';

const AREA = { x0: -10, x1: 10, z0: -10, z1: 10 };
// a wall across the room at x = 0, from z = −10 to z = 4: its gap (a doorway) from z = 4 to z = 10
const WALL = [0, -10, 0, 4, 0.12];
const len = (from, corners) => corners.reduce((s, c, i) => s + Math.hypot(c.x - (i ? corners[i - 1] : from).x, c.z - (i ? corners[i - 1] : from).z), 0);

describe('whether a line crosses a wall', () => {
  it('crosses one it goes through, not one it stops short of or goes round the end of', () => {
    expect(crossesWall({ x: -4, z: 0 }, { x: 4, z: 0 }, [WALL])).toBe(true);
    expect(crossesWall({ x: -4, z: 0 }, { x: -1, z: 0 }, [WALL])).toBe(false);
    expect(crossesWall({ x: -4, z: 6 }, { x: 4, z: 6 }, [WALL])).toBe(false);
    expect(crossesWall({ x: -4, z: 0 }, { x: 4, z: 0 }, [])).toBe(false);
  });
});

describe('a way round the walls', () => {
  it('goes through the doorway, every leg clear of the wall, ending at the stop', () => {
    const g = wayGrid(AREA, { walls: [WALL] });
    const from = { x: -4, z: 0 };
    const to = { x: 4, z: 0 };
    const way = wayRound(g, from, to);
    expect(way).not.toBeNull();
    const { corners } = way;
    expect(corners.at(-1)).toEqual(to);
    expect(corners.length).toBeLessThanOrEqual(4);
    // (through the gap: some corner past the wall's end)
    expect(corners.some((c) => c.z > 4)).toBe(true);
    let at = from;
    for (const c of corners) {
      expect(crossesWall(at, c, [WALL])).toBe(false);
      at = c;
    }
    // (near the shortest: round the wall's end and back, about 2 × hypot(4, 4.3))
    expect(len(from, corners)).toBeLessThan(2 * Math.hypot(4, 4.3) * 1.25);
  });

  it('keeps a person’s room from the wall and round the solids', () => {
    const post = solidsOf([{ id: 'post', x: -2, z: 5.5, r: 0.6 }]);
    const g = wayGrid(AREA, { colliders: post, walls: [WALL] });
    const { corners } = wayRound(g, { x: -4, z: 0 }, { x: 4, z: 0 });
    for (const c of corners.slice(0, -1)) expect(Math.hypot(c.x - -2, c.z - 5.5)).toBeGreaterThan(0.6);
    for (const c of corners.slice(0, -1)) if (Math.abs(c.x) < 0.3) expect(c.z).toBeGreaterThan(4);
  });

  it('goes into its own solids (its route’s cot) and round everyone else’s', () => {
    const cot = solidsOf([{ id: 'cot', x: 4, z: 0, w: 2, d: 1 }]);
    expect(wayRound(wayGrid(AREA, { colliders: cot, walls: [WALL] }, { own: new Set(['cot']) }), { x: -4, z: 0 }, { x: 4, z: 0 })).not.toBeNull();
  });

  it('has none where the wall shuts the room in two, or past its budget', () => {
    const shut = wayGrid(AREA, { walls: [[0, -10, 0, 10, 0.12]] });
    expect(wayRound(shut, { x: -4, z: 0 }, { x: 4, z: 0 })).toBeNull();
    expect(wayRound(wayGrid(AREA, { walls: [WALL] }), { x: -4, z: 0 }, { x: 4, z: 0 }, { budget: 10 })).toBeNull();
  });

  it('opens few cells for a street’s size, within its budget', () => {
    const street = { x0: -60, x1: 60, z0: -60, z1: 60 };
    const fences = Array.from({ length: 12 }, (_, i) => [-50 + i * 9, -20, -50 + i * 9, 30, 0.12]);
    const g = wayGrid(street, { walls: fences });
    const t0 = performance.now();
    const way = wayRound(g, { x: -55, z: 0 }, { x: 55, z: 0 });
    const ms = performance.now() - t0;
    expect(way).not.toBeNull();
    expect(way.opened).toBeLessThan(WAY.budget);
    expect(g.nx * g.nz).toBe(240 * 240);
    expect(ms).toBeLessThan(200);
  });
});
