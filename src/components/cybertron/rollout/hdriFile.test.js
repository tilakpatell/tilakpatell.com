import { describe, expect, it } from 'vitest';
import { existsSync } from 'node:fs';
import { hdriFile } from './hdriFile';

describe('the sky Roll out lights from', () => {
  it('is the 2,048 copy on High and Ultra, the 512 file below', () => {
    expect(hdriFile('kaon', 'ultra')).toBe('/games/hdri/kaon-hq.hdr');
    expect(hdriFile('kaon', 'high')).toBe('/games/hdri/kaon-hq.hdr');
    expect(hdriFile('kaon', 'mid')).toBe('/games/hdri/kaon.hdr');
    expect(hdriFile('kaon', 'low')).toBe('/games/hdri/kaon.hdr');
  });
  it('names files that are there, both sizes of each sky', () => {
    for (const name of ['jasper', 'mission', 'kaon'])
      for (const level of ['ultra', 'low']) expect(existsSync(`public${hdriFile(name, level)}`)).toBe(true);
  });
});
