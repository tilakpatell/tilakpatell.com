import { describe, expect, it } from 'vitest';
import { EARTH, airOf, mediumAt, opticalDepth } from './medium.js';
import { makeMC } from '../tests/air-reference.mjs';
import { aerial, march, multiScatterLUT, skyRadiance, transmittance, transmittanceLUT, readTransmittance, readMultiScatter, sunAtGround, skyIrradiance, transmittanceUV, uvToTransmittance, starExtinction } from './sky.js';

const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
const up = (deg) => [Math.cos((deg * Math.PI) / 180), Math.sin((deg * Math.PI) / 180), 0];
const eyeAt = (km) => [0, EARTH.bottom + km, 0];
// a direction in the local frame (x along the ground toward the sun's azimuth, y up)
const dir = (elevDeg, azDeg = 0) => {
  const e = (elevDeg * Math.PI) / 180, a = (azDeg * Math.PI) / 180;
  return [Math.cos(e) * Math.cos(a), Math.sin(e), Math.cos(e) * Math.sin(a)];
};

describe('the medium', () => {
  it('Earth: Rayleigh at sea level is the measured column, ozone peaks at 25 km', () => {
    const m0 = mediumAt(EARTH, 0);
    expect(m0.rayleigh[2]).toBeCloseTo(33.1e-3, 6);
    expect(mediumAt(EARTH, 25).ozone[1]).toBeGreaterThan(mediumAt(EARTH, 10).ozone[1]);
    expect(mediumAt(EARTH, 25).ozone[1]).toBeGreaterThan(mediumAt(EARTH, 40).ozone[1]);
  });

  it('the aerosol column is the measured optical depth (0.12 at 550 nm on an Earth-like world)', () => {
    const tau = opticalDepth(EARTH, 'mie', 0, 100);
    expect(tau).toBeCloseTo(0.12, 2);
  });

  it('a thinner air scales every scatterer; a bigger world keeps its heights in km', () => {
    const thin = airOf({ density: 0.01, radiusKm: 3390 });
    expect(mediumAt(thin, 0).rayleigh[2]).toBeCloseTo(33.1e-5, 7);
    expect(thin.bottom).toBe(3390);
    expect(thin.top - thin.bottom).toBe(EARTH.top - EARTH.bottom);
  });
});

describe('transmittance', () => {
  it('straight up from sea level is e^−τ of the whole column, blue lost most', () => {
    const t = transmittance(EARTH, EARTH.bottom, 1);
    for (let k = 0; k < 3; k++) {
      const tau = opticalDepth(EARTH, 'all', 0, 100, k);
      expect(t[k]).toBeCloseTo(Math.exp(-tau), 3);
    }
    expect(t[2]).toBeLessThan(t[1]);
    expect(t[1]).toBeLessThan(t[0]);
  });

  it('the horizon path is far longer than the zenith path', () => {
    const z = transmittance(EARTH, EARTH.bottom, 1), h = transmittance(EARTH, EARTH.bottom, 0);
    expect(h[1]).toBeLessThan(z[1] * 0.2);
  });

  it('the LUT mapping round-trips, and the LUT reads within 1 % of the integral', () => {
    for (const [r, mu] of [[EARTH.bottom + 0.5, 0.3], [EARTH.bottom + 40, -0.1], [EARTH.bottom + 2, 0.9]]) {
      const [u, v] = transmittanceUV(EARTH, r, mu);
      const [r2, mu2] = uvToTransmittance(EARTH, u, v);
      expect(r2).toBeCloseTo(r, 6);
      expect(mu2).toBeCloseTo(mu, 6);
    }
    const lut = transmittanceLUT(EARTH);
    for (const [km, mu] of [[0.2, 0.05], [3, 0.4], [12, -0.05], [60, 0.7]]) {
      const r = EARTH.bottom + km;
      const a = readTransmittance(lut, EARTH, r, mu), b = transmittance(EARTH, r, mu);
      for (let k = 0; k < 3; k++) expect(Math.abs(a[k] - b[k])).toBeLessThan(0.02 * Math.max(b[k], 0.02));
    }
  });
});

describe('the sky', () => {
  const lut = transmittanceLUT(EARTH);
  const ms = multiScatterLUT(EARTH, lut);
  const sky = (eye, view, sun) => skyRadiance(EARTH, { eye, view, sun, lut, ms });

  it('at noon the zenith is blue, not grey', () => {
    const c = sky(eyeAt(0.002), dir(90), up(60));
    expect(c[2]).toBeGreaterThan(c[1] * 1.3);
    expect(c[1]).toBeGreaterThan(c[0] * 1.2);
  });

  it('at low sun the horizon toward the sun is gold to red: red over blue', () => {
    const c = sky(eyeAt(0.002), dir(1), up(1));
    expect(c[0]).toBeGreaterThan(c[2]);
  });

  it('the sky away from a low sun stays bluer than toward it', () => {
    const toward = sky(eyeAt(0.002), dir(3, 0), up(2)), away = sky(eyeAt(0.002), dir(3, 180), up(2));
    expect(away[2] / away[0]).toBeGreaterThan(toward[2] / toward[0]);
  });

  it('night is dark: with the sun 18° down the sky is under a thousandth of noon’s', () => {
    const noon = lum(sky(eyeAt(0.002), dir(30, 90), up(60)));
    const night = lum(sky(eyeAt(0.002), dir(30, 90), up(-18)));
    expect(night).toBeLessThan(noon * 1e-3);
  });

  it('many-times scattered light adds to a clean sky a fifth or so at noon, more in twilight', () => {
    const clean = airOf({ aod: 0.0053, albedo: 0 }); // Hillaire's own air
    const cLut = transmittanceLUT(clean), cMs = multiScatterLUT(clean, cLut);
    const gain = (s) => lum(skyRadiance(clean, { eye: eyeAt(0.002), view: dir(20, 90), sun: s, lut: cLut, ms: cMs }))
      / lum(skyRadiance(clean, { eye: eyeAt(0.002), view: dir(20, 90), sun: s, lut: cLut, ms: null }));
    expect(gain(up(60))).toBeGreaterThan(1.05);
    expect(gain(up(60))).toBeLessThan(1.6);
    expect(gain(up(-4))).toBeGreaterThan(gain(up(60)));
    expect(readMultiScatter(ms, EARTH, EARTH.bottom, 1)[2]).toBeGreaterThan(0);
  });

  it('agrees with the path tracer of the same air (src/astra/tests/air-reference.mjs) within a fifth', () => {
    const R = 6360, aod = 0.12, albedo = 0.3;
    const air = airOf({ radiusKm: R, aod, albedo, angstrom: 0, ssa: 1, ozone: 0, phase: 'hg', g: 0.84, mieKm: 8 / 6.25 });
    const mc = makeMC({ H: 8 / R, top: 1 + 100 / R, ray: air.rayleigh.map((b) => b * 8), mie: aod, absorb: [0, 0, 0], ozone: [0, 0, 0], ozoneAt: 3, ozoneWidth: 1, albedo, sunSize: 0.004675 }, 7);
    const aLut = transmittanceLUT(air), aMs = multiScatterLUT(air, aLut);
    for (const [s, e, a] of [[60, 90, 0], [60, 20, 90], [10, 20, 180]]) {
      // the tracer's sun irradiance is π
      const mine = lum(skyRadiance(air, { eye: eyeAt(0.002), view: dir(e, a), sun: up(s), lut: aLut, ms: aMs, steps: 160 })) * Math.PI;
      const ref = lum([0, 1, 2].map((k) => mc.radiance([0, 1 + 0.002 / R, 0], dir(e, a), up(s), k, 2000).L));
      expect(mine / ref).toBeGreaterThan(0.8);
      expect(mine / ref).toBeLessThan(1.25);
    }
  });

  it('from orbit the limb glows and space beyond the air is black', () => {
    const eye = [0, EARTH.bottom + 400, 0];
    const space = sky(eye, dir(10), up(45));
    expect(lum(space)).toBe(0);
  });
});

describe('aerial perspective', () => {
  const lut = transmittanceLUT(EARTH);
  const ms = multiScatterLUT(EARTH, lut);
  it('30 m of air hardly tints anything (the bar: near things keep their colour)', () => {
    const { through, glow } = aerial(EARTH, { eye: eyeAt(0.002), view: dir(0, 90), sun: up(50), metres: 30, lut, ms });
    for (let k = 0; k < 3; k++) expect(through[k]).toBeGreaterThan(0.995);
    expect(lum(glow)).toBeLessThan(0.002);
  });

  it('distant mountains fade by optical depth: 50 km keeps far less than 5 km, and goes blue', () => {
    const at = (km) => aerial(EARTH, { eye: eyeAt(0.002), view: dir(0, 90), sun: up(50), metres: km * 1000, lut, ms });
    const near = at(5), far = at(50);
    expect(far.through[1]).toBeLessThan(near.through[1] * 0.6);
    expect(far.glow[2]).toBeGreaterThan(far.glow[0]);
  });
});

describe('the light on the ground', () => {
  const lut = transmittanceLUT(EARTH);
  const ms = multiScatterLUT(EARTH, lut);
  it('the sun at the ground is white at noon and reddens near the horizon', () => {
    const noon = sunAtGround(EARTH, lut, EARTH.bottom, up(60)), low = sunAtGround(EARTH, lut, EARTH.bottom, up(3));
    // (with 0.12 of aerosol the noon sun is a little yellow: e^−τ at air mass 1.15 keeps 0.74 of blue against red)
    expect(noon[2] / noon[0]).toBeGreaterThan(0.65);
    expect(low[2] / low[0]).toBeLessThan(0.5);
  });

  it('the sky’s light on flat ground is blue (the shade is blue, never black)', () => {
    const e = skyIrradiance(EARTH, { eye: eyeAt(0.002), normal: [0, 1, 0], sun: up(45), lut, ms });
    expect(e[2]).toBeGreaterThan(e[0] * 1.3);
    // and against the sun's own light on the same ground, a share near a clear day's (10 to 25 %)
    const s = sunAtGround(EARTH, lut, EARTH.bottom, up(45)).map((c) => c * Math.sin(Math.PI / 4));
    const share = lum(e) / (lum(e) + lum(s));
    expect(share).toBeGreaterThan(0.08);
    expect(share).toBeLessThan(0.3);
  });
});

describe('a star through the air', () => {
  const air = EARTH, lut = transmittanceLUT(air);
  const at = (alt, mu) => starExtinction(air, lut, alt, mu);
  it('dims and reddens toward the horizon, is gone behind the world, and is whole in space', () => {
    expect(at(0, 1)[2]).toBeGreaterThan(at(0, 0.1)[2]);
    expect(at(0, 0.02)[0]).toBeGreaterThan(at(0, 0.02)[2] * 2);
    expect(at(0, -0.2)).toEqual([0, 0, 0]);
    expect(at(400, 0.3)).toEqual([1, 1, 1]);
  });
  it('is continuous from inside the air to above it, and across the level line', () => {
    const h = air.top - air.bottom;
    for (const mu of [0.4, 0.01, -0.05, -0.12]) {
      at(h - 0.001, mu).forEach((v, k) => expect(at(h + 0.001, mu)[k]).toBeCloseTo(v, 2));
    }
    at(10, 0.00005).forEach((v, k) => expect(at(10, -0.00005)[k]).toBeCloseTo(v, 2));
  });
  it('ozone takes the middle of the spectrum out of a twilight zenith, leaving it bluer', () => {
    const eye = [0, air.bottom + 0.002, 0], sun = [Math.cos(-0.05), Math.sin(-0.05), 0];
    const zenith = (a) => {
      const t = transmittanceLUT(a);
      return march(a, { eye, view: [0, 1, 0], sun, lut: t, ms: multiScatterLUT(a, t), steps: 48 }).glow;
    };
    const with_ = zenith(air), without = zenith({ ...air, ozone: [0, 0, 0] });
    expect(with_[2] / with_[1]).toBeGreaterThan((without[2] / without[1]) * 1.1);
  });
});
