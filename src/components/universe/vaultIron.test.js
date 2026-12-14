import { describe, expect, it } from 'vitest';
import { ironAt, ironMaps } from './vaultIron';

const luma = (s) => 0.2126 * s.r + 0.7152 * s.g + 0.0722 * s.b;

describe('the Vault’s iron', () => {
  it('is a number for every texel: a colour, a height and a roughness in range', () => {
    for (let i = 0; i < 400; i++) {
      const s = ironAt((i * 0.618) % 1, (i * 0.137) % 1);
      for (const c of [s.r, s.g, s.b]) {
        expect(c).toBeGreaterThanOrEqual(0);
        expect(c).toBeLessThanOrEqual(255);
      }
      expect(s.h).toBeGreaterThanOrEqual(0);
      expect(s.h).toBeLessThanOrEqual(1);
      expect(s.rough).toBeGreaterThanOrEqual(0.18);
      expect(s.rough).toBeLessThanOrEqual(1);
    }
  });

  it('is dark iron: never brighter than a mid grey, and warm rather than blue', () => {
    let warm = 0;
    for (let i = 0; i < 400; i++) {
      const s = ironAt((i * 0.618) % 1, (i * 0.137) % 1);
      expect(luma(s)).toBeLessThan(128);
      if (s.r >= s.b) warm++;
    }
    expect(warm).toBe(400);
  });

  it('has a seam at each end of a plate, a gap lower and darker than the plate', () => {
    const mid = ironAt(0.5, 0.3);
    for (const u of [0.002, 0.998]) {
      const seam = ironAt(u, 0.3);
      expect(seam.h).toBeLessThan(mid.h - 0.2);
      expect(luma(seam)).toBeLessThan(luma(mid));
    }
  });

  it('has a collar beside each seam, proud of the plate, with a rivet prouder still', () => {
    const plate = ironAt(0.5, 0.5 / 3);
    const collar = ironAt(0.04, 0.02);
    const rivet = ironAt(0.0575, 0.5 / 3);
    expect(collar.h).toBeGreaterThan(plate.h + 0.05);
    expect(rivet.h).toBeGreaterThan(collar.h);
  });

  it('tiles: a plate’s two ends meet, and so do the band’s two edges', () => {
    for (const v of [0.1, 0.5, 0.9]) expect(ironAt(0, v).h).toBeCloseTo(ironAt(1 - 1e-9, v).h, 3);
    for (const u of [0.2, 0.5, 0.8]) expect(ironAt(u, 0).h).toBeCloseTo(ironAt(u, 1 - 1e-9).h, 2);
  });

  it('makes its three maps four times as long as they are round, and hands each caller copies of its own', () => {
    const a = ironMaps(64);
    const b = ironMaps(64);
    for (const k of ['color', 'normal', 'rough']) {
      expect(a[k].image.width).toBe(64);
      expect(a[k].image.height).toBe(16);
      expect(a[k]).not.toBe(b[k]);
      expect(a[k].image).toBe(b[k].image);
    }
  });
});
