import { describe, expect, it } from 'vitest';
import { joined } from './blast-pack.mjs';

describe('blast-pack', () => {
  it('keeps each pixel’s alpha its own when it resizes colour and alpha apart', async () => {
    // an atlas whose alpha climbs left to right and whose colour is flat
    const width = 32;
    const height = 16;
    const data = Buffer.alloc(width * height * 4);
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++) {
        const i = (y * width + x) * 4;
        data.set([100, 150, 200, Math.round((x / (width - 1)) * 255)], i);
      }
    const out = await joined({ data, width, height }, 48, 24);
    const alpha = (x, y) => out[(y * 48 + x) * 4 + 3];
    // every row the same, and the alpha still climbing across it
    for (let y = 0; y < 24; y++) expect(alpha(5, y)).toBe(alpha(5, 0));
    expect(alpha(2, 12)).toBeLessThan(alpha(24, 12));
    expect(alpha(24, 12)).toBeLessThan(alpha(45, 12));
    expect(Math.abs(alpha(24, 12) - 128)).toBeLessThan(12);
    expect(out[(12 * 48 + 24) * 4]).toBeCloseTo(100, -1);
  });
});
