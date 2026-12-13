import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { EARTH_MAPS, earthMap } from './earthMaps';

describe('the Earth’s maps', () => {
  it('names every map and its small copy, each on disk', () => {
    for (const name of EARTH_MAPS)
      for (const small of [false, true]) {
        const url = earthMap(name, small);
        expect(url).toMatch(small ? /-sm\.webp$/ : /[a-z]\.webp$/);
        expect(existsSync(new URL(`../../../public${url}`, import.meta.url))).toBe(true);
      }
  });
  it('refuses a map it does not have', () => {
    expect(() => earthMap('moon')).toThrow(/moon/);
  });
});
