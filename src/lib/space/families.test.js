import { describe, expect, it } from 'vitest';
import { FAMILIES, familyOf, systemAtNumber } from './families';

describe('the stars with a named world', () => {
  it('reserves one different system per world and leaves the generated addresses round it', () => {
    for (const k of ['world', 'sun', 'id']) expect(new Set(FAMILIES.map((f) => f[k])).size).toBe(12);
    for (const f of FAMILIES) {
      expect(f.slots.at(-1).id).toBe(f.world);
      for (const id of [f.sun, f.id, ...f.slots.map((s) => s.id)]) expect(familyOf(id)).toBe(f);
      expect(familyOf(`${f.slots[0].id.toLowerCase()}:1`)).toBe(f);
      expect(familyOf(`${f.id}:${f.slots.length - 1}`)).toBeNull();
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
