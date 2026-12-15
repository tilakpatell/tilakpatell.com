import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { WEAR, wearField, wearMaps } from './portalSpillWear';

describe('the wear on what the portal throws out', () => {
  const size = 64;
  const f = wearField(size);

  it('is the same every visit', () => {
    expect(Array.from(wearField(size).grime)).toEqual(Array.from(f.grime));
  });

  it('dirties the colour and dulls the surface within their ranges, never clean all over', () => {
    let dirty = 0;
    for (let i = 0; i < size * size; i++) {
      expect(f.grime[i]).toBeGreaterThanOrEqual(WEAR.grime[0] - 1e-6);
      expect(f.grime[i]).toBeLessThanOrEqual(1);
      expect(f.rough[i]).toBeGreaterThanOrEqual(WEAR.rough[0] - 1e-6);
      expect(f.rough[i]).toBeLessThanOrEqual(1);
      if (f.grime[i] < 0.95) dirty++;
    }
    expect(dirty / (size * size)).toBeGreaterThan(0.1);
    expect(dirty / (size * size)).toBeLessThan(0.9);
  });

  it('scuffs it: thin strokes, duller where they run', () => {
    let scuffed = 0;
    for (let i = 0; i < size * size; i++) if (f.scuff[i] > 0) {
      scuffed++;
      expect(f.rough[i]).toBeGreaterThan(WEAR.rough[0]);
    }
    expect(scuffed).toBeGreaterThan(20);
    expect(scuffed / (size * size)).toBeLessThan(0.25);
  });

  it('tiles without a seam', () => {
    let step = 0;
    for (let y = 0; y < size; y++) step = Math.max(step, Math.abs(f.grime[y * size] - f.grime[y * size + size - 1]));
    expect(step).toBeLessThan(0.35);
  });

  it('makes two repeating, mipmapped maps, roughness in green and relief in red', () => {
    const { grime, rough } = wearMaps(16);
    for (const t of [grime, rough]) {
      expect(t).toBeInstanceOf(THREE.DataTexture);
      expect(t.wrapS).toBe(THREE.RepeatWrapping);
      expect(t.generateMipmaps).toBe(true);
    }
    expect(rough.image.data[1]).toBeGreaterThan(0);
  });
});
