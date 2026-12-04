import { describe, expect, it } from 'vitest';
import { makeRider, stride } from './riders';

describe('a rider on the Road', () => {
  it('is a cloak and a staff: two meshes, a traveller’s height', () => {
    const f = makeRider();
    const meshes = [];
    f.group.traverse((o) => o.isMesh && meshes.push(o));
    expect(meshes).toHaveLength(2);
    expect(f.top).toBeCloseTo(1.5);
    expect(f.group.children).toEqual([f.body]); // (the ghost's own height goes on the group, the walk on the body in it)
    f.dispose();
  });

  it('rises and sways walking, and comes to rest at a hold', () => {
    const f = makeRider();
    for (let i = 0; i < 120; i++) stride(f, i / 60 + 0.1, { moving: true }, 1 / 60);
    expect(f.gait).toBeGreaterThan(0.99);
    expect(f.body.position.y).toBeGreaterThan(0);
    expect(f.body.position.y).toBeLessThanOrEqual(0.035);
    for (let i = 0; i < 240; i++) stride(f, 2 + i / 60, { moving: false }, 1 / 60);
    expect(f.body.position.y).toBeCloseTo(0, 3);
    expect(f.body.rotation.z).toBeCloseTo(0, 3);
    expect(f.staff.rotation.x).toBeCloseTo(0, 2);
    f.dispose();
  });
});
