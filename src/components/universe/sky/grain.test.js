import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { skyGrain } from './grain';

describe('the sky’s grain', () => {
  it('is one tiling map of two scales, made once, with its mipmaps', () => {
    const t = skyGrain();
    expect(skyGrain()).toBe(t);
    expect(t.isDataTexture).toBe(true);
    expect([t.image.width, t.image.height]).toEqual([256, 256]);
    expect([t.wrapS, t.wrapT]).toEqual([THREE.RepeatWrapping, THREE.RepeatWrapping]);
    expect(t.generateMipmaps).toBe(true);
    const d = t.image.data;
    // (each channel about its middle and spread either side: noise, not a flat or a clipped one)
    for (let c = 0; c < 2; c++) {
      let sum = 0;
      let min = 255;
      let max = 0;
      for (let i = c; i < d.length; i += 4) {
        sum += d[i];
        min = Math.min(min, d[i]);
        max = Math.max(max, d[i]);
      }
      const mean = sum / (d.length / 4);
      expect(mean).toBeGreaterThan(96);
      expect(mean).toBeLessThan(160);
      expect(max - min).toBeGreaterThan(80);
    }
    // (the two are different noise, not one copied)
    let same = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i] === d[i + 1]) same++;
    expect(same).toBeLessThan(d.length / 4 / 20);
  });
});
