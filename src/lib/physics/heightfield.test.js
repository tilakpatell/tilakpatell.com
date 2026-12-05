import { beforeAll, describe, expect, it } from 'vitest';
import { GROUPS, createPhysics } from './world';
import { addHeightfield, addHoledGround } from './heightfield';
import { seeded } from '../seeded';

let physics;
beforeAll(async () => {
  physics = await createPhysics();
});

describe('addHeightfield', () => {
  it('is the grid’s ground exactly: 200 rays down hit it', () => {
    // (a tilted plane, steeper along x than along z, so a grid read the wrong
    // way round shows; every way of cutting it into triangles is the plane)
    const cx = 2;
    const cz = -1;
    const n = 65;
    const size = 64;
    const plane = (lx, lz) => 3 + 0.25 * lx - 0.1 * lz;
    const heights = new Float32Array(n * n);
    for (let iz = 0; iz < n; iz++) for (let ix = 0; ix < n; ix++) heights[iz * n + ix] = plane((ix * size) / (n - 1), (iz * size) / (n - 1));
    const hf = addHeightfield(physics, { heights, x: cx * size, z: cz * size });
    physics.world.step();
    const { Ray } = physics.RAPIER;
    const rand = seeded(42);
    for (let i = 0; i < 200; i++) {
      const lx = rand() * size;
      const lz = rand() * size;
      const hit = physics.world.castRay(new Ray({ x: cx * size + lx, y: 100, z: cz * size + lz }, { x: 0, y: -1, z: 0 }), 1000, true);
      expect(hit).toBeTruthy();
      expect(Math.abs(100 - hit.timeOfImpact - plane(lx, lz))).toBeLessThan(1e-3);
    }
    physics.remove(hf);
  });

  it('is a floor: a bumper falls through it', () => {
    const hf = addHeightfield(physics, { heights: new Float32Array(65 * 65), x: 0, z: 0 });
    expect(hf.colliders[0].collisionGroups()).toBe(GROUPS.floor); // (the floor's groups: groups.js)
    expect(hf.body.isFixed()).toBe(true);
    physics.remove(hf);
  });
});

describe('addHoledGround', () => {
  // (a flat 64 m ground at 5 m with a hole 10 m square at x 20…30, z 20…30)
  const hole = (x, z) => x > 20 && x < 30 && z > 20 && z < 30;
  const down = (x, z) => physics.world.castRay(new physics.RAPIER.Ray({ x, y: 50, z }, { x: 0, y: -1, z: 0 }), 100, true);

  it('is the ground where there is no hole, and nothing over one', () => {
    const g = addHoledGround(physics, { heights: new Float32Array(65 * 65).fill(5), x: 0, z: 0, hole });
    physics.world.step();
    expect(50 - down(10, 10).timeOfImpact).toBeCloseTo(5, 3);
    expect(50 - down(40, 25).timeOfImpact).toBeCloseTo(5, 3);
    expect(down(25, 25)).toBeNull();
    expect(g.colliders[0].collisionGroups()).toBe(GROUPS.floor);
    physics.remove(g);
  });

  it('is nothing when all of it is a hole', () => {
    expect(addHoledGround(physics, { heights: new Float32Array(65 * 65), hole: () => true })).toBeNull();
  });
});
