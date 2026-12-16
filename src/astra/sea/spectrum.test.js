import { describe, expect, it } from 'vitest';
import { G, dispersion, groupSpeed, jonswap, jonswapPeak, moments, spreading } from './spectrum.js';

// Simpson's rule over [a, b] with n (even) steps.
const integrate = (f, a, b, n = 4000) => {
  const h = (b - a) / n;
  let s = f(a) + f(b);
  for (let i = 1; i < n; i++) s += (i % 2 ? 4 : 2) * f(a + i * h);
  return (s * h) / 3;
};

describe('jonswap: a fetch-limited wind sea (Hasselmann et al. 1973)', () => {
  it('peaks at its own peak frequency, 22 (g² / U F)^(1/3)', () => {
    const sea = { windMs: 12, fetchM: 100e3 };
    const wp = jonswapPeak(sea);
    expect(wp).toBeCloseTo(22 * Math.cbrt((G * G) / (12 * 100e3)), 10);
    const at = (w) => jonswap(w, sea);
    expect(at(wp)).toBeGreaterThan(at(wp * 0.97));
    expect(at(wp)).toBeGreaterThan(at(wp * 1.03));
  });

  it("gives the significant height the fetch law measures, g Hs / U² = 1.6e-3 (g F / U²)^½, within 15%", () => {
    for (const [windMs, fetchM] of [[8, 30e3], [12, 100e3], [20, 300e3]]) {
      const sea = { windMs, fetchM };
      const m0 = integrate((w) => jonswap(w, sea), 0.2 * jonswapPeak(sea), 12 * jonswapPeak(sea));
      const hs = 4 * Math.sqrt(m0);
      const law = (1.6e-3 * windMs * windMs * Math.sqrt((G * fetchM) / (windMs * windMs))) / G;
      expect(hs / law).toBeGreaterThan(0.85);
      expect(hs / law).toBeLessThan(1.15);
    }
  });

  it('is zero at and below zero frequency, and with no wind', () => {
    expect(jonswap(0, { windMs: 10, fetchM: 1e5 })).toBe(0);
    expect(jonswap(-1, { windMs: 10, fetchM: 1e5 })).toBe(0);
    expect(jonswap(1, { windMs: 0, fetchM: 1e5 })).toBe(0);
  });

  it('moments: m0 and the mean period of a sea, from the same integral', () => {
    const sea = { windMs: 12, fetchM: 100e3 };
    const m = moments(sea);
    const m0 = integrate((w) => jonswap(w, sea), 0.2 * jonswapPeak(sea), 12 * jonswapPeak(sea));
    expect(m.m0 / m0).toBeCloseTo(1, 2);
    expect(m.hs).toBeCloseTo(4 * Math.sqrt(m.m0), 10);
    // a JONSWAP sea's mean period is about 0.77 to 0.83 of its peak period
    expect(m.tm01 / ((2 * Math.PI) / jonswapPeak(sea))).toBeGreaterThan(0.72);
    expect(m.tm01 / ((2 * Math.PI) / jonswapPeak(sea))).toBeLessThan(0.88);
  });
});

describe('spreading: how a sea’s energy is shared among bearings', () => {
  it('integrates to one over the circle at every frequency', () => {
    for (const r of [0.6, 1, 1.5, 3]) {
      const total = integrate((t) => spreading(t, 0.3, r), -Math.PI + 0.3, Math.PI + 0.3, 2000);
      expect(total).toBeCloseTo(1, 3);
    }
  });

  it('is widest away from the peak and puts the most energy down the wind', () => {
    expect(spreading(0.3, 0.3, 1)).toBeGreaterThan(spreading(0.3, 0.3, 3));
    expect(spreading(0.3, 0.3, 1)).toBeGreaterThan(spreading(0.3 + 1, 0.3, 1));
    expect(spreading(0.3 + Math.PI, 0.3, 1)).toBeLessThan(1e-6);
  });
});

describe('dispersion: how fast a wave of each length turns', () => {
  it('deep water: ω² = g k', () => {
    const k = 0.05;
    expect(dispersion(k, Infinity)).toBeCloseTo(Math.sqrt(G * k), 12);
    expect(dispersion(k, 5000)).toBeCloseTo(Math.sqrt(G * k), 9);
  });

  it('shallow water: every long wave runs at √(g d)', () => {
    const d = 2, k = 1e-3;
    expect(dispersion(k, d) / k).toBeCloseTo(Math.sqrt(G * d), 4);
  });

  it('capillary waves turn faster than gravity alone at a few centimetres', () => {
    const k = (2 * Math.PI) / 0.01;
    expect(dispersion(k, Infinity, { capillary: true })).toBeGreaterThan(1.5 * dispersion(k, Infinity));
  });

  it('group speed: half the phase speed in deep water, the whole of it in shallow', () => {
    const k = 0.1;
    expect(groupSpeed(k, Infinity) / (dispersion(k, Infinity) / k)).toBeCloseTo(0.5, 4);
    expect(groupSpeed(1e-4, 3) / (dispersion(1e-4, 3) / 1e-4)).toBeCloseTo(1, 3);
  });
});
