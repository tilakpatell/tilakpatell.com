import { describe, expect, it } from 'vitest';
import { lookup } from '../../../astra/expedition.js';
import { NAMED_ASTRA } from './namedAstra.js';
import { namedOver } from './namedWorld.js';
import { styleOf } from './worldStyles.js';

describe('namedOver', () => {
  it('lays the style and then the row over the base, the row having the last word', () => {
    for (const row of NAMED_ASTRA) {
      const base = lookup(row.base);
      if (!base || base.k === 7) continue;
      const w = namedOver(row, base);
      expect(w.id, row.id).toBe(`n1:${row.id}`);
      expect(Object.getPrototypeOf(w)).toBe(base);
      for (const [k, v] of Object.entries(row.astra)) if (k !== 'world') expect(w[k], `${row.id} ${k}`).toEqual(v);
      const styled = styleOf(row, base);
      if (styled?.materials) expect(w.materials).toEqual(styled.materials);
      if (styled?.astra.ray && !('ray' in row.astra)) expect(w.ray).toEqual(styled.astra.ray);
    }
  });
});
