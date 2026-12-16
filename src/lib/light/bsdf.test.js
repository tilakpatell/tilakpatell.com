import { describe, expect, it } from 'vitest';
import { albedoAvg, albedoE, evaluate, ggxD, pdfOf, sampleDir, schlick, smithV, surfaceOf } from './bsdf';

const rng = (seed) => () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
const dirOf = (mu) => [Math.sqrt(1 - mu * mu), 0, mu];

function furnace(s, mu, n = 6000, rnd = rng(7)) {
  const wo = dirOf(mu);
  const sum = [0, 0, 0];
  for (let i = 0; i < n; i++) {
    const { wi, pdf } = sampleDir(s, wo, rnd(), rnd(), rnd());
    if (!(pdf > 0)) continue;
    const f = evaluate(s, wo, wi);
    for (let c = 0; c < 3; c++) sum[c] += f[c] / pdf;
  }
  return sum.map((v) => v / n);
}

describe('the reference surface', () => {
  it('has a GGX lobe that covers the hemisphere once', () => {
    for (const a of [0.05, 0.3, 0.8]) {
      // ∫ D(h) cos θh dω = 1, by a midpoint sum in θ
      let s = 0;
      const N = 4000;
      for (let i = 0; i < N; i++) {
        const t = ((i + 0.5) / N) * (Math.PI / 2);
        s += ggxD(Math.cos(t), a) * Math.cos(t) * Math.sin(t) * 2 * Math.PI * (Math.PI / 2 / N);
      }
      expect(s).toBeCloseTo(1, 2);
    }
  });

  it('is Schlick’s at both ends', () => {
    expect(schlick(0.04, 1)).toBeCloseTo(0.04, 9);
    expect(schlick(0.04, 0)).toBeCloseTo(1, 9);
    expect(smithV(0, 0.5, 0.3)).toBe(0);
  });

  it('passes the white furnace: a white metal and a white paint send back all of a white sky', () => {
    for (const rough of [0.1, 0.5, 0.9]) {
      for (const mu of [0.3, 0.9]) {
        const metal = furnace(surfaceOf({ base: [1, 1, 1], metal: 1, rough }), mu)[1];
        const paint = furnace(surfaceOf({ base: [1, 1, 1], metal: 0, rough }), mu)[1];
        expect(Math.abs(metal - 1), `metal ${rough} ${mu}`).toBeLessThan(0.04);
        expect(Math.abs(paint - 1), `paint ${rough} ${mu}`).toBeLessThan(0.04);
      }
    }
  });

  it('never sends back more than comes in, for a real metal', () => {
    const alu = furnace(surfaceOf({ base: [0.913, 0.922, 0.924], metal: 1, rough: 0.4 }), 0.7);
    for (const c of alu) expect(c).toBeLessThan(1);
  });

  it('is the same both ways (Helmholtz)', () => {
    const s = surfaceOf({ base: [0.5, 0.5, 0.5], metal: 0.5, rough: 0.4 });
    const a = dirOf(0.8);
    const b = [-0.5, 0.3, Math.sqrt(1 - 0.34)];
    const ab = evaluate(s, a, b)[0] / b[2];
    const ba = evaluate(s, b, a)[0] / a[2];
    expect(ab).toBeCloseTo(ba, 6);
  });

  it('is the known lobe straight on: F0 / (4 π α²) for light and eye along the normal', () => {
    // (D = 1 / (π α²), G / (4 cos cos) = 1 / 4, F = F0; the light between facets adds under two hundredths here)
    const n = [0, 0, 1];
    for (const rough of [0.3, 0.5]) {
      const a = rough * rough;
      const got = evaluate(surfaceOf({ base: [0.5, 0.5, 0.5], metal: 1, rough }), n, n)[0];
      const ratio = got / (0.5 / (4 * Math.PI * a * a));
      expect(ratio).toBeGreaterThanOrEqual(1);
      expect(ratio).toBeLessThan(1.02);
    }
    // a surface with no coat and no metal is Lambert's: albedo / π straight on
    expect(evaluate(surfaceOf({ base: [0.6, 0.6, 0.6], metal: 0, rough: 1, f0: 0 }), n, n)[0]).toBeCloseTo(0.6 / Math.PI, 2);
  });

  it('draws directions with the density it says: the density sums to one over the hemisphere', () => {
    for (const [metal, rough, mu] of [[1, 0.3, 0.8], [0, 0.6, 0.4], [0.5, 0.45, 0.95]]) {
      const s = surfaceOf({ base: [0.7, 0.7, 0.7], metal, rough });
      const wo = dirOf(mu);
      let sum = 0;
      const T = 400;
      const P = 400;
      for (let i = 0; i < T; i++) for (let j = 0; j < P; j++) {
        const z = (i + 0.5) / T;
        const ph = ((j + 0.5) / P) * 2 * Math.PI;
        const r = Math.sqrt(1 - z * z);
        sum += pdfOf(s, wo, [r * Math.cos(ph), r * Math.sin(ph), z]) * ((2 * Math.PI) / (T * P));
      }
      // (what the visible normals send under the horizon is lost to the draw: a few hundredths at most here; a
      // very rough lobe loses more, which the furnace counts)
      expect(sum, `${metal} ${rough} ${mu}`).toBeGreaterThan(0.93);
      expect(sum, `${metal} ${rough} ${mu}`).toBeLessThan(1.005);
    }
  });

  it('sends back a metal’s own colour, no more: gold’s furnace is over one bounce at its F0 and under its F0’s rise', () => {
    const f0 = [1, 0.782, 0.344];
    const got = furnace(surfaceOf({ base: f0, metal: 1, rough: 0.5 }), 0.8, 20000);
    for (let c = 1; c < 3; c++) {
      expect(got[c]).toBeGreaterThan(f0[c] * albedoE(0.8, 0.5));
      expect(got[c]).toBeLessThan(f0[c] + (1 - f0[c]) * 0.2);
    }
    expect(Math.abs(got[0] - 1)).toBeLessThan(0.03);
  });

  it('loses energy to one bounce as a rough lobe does, and knows how much', () => {
    expect(albedoE(1, 0.05)).toBeGreaterThan(0.97);
    expect(albedoE(1, 1)).toBeLessThan(0.8);
    expect(albedoAvg(1)).toBeLessThan(albedoAvg(0.2));
  });
});
