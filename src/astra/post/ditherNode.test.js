import { describe, expect, it } from 'vitest';
import * as tsl from 'three/tsl';
import {
  TRIANGULAR_DITHER_GLSL,
  createBlueNoiseDitherNode,
  remapTriangularNoise,
  triangularDitherPdf,
} from './ditherNode';

describe('ditherNode — triangular-PDF blue-noise anti-banding', () => {
  it('produces zero-mean triangular distribution in [-1, 1] with variance 1/6', () => {
    let sum = 0;
    let sq = 0;
    const n = 200;
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        const d = triangularDitherPdf((i + 0.5) / n, (j + 0.5) / n);
        expect(d).toBeGreaterThanOrEqual(-1);
        expect(d).toBeLessThanOrEqual(1);
        sum += d;
        sq += d * d;
      }
    }
    const mean = sum / (n * n);
    const variance = sq / (n * n);
    expect(mean).toBeCloseTo(0, 6);
    expect(variance).toBeCloseTo(1 / 6, 3);
  });

  it('remaps single uniform sample into symmetric triangular PDF [-1, 1]', () => {
    expect(remapTriangularNoise(0)).toBeCloseTo(-1, 6);
    expect(remapTriangularNoise(0.5)).toBeCloseTo(0, 6);
    expect(remapTriangularNoise(1)).toBeCloseTo(1, 6);
  });

  it('builds pure-TSL dither node and clean inline GLSL helper', () => {
    const out = createBlueNoiseDitherNode(tsl, tsl.vec4(0.01, 0.01, 0.02, 1));
    expect(out.isNode).toBe(true);
    expect(TRIANGULAR_DITHER_GLSL).toContain('vec3 triangularBlueDither');
  });
});
