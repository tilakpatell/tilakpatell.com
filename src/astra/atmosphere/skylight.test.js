import { describe, expect, it } from 'vitest';
import { EARTH, airOf } from './medium.js';
import { multiScatterLUT, skyIrradiance, transmittanceLUT } from './sky.js';
import { SKY_LIGHT_GLSL, irradianceSH, skyLightJob, skyLightSH } from './skylight.js';

const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
const sunAt = (deg) => [Math.cos((deg * Math.PI) / 180), Math.sin((deg * Math.PI) / 180), 0];
const near = (a, b, share) => expect(Math.abs(lum(a) - lum(b))).toBeLessThan(share * lum(b));

describe('the sky’s light as nine numbers a channel', () => {
  // with a black ground, the SH and the direct integral see the same sky
  const dark = airOf({ albedo: 0 });
  const lut = transmittanceLUT(dark), ms = multiScatterLUT(dark, lut);
  const eye = [0, dark.bottom + 0.002, 0];

  // the reference is the direct integral at 24 x 48 directions (at 8 x 16 it is itself 4 to 10 % out at a low sun)
  const fine = (normal, sun) => skyIrradiance(dark, { eye, normal, sun, lut, ms, rings: 24, around: 48 });

  it('on flat ground it is the direct integral, within 6 %', () => {
    for (const deg of [60, 20, 4]) near(irradianceSH(skyLightSH(dark, { eye, sun: sunAt(deg), lut, ms }), [0, 1, 0]), fine([0, 1, 0], sunAt(deg)), 0.06);
  });

  it('on a wall facing the sun and one facing away, within 15 % (nine numbers smooth the bright aureole round the sun)', () => {
    const sun = sunAt(20);
    const sh = skyLightSH(dark, { eye, sun, lut, ms });
    for (const n of [[1, 0, 0], [-1, 0, 0]]) near(irradianceSH(sh, n), fine(n, sun), 0.15);
    // the wall toward the sun's side of the sky gets more of it
    expect(lum(irradianceSH(sh, [1, 0, 0]))).toBeGreaterThan(lum(irradianceSH(sh, [-1, 0, 0])));
  });

  it('the shade is blue', () => {
    const sh = skyLightSH(dark, { eye, sun: sunAt(45), lut, ms });
    const e = irradianceSH(sh, [-1, 0, 0]);
    expect(e[2]).toBeGreaterThan(e[0] * 1.3);
  });

  it('a lit ground bounces light up into a face that looks down', () => {
    const grey = EARTH;
    const gLut = transmittanceLUT(grey), gMs = multiScatterLUT(grey, gLut);
    const lit = skyLightSH(grey, { eye: [0, grey.bottom + 0.002, 0], sun: sunAt(45), lut: gLut, ms: gMs });
    const black = skyLightSH(dark, { eye, sun: sunAt(45), lut, ms });
    expect(lum(irradianceSH(lit, [0, -1, 0]))).toBeGreaterThan(3 * lum(irradianceSH(black, [0, -1, 0])));
  });

  it('never goes negative, even facing straight down a black ground', () => {
    const sh = skyLightSH(dark, { eye, sun: sunAt(60), lut, ms });
    for (const n of [[0, -1, 0], [0.7, -0.7, 0], [0, 0, 1]]) for (const c of irradianceSH(sh, n)) expect(c).toBeGreaterThanOrEqual(0);
  });

  it('a share at a time gives the same nine numbers', () => {
    const opts = { eye, sun: sunAt(30), lut, ms, samples: 64 };
    const job = skyLightJob(dark, opts);
    let calls = 0;
    while (!job.step(10)) calls++;
    expect(calls).toBe(6);
    expect(Array.from(job.sh)).toEqual(Array.from(skyLightSH(dark, opts)));
  });

  it('the GLSL reads the same nine numbers', () => {
    expect(SKY_LIGHT_GLSL).toContain('uniform vec3 uAtmSH[9];');
    expect(SKY_LIGHT_GLSL).toContain('vec3 atmSkyLight(vec3 n)');
  });
});
