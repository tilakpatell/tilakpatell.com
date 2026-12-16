import { describe, expect, it } from 'vitest';
import { CLASS_KELVIN, D65, SHADE, adapt, blackbodyXYZ, chromaticity, discRadiusAtEqualLight, duv, irradiance, linearOfXyz, lommelSeeliger, lambert, starColour, xyzOfLinear } from './realStar';
import { SPACE } from './physics';

describe('the colour of a star by its temperature', () => {
  // the Planckian locus as tabled (Wyszecki and Stiles, CIE 1931 2°): the fit of the observer holds it to 0.002
  it.each([
    [3000, 0.4369, 0.4041],
    [4000, 0.3805, 0.3768],
    [6504, 0.3135, 0.3236],
    [10000, 0.2807, 0.2884],
  ])('a black body at %i K sits on the locus', (k, x, y) => {
    const [cx, cy] = chromaticity(blackbodyXYZ(k));
    expect(Math.abs(cx - x)).toBeLessThan(0.002);
    expect(Math.abs(cy - y)).toBeLessThan(0.002);
  });
  it('turns Rec. 709 white into D65 and back', () => {
    linearOfXyz(D65).forEach((v) => expect(v).toBeCloseTo(1, 3));
    const c = [0.3, 0.6, 0.1];
    linearOfXyz(xyzOfLinear(c)).forEach((v, i) => expect(v).toBeCloseTo(c[i], 3));
  });
  it('leaves white white when the camera is balanced to the light', () => {
    adapt(blackbodyXYZ(3300), blackbodyXYZ(3300), D65).forEach((v, i) => expect(v).toBeCloseTo(D65[i], 3));
  });
  it('draws the Sun white, cool stars orange and hot ones blue, each at a luminance of 1', () => {
    starColour(CLASS_KELVIN.G).forEach((v) => expect(v).toBeCloseTo(1, 3));
    let last = Infinity;
    for (const cls of ['O', 'B', 'A', 'F', 'G', 'K', 'M']) {
      const [r, g, b] = starColour(CLASS_KELVIN[cls]);
      expect(0.2126 * r + 0.7152 * g + 0.0722 * b).toBeCloseTo(1, 6);
      expect(b / r).toBeLessThan(last);
      last = b / r;
    }
    // an M dwarf under a sun-balanced camera: about the orange of a 3,300 K lamp on daylight film, red over blue
    // nearly four times
    const [r, , b] = starColour(CLASS_KELVIN.M);
    expect(r / b).toBeGreaterThan(3);
    expect(r / b).toBeLessThan(5);
  });
  it('measures colour on u′v′, where a seven-step lamp tolerance is about 0.006', () => {
    expect(duv(blackbodyXYZ(5772), blackbodyXYZ(5772))).toBe(0);
    // 100 K apart near the Sun's temperature is about 0.003
    expect(duv(blackbodyXYZ(5700), blackbodyXYZ(5800))).toBeGreaterThan(0.001);
    expect(duv(blackbodyXYZ(5700), blackbodyXYZ(5800))).toBeLessThan(0.004);
  });
});

describe('how much light, and from how big a disc', () => {
  it('falls with the square of the distance', () => {
    expect(irradiance(2, 1)).toBe(0.25);
    expect(irradiance(5.2, 1)).toBeCloseTo(0.037, 3);
  });
  it('makes a cool star wider in the sky for the same light (Stefan–Boltzmann)', () => {
    expect(discRadiusAtEqualLight(5772)).toBeCloseTo(SPACE.sunRadius, 9);
    expect(discRadiusAtEqualLight(3300) / SPACE.sunRadius).toBeCloseTo((5772 / 3300) ** 2, 3);
  });
  it('leaves an airless shade some 29 stops under the lit side, with nothing near', () => {
    expect(Math.log2(1 / SHADE.deep)).toBeGreaterThan(28);
    expect(Math.log2(1 / SHADE.deep)).toBeLessThan(30);
  });
  it('lights a matte face by the cosine and regolith by Lommel–Seeliger (no darkening at a full Moon’s limb)', () => {
    expect(lambert(-0.2)).toBe(0);
    expect(lambert(0.5)).toBe(0.5);
    expect(lommelSeeliger(1, 1)).toBe(0.5);
    expect(lommelSeeliger(0.1, 0.1)).toBe(0.5);
  });
});

describe('a glint of a star drawn as a point, widened to its disc', async () => {
  const { keyAlpha, keyRoughness } = await import('./realStar');
  const { discAlpha, glintPeak, angularRadius } = await import('./physics');
  it('is discAlpha of the disc’s angular radius', () => {
    for (const [r, R, d] of [[0.15, 1, 215], [0.15, 1, 4], [0.5, 2, 10], [0.05, 1, 1.2]]) expect(keyAlpha(r, R, d)).toBeCloseTo(discAlpha(r * r, angularRadius(R, d)), 12);
  });
  it('leaves a glint at home almost as it was, and caps it near the star under the half-float ceiling', () => {
    expect(keyAlpha(0.15, 1, 215) / (0.15 * 0.15)).toBeLessThan(1.02);
    const E = 2.35 * (215 / 4) ** 2;
    const point = (0.92 * E) / (4 * Math.PI * 0.15 ** 4);
    const disc = (0.92 * E) / (4 * Math.PI * keyAlpha(0.15, 1, 4) ** 2);
    expect(point).toBeGreaterThan(65504);
    expect(disc).toBeLessThan(65504);
    expect(disc).toBeCloseTo(glintPeak({ irradiance: E, radius: angularRadius(1, 4), alpha: 0.15 ** 2, f0: 0.92 }), 6);
  });
  it('holds inside the star, and as a roughness is √α′', () => {
    expect(keyAlpha(0, 1, 0.5)).toBe(0.5);
    expect(keyRoughness(0.3, 1, 50) ** 2).toBeCloseTo(keyAlpha(0.3, 1, 50), 12);
  });
});
