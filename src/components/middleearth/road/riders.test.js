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

  it('raises the staff to hail, shakes it at a deed done, and lowers it after', () => {
    const f = makeRider();
    const rest = f.staff.position.y;
    for (let i = 0; i < 60; i++) stride(f, i / 60, { moving: false, emote: { id: 'wave', t: i / 60 } }, 1 / 60);
    expect(f.lift).toBeGreaterThan(0.95);
    expect(f.staff.position.y).toBeGreaterThan(rest + 0.3);
    // (the wire holds a wave longer than the staff is held up)
    for (let i = 0; i < 120; i++) stride(f, 1 + i / 60, { moving: false, emote: { id: 'wave', t: 4 + i / 60 } }, 1 / 60);
    expect(f.staff.position.y).toBeCloseTo(rest, 2);
    for (let i = 0; i < 40; i++) stride(f, 3 + i / 60, { moving: false, emote: { id: 'cheer', t: i / 60 } }, 1 / 60);
    expect(f.staff.position.y).toBeGreaterThan(rest + 0.3);
    for (let i = 0; i < 240; i++) stride(f, 4 + i / 60, { moving: false }, 1 / 60);
    expect(f.staff.position.y).toBeCloseTo(rest, 3);
    expect(f.body.position.y).toBeCloseTo(0, 3);
    f.dispose();
  });
});
