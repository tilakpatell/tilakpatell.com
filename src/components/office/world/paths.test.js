import { describe, expect, it } from 'vitest';
import { pushOut } from '../../middleearth/towns/walker';
import { AMBLES, CARS, COLLIDERS, SEATS, WALLS } from './layout';
import { amblePaths, collidersFor, findPath, isFree } from './paths';

const free = (p, r = 0.3, colliders = COLLIDERS) => {
  const [x, z] = pushOut(p.x, p.z, r, colliders, WALLS);
  return Math.hypot(x - p.x, z - p.z) < 1e-3;
};
const length = (path) => path.reduce((n, p, i) => (i ? n + Math.hypot(p.x - path[i - 1].x, p.z - path[i - 1].z) : 0), 0);

describe('findPath', () => {
  it('goes round a wall in the way', () => {
    const walls = [[0, -2, 0, 2, 0.1]];
    const path = findPath({ x: -1, z: 0 }, { x: 1, z: 0 }, { walls, colliders: [], radius: 0.3, bounds: { x0: -4, x1: 4, z0: -4, z1: 4 } });
    expect(path).not.toBeNull();
    expect(path[0]).toEqual({ x: -1, z: 0 });
    expect(path[path.length - 1]).toEqual({ x: 1, z: 0 });
    // it had to go past an end of the wall
    expect(Math.max(...path.map((p) => Math.abs(p.z)))).toBeGreaterThan(2);
  });

  it('is straight when nothing is in the way', () => {
    const path = findPath({ x: -1, z: 0 }, { x: 1, z: 0.5 }, { walls: [], colliders: [], radius: 0.3, bounds: { x0: -4, x1: 4, z0: -4, z1: 4 } });
    expect(path).toHaveLength(2);
  });

  it('says so when there is no way through', () => {
    const walls = [
      [-3, -3, 3, -3, 0.1],
      [3, -3, 3, 3, 0.1],
      [3, 3, -3, 3, 0.1],
      [-3, 3, -3, -3, 0.1],
    ];
    expect(findPath({ x: 0, z: 0 }, { x: 5, z: 0 }, { walls, colliders: [], radius: 0.3, bounds: { x0: -6, x1: 6, z0: -6, z1: 6 } })).toBeNull();
  });
});

describe('the office amblers', () => {
  const paths = amblePaths();
  it('every one has a way there, clear of desks, chairs and walls', () => {
    expect(paths.length).toBe(AMBLES.length);
    for (const a of paths) {
      expect(a.path, a.who).not.toBeNull();
      // (their own chair is what they're getting out of)
      const chair = SEATS.find((x) => x.who === a.who).chair;
      const others = COLLIDERS.filter((c) => !(c.kind === 'circle' && Math.hypot(c.x - chair.x, c.z - chair.z) < 0.01));
      expect(a.path.length).toBeGreaterThan(1);
      // sampled every 10 cm along the way, nothing is in it
      for (let i = 1; i < a.path.length; i++) {
        const p = a.path[i - 1];
        const q = a.path[i];
        const n = Math.ceil(Math.hypot(q.x - p.x, q.z - p.z) / 0.1);
        for (let k = 0; k <= n; k++) {
          const s = { x: p.x + ((q.x - p.x) * k) / n, z: p.z + ((q.z - p.z) * k) / n };
          expect(free(s, 0.22, others), `${a.who} at ${s.x.toFixed(2)},${s.z.toFixed(2)}`).toBe(true);
        }
      }
      expect(length(a.path)).toBeLessThan(40);
    }
  });
});

describe('whether a body stands clear', () => {
  // the question as it was asked before the floor was laid out in squares:
  // of every collider and wall there is
  const plain = (x, z, r, colliders, walls) => {
    for (const c of colliders) if (c.kind === 'circle' && Math.hypot(x - c.x, z - c.z) < c.r + r - 1e-6) return false;
    const [px, pz] = pushOut(x, z, r, colliders, walls);
    return Math.hypot(px - x, pz - z) < 1e-4;
  };

  it('is answered by what’s near a spot exactly as by everything on the floor', () => {
    const lists = [COLLIDERS, collidersFor(SEATS[0]), collidersFor(SEATS[SEATS.length - 1])];
    let clear = 0;
    let n = 0;
    for (const colliders of lists)
      for (const r of [0.22, 0.26, 0.3])
        for (let x = -15; x <= 15; x += 0.23)
          for (let z = -8.5; z <= 8.5; z += 0.19) {
            const want = plain(x, z, r, colliders, WALLS);
            if (isFree(x, z, r, colliders, WALLS) !== want) throw new Error(`at ${x.toFixed(2)}, ${z.toFixed(2)} (a body ${r} wide): ${want} of everything, ${!want} of what’s near`);
            clear += want;
            n += 1;
          }
    // (the floor is neither all clear nor all taken: both answers were asked for)
    expect(clear).toBeGreaterThan(n * 0.2);
    expect(clear).toBeLessThan(n * 0.9);
  });

  it('tries a body wider than the squares reach against everything', () => {
    const post = [{ kind: 'circle', x: 0, z: 0, r: 0.2 }];
    expect(isFree(1.5, 0, 1.4, post, [])).toBe(false);
    expect(isFree(1.7, 0, 1.4, post, [])).toBe(true);
    expect(isFree(0, 1.2, 1.2, [], [[-3, 0, 3, 0, 0.1]])).toBe(false);
  });

  it('keeps one list of colliders a seat', () => {
    expect(collidersFor(SEATS[0])).toBe(collidersFor(SEATS[0]));
    expect(collidersFor(SEATS[0]).length).toBe(COLLIDERS.length - 1);
  });
});

describe('Scranton parking stalls', () => {
  it('puts each front bumper in its stall and leaves a walkable gap alongside', () => {
    for (const [x, z, turn] of CARS) {
      expect(Math.abs(Math.sin(turn))).toBeCloseTo(1);
      expect(isFree(x + Math.sin(turn) * 2, z, 0.2, COLLIDERS, WALLS)).toBe(false);
      expect(isFree(x, z + 1.5, 0.25, COLLIDERS, WALLS)).toBe(true);
    }
  });
});
