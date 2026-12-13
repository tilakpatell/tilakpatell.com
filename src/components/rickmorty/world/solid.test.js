import { describe, expect, it } from 'vitest';
import { PERSON_R, keepApart, ownSolids, pastPeople, settle, solidGrid, solidsOf } from './solid';

const dist = ([x, z], o) => Math.hypot(x - o.x, z - o.z);

describe('solidsOf', () => {
  it('makes a place’s boxes and posts the walker’s, keeping their ids, tops and ledges', () => {
    const [box, post] = solidsOf([{ id: 'crate', x: 1, z: 2, w: 2, d: 1, turn: 0.5, top: 0.9 }, { id: 'pillar', x: -3, z: 0, r: 0.6, ledge: true }]);
    expect(box).toEqual({ kind: 'box', id: 'crate', x: 1, z: 2, w: 2, d: 1, turn: 0.5, top: 0.9 });
    expect(post).toEqual({ kind: 'circle', id: 'pillar', x: -3, z: 0, r: 0.6, ledge: true });
  });
});

describe('solidGrid', () => {
  it('finds what’s near among hundreds, and nothing far', () => {
    const many = Array.from({ length: 400 }, (_, i) => ({ kind: 'circle', id: `t${i}`, x: (i % 20) * 10, z: Math.floor(i / 20) * 10, r: 0.5 }));
    const g = solidGrid(many, [[0, 55, 200, 55, 0.1]]);
    const near = g.near(50, 50, 1.5);
    expect(near.colliders.map((c) => c.id)).toContain('t105');
    expect(near.colliders.length).toBeLessThan(10);
    expect(near.walls).toHaveLength(1);
    expect(g.near(50, 20, 1).walls).toHaveLength(0);
  });

  it('hands a few back whole', () => {
    const few = [{ kind: 'circle', id: 'a', x: 0, z: 0, r: 1 }];
    expect(solidGrid(few).near(100, 100, 1).colliders).toBe(few);
  });
});

describe('ownSolids', () => {
  it('names the solids a route’s stops stand in, and no other', () => {
    const cs = solidsOf([{ id: 'cot', x: 0, z: 0, w: 1, d: 2 }, { id: 'crate', x: 5, z: 0, w: 1, d: 1 }]);
    expect([...ownSolids(cs, [[0, 0.5], [10, 0]])]).toEqual(['cot']);
  });
});

describe('settle', () => {
  const grid = solidGrid(solidsOf([{ id: 'counter', x: 0, z: 0, w: 4, d: 1 }, { id: 'step', x: 6, z: 0, w: 2, d: 2, top: 0.2 }, { id: 'bed', x: 0, z: 6, w: 2, d: 2 }]), [[-5, 10, 5, 10, 0.1]]);

  it('pushes a person out of a counter and off a wall', () => {
    const [x, z] = settle(0.5, 0.2, PERSON_R, { grid });
    expect(Math.abs(z)).toBeGreaterThanOrEqual(0.5 + PERSON_R - 1e-6);
    expect(x).toBeCloseTo(0.5);
    const [, wz] = settle(0, 9.9, PERSON_R, { grid });
    expect(wz).toBeLessThanOrEqual(10 - 0.1 - PERSON_R + 1e-6);
  });

  it('leaves alone what’s under its feet, and its own', () => {
    expect(settle(6, 0, PERSON_R, { grid })).toEqual([6, 0]);
    expect(settle(0, 6, PERSON_R, { grid, own: new Set(['bed']) })).toEqual([0, 6]);
    expect(settle(0, 6, PERSON_R, { grid })).not.toEqual([0, 6]);
  });

  it('keeps people apart, the player too, and a wall wins over a shove', () => {
    const at = settle(3, 3, PERSON_R, { people: [{ x: 3.2, z: 3, r: 0.4 }] });
    expect(dist(at, { x: 3.2, z: 3 })).toBeCloseTo(0.7);
    // shoved toward the counter, it ends outside both... or at least outside the counter
    const [, z] = settle(0, 0.9, PERSON_R, { grid, people: [{ x: 0, z: 1.3, r: 0.4 }] });
    expect(z).toBeGreaterThanOrEqual(0.5 + PERSON_R - 1e-6);
  });
});

describe('pastPeople', () => {
  // (what a walker keeps him out of, as its own push does it: a wall 10 m long, its face at z -0.5)
  const wall = solidsOf([{ id: 'wall', x: 0, z: -1, w: 10, d: 1 }]);
  const push = (x, z) => settle(x, z, 0.4, { grid: solidGrid(wall) });

  it('stops a walk at the person in the way', () => {
    const to = pastPeople(push, { x: 0, z: 3 }, { x: 0, z: 2.1 }, [{ x: 0, z: 1.6, r: PERSON_R }], 0.4);
    expect(Math.hypot(to.x - 0, to.z - 1.6)).toBeGreaterThanOrEqual(0.7 - 1e-6);
  });

  it('holds him where he was when a person stands between him and a wall', () => {
    // (the wall's face at z -0.5, the person 0.5 off it: a gap of 0.7 m for a body 0.8 across)
    const prev = { x: -0.6, z: 0 };
    const to = pastPeople(push, prev, { x: -0.2, z: 0 }, [{ x: 0, z: 0.5, r: PERSON_R }], 0.4);
    expect(to).toEqual(prev);
  });

  it('lets him walk where no one is', () => {
    expect(pastPeople(push, { x: 0, z: 3 }, { x: 0.1, z: 3 }, [{ x: 5, z: 5 }], 0.4)).toEqual({ x: 0.1, z: 3 });
    expect(pastPeople(push, { x: 0, z: 3 }, { x: 0.1, z: 3 }, [], 0.4)).toEqual({ x: 0.1, z: 3 });
  });
});

describe('keepApart', () => {
  const gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

  it('parts two who walk into each other, half each', () => {
    const [a, b] = keepApart([
      { x: 0, z: 0 },
      { x: 0.2, z: 0 },
    ]);
    expect(gap(a, b)).toBeCloseTo(2 * PERSON_R);
    expect(a.x).toBeCloseTo(-0.2);
    expect(b.x).toBeCloseTo(0.4);
  });

  it('moves only the one walking, round whoever’s fixed (sat, at a post, the visitor)', () => {
    const rick = { x: 1, z: 1, r: 0.42, fixed: true };
    const sat = { x: 3, z: 3, fixed: true };
    const list = keepApart([{ x: 1.1, z: 1 }, rick, { x: 3, z: 3.1 }, sat]);
    expect(rick).toMatchObject({ x: 1, z: 1 });
    expect(sat).toMatchObject({ x: 3, z: 3 });
    expect(gap(list[0], rick)).toBeCloseTo(0.72);
    expect(gap(list[2], sat)).toBeCloseTo(2 * PERSON_R);
  });

  it('parts two on the very same spot the same way every time, and leaves the far apart be', () => {
    const one = keepApart([{ x: 5, z: 5 }, { x: 5, z: 5 }, { x: 20, z: 20 }]);
    const two = keepApart([{ x: 5, z: 5 }, { x: 5, z: 5 }, { x: 20, z: 20 }]);
    expect(one).toEqual(two);
    expect(gap(one[0], one[1])).toBeCloseTo(2 * PERSON_R);
    expect(one[2]).toEqual({ x: 20, z: 20 });
  });

  it('lets whoever moved out of the solids, a wall over a shove', () => {
    // (a wall along z = 0: nobody's south of it)
    const push = (x, z) => [x, Math.max(z, PERSON_R)];
    const [a, b] = keepApart([{ x: 0, z: 0.35 }, { x: 0, z: 0.5 }], { push });
    expect(a.z).toBeGreaterThanOrEqual(PERSON_R);
    expect(b.z).toBeGreaterThanOrEqual(PERSON_R);
    expect(gap(a, b)).toBeGreaterThan(0.5);
  });
});
