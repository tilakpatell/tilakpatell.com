import { describe, expect, it } from 'vitest';
import { DEVELOP_GLSL, GRADE, LIGHT_GLSL, LOCAL, ROWS, VEIL, acesFilm, acesLight, contrast, grade, localGain, localStops, rowOf, saturate, srgbToLinear, tapsOf } from './develop';

const luma = ([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

describe('what each level draws of the developed frame', () => {
  it('gives every level the veil, the local exposure and the grade: a row each, none empty', () => {
    for (const level of ['ultra', 'high', 'mid', 'low']) {
      const row = rowOf(level);
      expect(row.mips).toBeGreaterThanOrEqual(3);
      expect(row.first).toBeGreaterThan(0);
      expect(row.local).toBeGreaterThanOrEqual(1);
    }
    expect(rowOf('nothing')).toBe(ROWS.high);
  });

  it('reads the local mean off the same share of the screen on every level: a thirty-second of its height', () => {
    for (const level of ['ultra', 'high', 'mid', 'low']) {
      const { first, local } = rowOf(level);
      expect(first * 0.5 ** local).toBeCloseTo(1 / 32, 10);
    }
  });

  it('spares a weaker chip reads, never a part: Low is a third of Ultra', () => {
    const [ultra, high, mid, low] = ['ultra', 'high', 'mid', 'low'].map(tapsOf);
    expect(ultra).toBeGreaterThanOrEqual(high);
    expect(high).toBeGreaterThan(mid);
    expect(mid).toBeGreaterThan(low);
    expect(ultra).toBeLessThan(20);
    expect(low).toBeLessThan(6.5);
    expect(low / ultra).toBeLessThan(0.36);
  });
});

describe('the local exposure', () => {
  it('leaves a neighbourhood at middle grey where it is', () => {
    expect(localStops(LOCAL.grey)).toBeCloseTo(0, 12);
    expect(localGain(LOCAL.grey / 2, 2)).toBeCloseTo(1, 12);
  });

  it('opens for the shade and closes for the sunlit ground, within its stops', () => {
    expect(localStops(0.02)).toBeGreaterThan(0);
    expect(localStops(1.2)).toBeLessThan(0);
    expect(localStops(1e-9)).toBe(LOCAL.up);
    expect(localStops(1e6)).toBe(-LOCAL.down);
    expect(localGain(0)).toBe(2 ** LOCAL.up);
  });

  it('never lets a darker neighbourhood pass a brighter one', () => {
    let last = 0;
    for (let s = -12; s <= 8; s += 0.25) {
      const mean = 2 ** s;
      const shown = mean * localGain(mean);
      expect(shown).toBeGreaterThan(last);
      last = shown;
    }
  });
});

describe('the grade', () => {
  it('keeps black, white and the pivot, and steepens between them', () => {
    expect(contrast(0)).toBe(0);
    expect(contrast(1)).toBe(1);
    expect(contrast(GRADE.pivot)).toBeCloseTo(GRADE.pivot, 12);
    expect(contrast(GRADE.pivot / 2)).toBeLessThan(GRADE.pivot / 2);
    expect(contrast(0.6)).toBeGreaterThan(0.6);
  });

  it('never falls, and meets itself at the pivot with one slope', () => {
    let last = -1;
    for (let i = 0; i <= 200; i++) {
      const y = contrast(i / 200);
      expect(y).toBeGreaterThanOrEqual(last);
      last = y;
    }
    const h = 1e-5;
    const below = (contrast(GRADE.pivot) - contrast(GRADE.pivot - h)) / h;
    const above = (contrast(GRADE.pivot + h) - contrast(GRADE.pivot)) / h;
    expect(below).toBeCloseTo(GRADE.contrast, 3);
    expect(above).toBeCloseTo(GRADE.contrast, 3);
  });

  it('saturates about the luminance: a grey stays the grey it was, a colour keeps its light', () => {
    expect(saturate([0.4, 0.4, 0.4])).toEqual([0.4, 0.4, 0.4]);
    const c = [0.5, 0.35, 0.25];
    const s = saturate(c);
    expect(luma(s)).toBeCloseTo(luma(c), 12);
    expect(s[0] - s[2]).toBeGreaterThan(c[0] - c[2]);
    for (const v of grade([1.4, -0.2, 0.5])) expect(v >= 0 && v <= 1).toBe(true);
  });
});

describe('the way back from the picture to the light', () => {
  it('finds the light the map turns into a painted colour, at any exposure', () => {
    // (skies and hazes as the flight paints them, linear: a zenith, a horizon, a dusk, a night, white)
    const painted = [[0.05, 0.12, 0.38], [0.42, 0.52, 0.68], [0.8, 0.42, 0.22], [0.01, 0.012, 0.03], [0.95, 0.95, 0.95], [0.3, 0.3, 0.3]];
    for (const exposure of [0.6, 1, 1.35]) {
      for (const c of painted) {
        const shown = acesFilm(acesLight(c, exposure), exposure);
        for (let n = 0; n < 3; n++) expect(shown[n]).toBeCloseTo(c[n], 3);
      }
    }
  });

  it('puts white well over one, so what was painted white is bright enough to glow', () => {
    const white = acesLight([1, 1, 1]);
    expect(Math.min(...white)).toBeGreaterThan(4);
    expect(Math.max(...white)).toBeLessThan(64);
    // (the map sends a little light to black: its fit crosses nought just over it)
    expect(acesLight([0, 0, 0]).every((v) => v >= 0 && v < 3e-3)).toBe(true);
  });

  it('is three’s own map going forward: middle grey and white land where its shader puts them', () => {
    // (three r186's ACESFilmicToneMapping, by hand: 0.18 → 0.3 through the matrices' grey axis)
    const grey = acesFilm([0.18, 0.18, 0.18]);
    expect(grey[0]).toBeCloseTo(grey[1], 3);
    expect(grey[0]).toBeGreaterThan(0.19);
    expect(grey[0]).toBeLessThan(0.23);
    expect(acesFilm([40, 40, 40]).every((v) => v > 0.97)).toBe(true);
  });

  it('decodes the screen’s numbers as sRGB does', () => {
    expect(srgbToLinear(0)).toBe(0);
    expect(srgbToLinear(1)).toBeCloseTo(1, 12);
    expect(srgbToLinear(0.5)).toBeCloseTo(0.21404, 4);
  });
});

describe('the GLSL', () => {
  it('is written from the same numbers', () => {
    expect(VEIL).toBeGreaterThan(0);
    expect(VEIL).toBeLessThan(0.1);
    expect(DEVELOP_GLSL).toContain(`-${LOCAL.strength} * log2`);
    expect(DEVELOP_GLSL).toContain(`vec3(${GRADE.contrast})`);
    expect(DEVELOP_GLSL).toContain(`* ${GRADE.saturation}`);
    expect(LIGHT_GLSL).toContain('vec3 displayLight(vec3 c, float exposure)');
    expect(LIGHT_GLSL).toContain('vec3 shownLight(vec3 c, float exposure)');
    // (no ES 3 only word: three's own passes are raw ES 1 shaders)
    for (const word of ['inverse(', 'texture(', 'floatBitsToUint']) expect(DEVELOP_GLSL + LIGHT_GLSL).not.toContain(word);
  });
});
