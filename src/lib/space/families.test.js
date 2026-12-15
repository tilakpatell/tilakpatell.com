import { describe, expect, it } from 'vitest';
import { FAMILIES, familyOf, systemAtNumber } from './families';

describe('the stars with a named world', () => {
  it('reserves one different system per world and leaves the generated addresses round it', () => {
    for (const k of ['sun', 'id']) expect(new Set(FAMILIES.map((f) => f[k])).size).toBe(12);
    // (eleven named worlds: Halcyon's was Earth, which is home now, and its system keeps its number with that slot empty)
    expect(FAMILIES.filter((f) => f.world).length).toBe(11);
    expect(new Set(FAMILIES.map((f) => f.world).filter(Boolean)).size).toBe(11);
    expect(FAMILIES.find((f) => f.sun === 'halcyon')).toMatchObject({ world: null, id: 'E:1,2:806', count: 5 });
    for (const f of FAMILIES) {
      if (f.world) expect(f.slots.at(-1).id).toBe(f.world);
      else expect(f.slots.map((s) => s.id)).toEqual([0, 1, 2, 3].map((j) => `${f.id}:${j}`));
      for (const id of [f.sun, f.id, ...f.slots.map((s) => s.id)]) expect(familyOf(id)).toBe(f);
      expect(familyOf(`${f.slots[0].id.toLowerCase()}:1`)).toBe(f);
      expect(familyOf(`${f.id}:${f.count - 1}`)).toBeNull();
      const host = { host: f.sun, i: f.i };
      const sector = { systems: [{ i: 0 }, host] };
      expect(systemAtNumber(sector, f.i)).toBe(host);
      expect(systemAtNumber(sector, 1)).toBeUndefined();
      expect(systemAtNumber(sector, 0)).toEqual({ i: 0 });
    }
    expect(familyOf('starwars')).toBeNull();
    expect(familyOf('__proto__')).toBeNull();
  });
});
