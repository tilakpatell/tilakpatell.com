import { describe, expect, it } from 'vitest';
import { BASES, baseOf, worldOf } from './world';
import { generatedSpecOf } from '../../../../lib/land/flight/generated';
import { randomSystems } from '../../../../lib/land/flight/fixtures/generated';

const star = { temp: 5600 };
const world = (id, k, rings = false) => ({ id, k, rings, seed: 1, r: 4000, pos: { x: 1 }, localPos: { x: 2 }, star, generated: true });

describe('the world Astra draws for a site row', () => {
  it('stands on Astra’s first world of the kind, ringless, or one near it', () => {
    const table = { 'u1:mw:0:1': world('a', 3, true), 'u1:mw:0:4': world('b', 1), 'u1:mw:2:0': world('c', 3), 'u1:mw:3:3': world('d', 0) };
    const lookup = (id) => table[id];
    expect(BASES).toHaveLength(54);
    expect(baseOf(0, lookup).id).toBe('d');
    expect(baseOf(3, lookup).id).toBe('c');
    expect(baseOf(4, lookup).id).toBe('c');
    expect(baseOf(6, lookup).id).toBe('b');
    expect(baseOf(1, () => undefined)).toBeNull();
  });

  it('keeps the base’s star, orbit and frame, and takes the row’s seed, size and air', () => {
    const row = randomSystems(3, 9).flat().find((r) => r.type === 'forest' || r.type === 'rock');
    const profile = generatedSpecOf(row, row.type).astra;
    const base = world('b', profile.k);
    const o = worldOf(profile, base, 'site world');
    expect(o.star).toBe(star);
    expect(o.pos).toBe(base.pos);
    expect(o.localPos).toBe(base.localPos);
    expect(o.generated).toBe(true);
    expect(o.seed).toBe(profile.seed);
    expect(o.k).toBe(profile.k);
    expect(o.r).toBe(profile.radiusKm);
    expect(o.rings).toBe(false);
    expect(o.world.regime).toBe(profile.regime);
    expect(o).not.toHaveProperty('radiusKm');
    expect(base.seed).toBe(1);
  });
});
