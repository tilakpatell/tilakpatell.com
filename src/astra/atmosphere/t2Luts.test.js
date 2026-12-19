import { describe, expect, it } from 'vitest';
import { EARTH } from './medium.js';
import { march, multiScatterLUT, transmittanceLUT } from './sky.js';
import { AERIAL, SKY_VIEW, aerialReach, aerialTable, azimuthCos, horizonOf, readAerial, readSkyView, skyViewTable, skyViewUnit, sliceKm, sliceOf, texel, unitToSkyView, untexel } from './t2Luts.js';

const lut = transmittanceLUT(EARTH), ms = multiScatterLUT(EARTH, lut);
const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
const viewOf = (mu, cosPhi) => {
  const s = Math.sqrt(1 - mu * mu);
  return [s * cosPhi, mu, s * Math.sqrt(1 - cosPhi * cosPhi)];
};
const sunOf = (muS) => [Math.sqrt(1 - muS * muS), muS, 0];
const r = EARTH.bottom + 0.2;

describe('the sky-view table’s mapping (Hillaire §5.3)', () => {
  it('is 192 × 108, the horizon in its middle row and packed densest there', () => {
    expect(SKY_VIEW).toEqual({ w: 192, h: 108 });
    const { thetaH } = horizonOf(EARTH, r);
    expect(skyViewUnit(EARTH, r, Math.cos(thetaH), 1)[1]).toBeCloseTo(0.5, 6);
    // a degree above the horizon takes many more rows than a degree at the zenith
    const y = (theta) => skyViewUnit(EARTH, r, Math.cos(theta), 1)[1];
    const near = Math.abs(y(thetaH - Math.PI / 180) - y(thetaH));
    const far = Math.abs(y(0) - y(Math.PI / 180));
    expect(near / far).toBeGreaterThan(8);
  });

  it('round trips: unit → direction → unit, above and below', () => {
    for (const x of [0, 0.3, 0.77, 1]) {
      for (const y of [0, 0.2, 0.49, 0.51, 0.8, 1]) {
        const [mu, cosPhi] = unitToSkyView(EARTH, r, x, y);
        const [bx, by] = skyViewUnit(EARTH, r, mu, cosPhi);
        expect(bx).toBeCloseTo(x, 5);
        expect(by).toBeCloseTo(y, 5);
      }
    }
  });

  it('texel centres: the first and last texels hold 0 and 1', () => {
    expect(texel(0, 192)).toBeCloseTo(0.5 / 192);
    expect(texel(1, 192)).toBeCloseTo(191.5 / 192);
    expect(untexel(texel(0.37, 108), 108)).toBeCloseTo(0.37);
  });

  it('azimuthCos is the angle about the zenith, and 1 where there is none', () => {
    const mu = 0.3, muS = 0.6, v = viewOf(mu, -0.4), s = sunOf(muS);
    expect(azimuthCos(mu, muS, v[0] * s[0] + v[1] * s[1])).toBeCloseTo(-0.4, 6);
    expect(azimuthCos(1, muS, muS)).toBe(1);
  });

  it('the aerial slices: cube-root packed, dense near the eye, out past the horizon', () => {
    const reach = aerialReach(EARTH, r);
    expect(AERIAL.n).toBe(32);
    expect(sliceKm(32, reach)).toBeCloseTo(reach);
    expect(sliceKm(1, reach)).toBeLessThan(reach / 30000);
    expect(sliceOf(sliceKm(7, reach), reach)).toBeCloseTo(7);
  });
});

describe('the tables against the march they replace', () => {
  for (const muS of [0.8, 0.05, -0.05]) {
    it(`sky-view reads within 6 % of the march, sun cos ${muS}`, () => {
      const t = skyViewTable(EARTH, { r, muS, lut, ms });
      let worst = 0;
      for (const mu of [0.93, 0.5, 0.21, 0.04, -0.3]) {
        for (const cosPhi of [0.95, 0.1, -0.8]) {
          const want = march(EARTH, { eye: [0, r, 0], view: viewOf(mu, cosPhi), sun: sunOf(muS), lut, ms, steps: 32 }).glow;
          const got = readSkyView(t, EARTH, mu, cosPhi);
          worst = Math.max(worst, Math.abs(lum(got) - lum(want)) / Math.max(lum(want), 1e-5));
        }
      }
      expect(worst).toBeLessThan(0.06);
    });
  }

  it('the aerial volume reads within 8 % of the march, near and far, and nothing at the eye', () => {
    const t = aerialTable(EARTH, { r, muS: 0.5, lut, ms });
    let worst = 0;
    for (const mu of [0.6, 0.12, -0.2]) {
      for (const km of [0.05, 0.5, 5, 30, 120]) {
        const want = march(EARTH, { eye: [0, r, 0], view: viewOf(mu, 0.3), sun: sunOf(0.5), lut, ms, maxKm: km, steps: 32 }).glow;
        worst = Math.max(worst, Math.abs(lum(readAerial(t, EARTH, mu, 0.3, km)) - lum(want)) / Math.max(lum(want), 1e-4));
      }
    }
    expect(worst).toBeLessThan(0.08);
    expect(readAerial(t, EARTH, 0.3, 0.3, 0)).toEqual([0, 0, 0]);
  });
});
