import { describe, expect, it } from 'vitest';
import { PROPS, holdImpulse, physicsWithRetry, placeable } from './force';
import { CORRIDOR_PROPS } from './corridor';
import { HANGAR_PROPS } from './hangar';

describe('the rooms’ loose things', () => {
  const room = { bounds: [-2, 2, -10, 10], walkable: (x, z) => !(Math.abs(x) < 0.5 && Math.abs(z) < 0.5) };
  it('stands only where the walker could stand, inside the room', () => {
    const list = [
      { kind: 'crate', x: 1, z: 0 },
      { kind: 'crate', x: 0, z: 0 }, // on a console
      { kind: 'barrel', x: 3, z: 0 }, // through the wall
      { kind: 'lamp', x: 1, z: 1 }, // not a kind
    ];
    expect(placeable(room, list).map((p) => `${p.kind}@${p.x}`)).toEqual(['crate@1']);
  });
  it('knows every kind the rooms list, each with its file and mass', () => {
    for (const p of [...HANGAR_PROPS, ...CORRIDOR_PROPS]) {
      expect(PROPS[p.kind]?.file).toMatch(/\.glb$/);
      expect(PROPS[p.kind].mass).toBeGreaterThan(0);
    }
  });
  it('keeps the corridor’s against its walls, so the way stays open', () => {
    for (const p of CORRIDOR_PROPS) expect(Math.abs(p.x)).toBeGreaterThan(1);
  });
});

describe('the grip’s hold', () => {
  it('pulls toward the target and holds against gravity', () => {
    const up = holdImpulse([0, 1, 0], [0, 0, 0], [0, 2, 0], 50, 1 / 60);
    expect(up[1]).toBeGreaterThan(50 * 9.81 / 60);
    const still = holdImpulse([0, 2, 0], [0, 0, 0], [0, 2, 0], 50, 1 / 60);
    expect(still[1]).toBeCloseTo(50 * 9.81 / 60);
    expect(still[0]).toBe(0);
  });
  it('damps a body already moving', () => {
    const [x] = holdImpulse([0, 2, 0], [3, 0, 0], [0, 2, 0], 50, 1 / 60);
    expect(x).toBeLessThan(0);
  });
});

describe('the physics, asked again', () => {
  it('tries again when a load fails, and takes the first that comes', async () => {
    let calls = 0;
    const world = { step() {} };
    const make = () => (++calls < 3 ? Promise.reject(new Error('timed out')) : Promise.resolve(world));
    expect(await physicsWithRetry(make, 3)).toBe(world);
    expect(calls).toBe(3);
  });
  it('gives up after its tries, with no world', async () => {
    let calls = 0;
    expect(await physicsWithRetry(() => (calls++, Promise.reject(new Error('offline'))), 2)).toBeNull();
    expect(calls).toBe(2);
  });
});
