import { describe, expect, it } from 'vitest';
import { linear, luminanceStats } from './luminance.mjs';

describe('luminance', () => {
  it('takes sRGB back to linear light', () => {
    expect(linear(0)).toBe(0);
    expect(linear(255)).toBe(1);
    expect(linear(188)).toBeCloseTo(0.5, 2);
  });

  it('counts the dark, the clipped and the mean', () => {
    // two black pixels, one white, one mid grey
    const px = Uint8Array.from([0, 0, 0, 0, 0, 0, 255, 255, 255, 188, 188, 188]);
    const s = luminanceStats(px, 3);
    expect(s.dark).toBe(0.5);
    expect(s.clipped).toBe(0.25);
    expect(s.mean).toBeCloseTo(0.375, 2);
  });

  it('reads past an alpha channel', () => {
    const px = Uint8Array.from([255, 255, 255, 0, 0, 0, 0, 255]);
    expect(luminanceStats(px, 4).clipped).toBe(0.5);
  });
});
