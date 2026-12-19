import { describe, expect, it } from 'vitest';
import { COMET_LIGHT, COMET_LIGHT_GLSL, comaColumn, comaSeen, dustPhase } from './cometLight';

// (the same column summed by brute force: density 1/(r² + core²) along the ray)
function brute(b, t0, t1, core, n = 200000) {
  let s = 0;
  const h = (t1 - t0) / n;
  for (let i = 0; i < n; i++) {
    const t = t0 + (i + 0.5) * h;
    s += h / (t * t + b * b + core * core);
  }
  return s;
}

describe('a comet’s coma and dust', () => {
  it('sums a 1/r² coma exactly along any stretch of a ray, inside it or out', () => {
    for (const [b, t0, t1] of [[0.5, -3, 3], [0.05, 0, 2], [2, -1, 0.5], [0, 0.1, 4]]) {
      expect(comaColumn(b, t0, t1, 0.02)).toBeCloseTo(brute(b, t0, t1, 0.02), 4);
    }
  });
  it('falls as 1/ρ from the nucleus seen from afar, as every comet photographed does', () => {
    const near = comaSeen(0.5, 0);
    const far = comaSeen(1, 0);
    expect(near / far).toBeCloseTo(2, 6);
    // (and the whole column is the stretch's limit)
    expect(comaColumn(0.7, -1e7, 1e7)).toBeCloseTo(comaSeen(0.7), 5);
    // (softened at the middle: finite at the nucleus)
    expect(Number.isFinite(comaSeen(0))).toBe(true);
  });
  it('throws the dust’s light forward: brightest with the comet before its star, its mean over the sphere 1', () => {
    expect(dustPhase(-0.99)).toBeGreaterThan(10 * dustPhase(0));
    expect(dustPhase(1)).toBeGreaterThan(dustPhase(0.3)); // (a little back towards the star)
    let mean = 0;
    const n = 20000;
    for (let i = 0; i < n; i++) mean += dustPhase(-1 + (2 * (i + 0.5)) / n) / n;
    expect(mean).toBeCloseTo(1, 2);
  });
  it('gives the shader the same sums', () => {
    expect(COMET_LIGHT_GLSL).toContain('float comaColumn(');
    expect(COMET_LIGHT_GLSL).toContain('float dustPhase(');
    expect(COMET_LIGHT_GLSL).toContain(String(COMET_LIGHT.forward));
  });
});
