import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DIMENSIONS } from './dimensions';

describe('the illustrated destinations on the portal gun', () => {
  it.each(DIMENSIONS)('has both sizes of the $name horizon', ({ id }) => {
    for (const suffix of ['', '-sm']) {
      expect(existsSync(new URL(`../../../public/art/curve/${id}${suffix}.webp`, import.meta.url))).toBe(true);
    }
  });
});
