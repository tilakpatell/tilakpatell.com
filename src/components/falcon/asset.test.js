import { describe, expect, it } from 'vitest';
import { asset } from './asset';

describe('where the explorer’s files are', () => {
  it('puts a file under the explorer’s own public folder, with or without a leading slash', () => {
    expect(asset('art/ship.bin')).toBe('/falcon/art/ship.bin');
    expect(asset('/hold/ambient.bin')).toBe('/falcon/hold/ambient.bin');
    expect(asset('/credits.html')).toBe('/falcon/credits.html');
  });
  it('leaves a path already under it as it is, so a part loaded from another page is not sent to /falcon/falcon/', () => {
    expect(asset('/falcon/hold/ambient.bin')).toBe('/falcon/hold/ambient.bin');
    expect(asset(asset('cockpit/cabin.bin'))).toBe('/falcon/cockpit/cabin.bin');
  });
});
