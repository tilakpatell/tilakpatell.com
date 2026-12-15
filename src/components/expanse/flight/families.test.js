import { describe, expect, it } from 'vitest';
import { FAMILIES } from '../../../lib/space/families';
import { expanseRow, flightRoute } from './planets';
import { starOf } from './star';

describe('landings in the named systems', () => {
  it('accepts generated planet and moon links and lights them by the right star', () => {
    for (const f of FAMILIES) {
      const id = f.slots[0].id.toLowerCase();
      const row = expanseRow(id);
      for (const addr of row.moons ? [id, `${id}:0`] : [id]) {
        const { spec } = flightRoute(addr, { search: '?at=12,-40,90' });
        expect(spec.id).toBe(addr);
        expect(starOf(spec)?.class).toBe(f.spectral);
      }
      // (the slot a named world has, or had: Halcyon's was Earth's and is empty, lib/space/families.js)
      expect(expanseRow(`${f.id}:${f.count - 1}`)).toBeNull();
    }
  });
});
