import { describe, expect, it } from 'vitest';
import { BLOOM_MOST, bloomReach, clippedShare, luminance, profile, ring, verdict } from './engine-samples.mjs';

// a picture w × h of one grey, then painted by `paint(x, y, d)` → a byte, d the distance from (cx, cy)
function picture(w, h, cx, cy, paint) {
  const px = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const v = paint(x, y, Math.hypot(x + 0.5 - cx, y + 0.5 - cy));
      px.set([v, v, v, 255], (y * w + x) * 4);
    }
  return px;
}
const [W, H, CX, CY, R] = [200, 200, 100, 100, 40];

describe('a stern’s picture, read off its pixels', () => {
  it('reads a pixel as light, not as its byte', () => {
    const px = new Uint8Array([255, 255, 255, 255, 0, 0, 0, 255, 188, 188, 188, 255]);
    expect(luminance(px, 0)).toBeCloseTo(1, 6);
    expect(luminance(px, 4)).toBe(0);
    // (sRGB 188 is about half the light of white)
    expect(luminance(px, 8)).toBeCloseTo(0.5, 1);
  });

  it('averages a ring between two radii and nothing outside it', () => {
    const px = picture(W, H, CX, CY, (x, y, d) => (d >= 20 && d <= 30 ? 255 : 0));
    expect(ring(px, W, H, CX, CY, 21, 29).mean).toBeCloseTo(1, 6);
    expect(ring(px, W, H, CX, CY, 0, 18).mean).toBe(0);
    expect(ring(px, W, H, CX, CY, 32, 60).max).toBe(0);
  });

  it('calls a white disc flat, and a bell that falls from throat to rim a bell', () => {
    const disc = profile(picture(W, H, CX, CY, (x, y, d) => (d < R ? 250 : 0)), W, H, CX, CY, R);
    expect(disc.flat).toBe(true);
    expect(disc.falls).toBe(false);
    const bell = profile(picture(W, H, CX, CY, (x, y, d) => (d < R ? Math.round(250 * Math.exp(-((d / R) ** 2) * 3)) : 0)), W, H, CX, CY, R);
    expect(bell.falls).toBe(true);
    expect(bell.flat).toBe(false);
    expect(bell.centre).toBeGreaterThan(bell.mid);
    expect(bell.mid).toBeGreaterThan(bell.rim);
    expect(bell.clipsPast).toBe(false);
  });

  it('finds white past the lip', () => {
    const spilled = profile(picture(W, H, CX, CY, (x, y, d) => (d < R * 1.3 ? 255 : 0)), W, H, CX, CY, R);
    expect(spilled.clipsPast).toBe(true);
  });

  it('measures how far the bloom reaches past the lip, in pixels and in bell widths', () => {
    const flat = picture(W, H, CX, CY, (x, y, d) => (d < R ? 250 : 0));
    // a halo that fades to nothing 24 px past the lip
    const bloomed = picture(W, H, CX, CY, (x, y, d) => (d < R ? 250 : Math.round(120 * Math.max(0, 1 - (d - R) / 24))));
    const reach = bloomReach(bloomed, flat, W, H, CX, CY, R);
    expect(reach.px).toBeGreaterThan(12);
    expect(reach.px).toBeLessThanOrEqual(24);
    expect(reach.bells).toBeCloseTo(reach.px / (2 * R), 2);
    expect(bloomReach(flat, flat, W, H, CX, CY, R)).toEqual({ px: 0, bells: 0 });
  });

  it('counts the share of a hull’s pixels the sun clips', () => {
    const px = new Uint8Array(4 * 4);
    px.set([255, 255, 255, 255, 255, 255, 200, 255, 100, 100, 100, 255, 255, 255, 255, 255]);
    expect(clippedShare(px, new Uint8Array([1, 1, 1, 0]))).toBeCloseTo(1 / 3, 3);
    expect(clippedShare(px, new Uint8Array(4))).toBe(0);
  });

  it('says in words what reads as wrong of a measured bell, and nothing of a right one', () => {
    const right = { px: { r: 40 }, falls: true, flat: false, clipsPast: false, bloom: { px: 10, bells: 0.12 }, beside: { light: 0.2 }, fiftyMetres: { light: 0.03 } };
    expect(verdict(right)).toEqual([]);
    expect(verdict({ ...right, falls: false, flat: true })).toEqual(['a flat disc: no falloff from throat to rim']);
    expect(verdict({ ...right, clipsPast: true })).toEqual(['white past the lip']);
    expect(verdict({ ...right, bloom: { px: 100, bells: BLOOM_MOST + 0.3 } })[0]).toMatch(/bloom reaches/);
    expect(verdict({ ...right, beside: { light: 0.01 }, fiftyMetres: { light: 0.02 } })).toEqual(['the hull beside it is no brighter than 50 m off']);
    expect(verdict({ ...right, beside: { light: 0 }, fiftyMetres: { light: null } })).toEqual(['the hull beside it takes no light from it']);
    // (no hull beside it to measure: not a fault of the engine's)
    expect(verdict({ ...right, beside: { light: null }, fiftyMetres: { light: null } })).toEqual([]);
    expect(verdict({ ...right, px: { r: 2 } })).toEqual(['too small on the screen to measure']);
  });
});
