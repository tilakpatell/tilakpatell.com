import { describe, expect, it } from 'vitest';
import { asset } from './asset';

describe('where the explorer’s files are', () => {
  it('puts a file under the explorer’s own public folder, with or without a leading slash', () => {
    expect(asset('art/ship.bin')).toBe('/falcon/art/ship.bin');
    expect(asset('/hold/ambient.bin')).toBe('/falcon/hold/ambient.bin');
    expect(asset('/credits.html')).toBe('/falcon/credits.html');
  });
});
