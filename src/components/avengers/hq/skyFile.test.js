import { describe, expect, it } from 'vitest';
import { envFile } from './skyFile';
import { SKIES } from './catalog';

const skies = { noon: { hq: 2048 }, night: {} };

describe('the file a sky lights from', () => {
  it('is the 2,048 copy on High and Ultra, where there is one', () => {
    expect(envFile('noon', { level: 'ultra', skies })).toBe('sky/noon/env-hq.hdr');
    expect(envFile('noon', { level: 'high', skies })).toBe('sky/noon/env-hq.hdr');
  });
  it('is the 512 file on Mid and Low, and for a sky with no copy', () => {
    expect(envFile('noon', { level: 'mid', skies })).toBe('sky/noon/env.hdr');
    expect(envFile('noon', { level: 'low', skies })).toBe('sky/noon/env.hdr');
    expect(envFile('night', { level: 'ultra', skies })).toBe('sky/night/env.hdr');
    expect(envFile('gone', { level: 'ultra', skies })).toBe('sky/gone/env.hdr');
  });
  it('has a copy for every sky a world loads', () => {
    for (const name of ['airfield', 'dusk', 'hall', 'midtown', 'noon', 'pines', 'storm']) expect(SKIES[name].hq).toBe(2048);
  });
});
