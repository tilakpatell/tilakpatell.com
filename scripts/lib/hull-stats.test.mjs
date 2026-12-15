import { describe, expect, it } from 'vitest';
import { CLIP, hullStats } from './hull-stats.mjs';

// Two frames of n pixels: the background black in both, the hull's pixels as given in the first.
const frames = (hull, sky = 6) => {
  const a = new Uint8Array((hull.length + sky) * 3);
  hull.forEach((p, i) => a.set(p, i * 3));
  return [a, new Uint8Array(a.length)];
};

describe('a hull’s pixels, from a frame with it and a frame without', () => {
  it('counts only the pixels that moved', () => {
    const s = hullStats(...frames([[120, 120, 120], [60, 60, 60]], 6));
    expect(s.pixels).toBe(2);
    expect(s.share).toBeCloseTo(0.25, 6);
  });
  it('calls a pixel clipped only when every channel is at the top, crushed only when every one is at the bottom', () => {
    const [a, b] = frames([[255, 255, 255], [255, 252, 250], [255, 255, 200], [120, 120, 120]]);
    expect(hullStats(a, b).clipped).toBeCloseTo(0.5, 6);
    // (a black hull pixel over a lit background still moved)
    const lit = new Uint8Array([200, 200, 200, 200, 200, 200]);
    const hull = new Uint8Array([2, 3, 4, 90, 90, 90]);
    expect(hullStats(hull, lit).crushed).toBeCloseTo(0.5, 6);
  });
  it('reads luminance in linear light: the display’s mid grey is 0.21, not a half', () => {
    const s = hullStats(...frames([[128, 128, 128]]));
    expect(s.p50).toBeCloseTo(0.2159, 3);
    expect(s.mean).toBeCloseTo(128, 3);
  });
  it('sets the lit plate against the trench as the 90th centile over the 10th', () => {
    const hull = [...Array(50).fill([188, 188, 188]), ...Array(50).fill([64, 64, 64])];
    const s = hullStats(...frames(hull));
    expect(s.contrast).toBeCloseTo(s.p90 / s.p10, 9);
    expect(s.contrast).toBeGreaterThan(9);
    expect(s.contrast).toBeLessThan(11);
  });
  it('finds a grey hull colourless and a tinted one not', () => {
    expect(hullStats(...frames([[90, 90, 90]])).saturation).toBe(0);
    expect(hullStats(...frames([[100, 80, 60]])).saturation).toBeCloseTo(0.4, 6);
  });
  it('sums its histogram to one, and holds the bar at two in a hundred', () => {
    const s = hullStats(...frames([[10, 10, 10], [130, 130, 130], [250, 250, 250]]));
    expect(s.histogram.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 3);
    expect(CLIP).toBe(0.02);
  });
  it('is all zeros with no hull in the frame', () => {
    const z = new Uint8Array(12);
    expect(hullStats(z, z).pixels).toBe(0);
  });
});
