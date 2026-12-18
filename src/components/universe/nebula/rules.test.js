import { describe, expect, it } from 'vitest';
import { PALETTE } from '../palette';
import { nebulaAtStep, nebulaBudget } from '../budget';
import { createNebulae } from './index';
import { FORMS, columnOf, INSIDE_MOST, LIGHT_EVERY, marchWork, MARCH_CORE, MID_STEPS, PAINT_IN, SLOT_STEPS, PAINT_OUT, checkDesc, detailAt, paintAt, ADAPT, adaptGain, envelope, frontMean, insideOf, marchAt, marchLengths, marchSlope, marchStart, midSteps, placement, seedOf, skyShare, slotFit, slotShare, stepsAt, youngStars } from './rules';

const len = (a) => Math.hypot(...a);
describe('where a nebula is drawn', () => {
  const at = [-13380, 505, 28350], r = 700;
  it('keeps it where it is, whatever the camera', () => {
    for (const cam of [[0, 0, 0], [5000, 0, 0], [123456.7, -800, 1e6]]) {
      const p = placement(at, r, cam, 1e12);
      p.centre.forEach((v, i) => expect(cam[i] + v / p.scale).toBeCloseTo(at[i], 6));
    }
  });
  it('draws it at its true angle, 2·atan(r / d), with no floor', () => {
    for (const d of [2000, 9000, 45000, 1e6, 1e7]) {
      const p = placement([d, 0, 0], r, [0, 0, 0], 44100);
      expect(2 * Math.atan(p.radius / len(p.centre))).toBeCloseTo(2 * Math.atan(r / d), 12);
    }
    expect(2 * Math.atan(placement([1e7, 0, 0], r, [0, 0, 0], 44100).radius / 44100)).toBeLessThan(1e-3); // (the old floor was 14°, 0.244)
  });
  it('pulls a far one inside the far plane along its own direction', () => {
    const p = placement([0, 0, -200000], r, [0, 0, 0], 44100);
    expect(len(p.centre)).toBeCloseTo(44100, 6);
    expect(p.centre[2]).toBeLessThan(0);
    expect(p.scale).toBeCloseTo(44100 / 200000, 12);
    expect(p.dist).toBe(200000);
  });
  it('is whole with the camera at its very middle', () => {
    expect(placement(at, r, at, 44100)).toEqual({ centre: [0, 0, 0], radius: r, scale: 1, dist: 0 });
  });
});
describe('its levels', () => {
  it('is near within a thousand of its edge (four radii at most), far past, smooth between', () => {
    expect(detailAt(1700 * 0.79, 700)).toBe(1);
    expect(detailAt(1700 * 1.21, 700)).toBe(0);
    expect(detailAt(1700, 700)).toBeCloseTo(0.5);
    // (a small one by its radii; a vast one only at its edge)
    expect(detailAt(4 * 200 * 1.21, 200)).toBe(0);
    expect(detailAt(4 * 200 * 0.79, 200)).toBe(1);
    expect(detailAt(8400, 5500)).toBe(0);
    expect(detailAt(5000, 5500)).toBe(1);
    expect(stepsAt(0, nebulaBudget('high'))).toBe(8);
    expect(stepsAt(1, nebulaBudget('high'))).toBe(146);
  });
});
describe('its shape', () => {
  it('fills a cloud from its heart to its edge, flattened toward the map’s plane', () => {
    expect(envelope('cloud', [0, 0, 0])).toBe(1);
    expect(envelope('cloud', [1.01, 0, 0])).toBe(0);
    expect(envelope('cloud', [0, 0.5, 0])).toBeLessThan(envelope('cloud', [0.5, 0, 0]));
  });
  it('leaves a shell hollow and a nursery hot at the heart', () => {
    expect(envelope('shell', [0, 0, 0])).toBe(0);
    expect(envelope('shell', [FORMS.shell.peak, 0, 0])).toBe(1);
    expect(FORMS.nursery.core).toBeGreaterThan(1);
    expect(envelope('nebulous?', [0.2, 0, 0])).toBe(envelope('cloud', [0.2, 0, 0]));
  });
});
describe('inside', () => {
  const veil = { id: 'veil', at: [0, 0, 0], r: 700, form: 'cloud' };
  it('says how deep, and nothing outside', () => {
    expect(insideOf([veil], [0, 0, 0])).toEqual({ id: 'veil', depth: 1 });
    expect(insideOf([veil], [707, 0, 0])).toBeNull();
  });
  it('names the deeper of two that overlap', () => {
    const other = { id: 'b', at: [600, 0, 0], r: 700, form: 'cloud' };
    expect(insideOf([veil, other], [550, 0, 0]).id).toBe('b');
  });
  it('is not inside a shell’s hollow middle', () => expect(insideOf([{ ...veil, form: 'shell' }], [0, 0, 0])).toBeNull());
});
describe('a description', () => {
  it('takes the seeds generators make, and keeps them apart', () => {
    for (const s of [7, 7n, 'veil', 2n ** 63n + 5n]) for (const v of seedOf(s)) { expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThan(1); }
    expect(seedOf(7n)).toEqual(seedOf(7n));
    expect(seedOf('veil')).not.toEqual(seedOf('cradle'));
  });
  it('fills in colours and form, and refuses what can’t be drawn', () => {
    expect(checkDesc({ id: 'a', at: [0, 0, 0], r: 5, colors: ['#123456'], seed: 1 }).colors).toEqual(['#123456', '#123456', '#123456']);
    expect(checkDesc({ id: 'a', at: [0, 0, 0], r: 5, seed: 1, form: 'blob' })).toMatchObject({ colors: [PALETTE.nebula.hex, PALETTE.nebula.hex, PALETTE.nebula.hex], form: 'cloud' });
    expect(() => checkDesc({ id: 'a', at: [0, NaN, 0], r: 5, seed: 1 })).toThrow(TypeError);
    expect(() => checkDesc({ id: 'a', at: [0, 0, 0], r: 0, seed: 1 })).toThrow(TypeError);
    expect(() => checkDesc({ at: [0, 0, 0], r: 5, seed: 1 })).toThrow(TypeError);
  });
});
describe('young stars', () => {
  it('are the same for a seed, inside the cloud, wider in a shell', () => {
    const d = { id: 'v', at: [0, 0, 0], r: 700, seed: 'v', form: 'shell' };
    expect(youngStars(d, 16)).toEqual(youngStars(d, 16));
    expect(youngStars(d, 16)).toHaveLength(16);
    const spread = (f) => youngStars({ ...d, form: f }, 64).reduce((s, x) => s + Math.hypot(...x.at), 0);
    expect(spread('shell')).toBeGreaterThan(spread('nursery'));
  });
});

describe('the far painting', () => {
  it('is the whole picture from three radii out, the volume within one and a half, smooth between', () => {
    expect(paintAt(PAINT_OUT * 5500, 5500)).toBe(1);
    expect(paintAt(20000, 5500)).toBe(1);
    expect(paintAt(PAINT_IN * 6000, 6000)).toBe(0);
    expect(paintAt(0, 6000)).toBe(0);
    const mid = paintAt(((PAINT_IN + PAINT_OUT) / 2) * 700, 700);
    expect(mid).toBeCloseTo(0.5);
    // (no pop: a small step in, a small change)
    for (let d = PAINT_IN; d <= PAINT_OUT; d += 0.01) expect(Math.abs(paintAt((d + 0.01) * 100, 100) - paintAt(d * 100, 100))).toBeLessThan(0.02);
  });
});

describe('where the march’s samples fall along a chord', () => {
  it('runs from one end of the chord to the other, its middle at the middle', () => {
    expect(marchAt(-1)).toBeCloseTo(-1, 12);
    expect(marchAt(0)).toBe(0);
    expect(marchAt(1)).toBeCloseTo(1, 12);
    for (const u of [-0.9, -0.3, 0.2, 0.7]) expect(marchAt(-u)).toBeCloseTo(-marchAt(u), 12);
  });
  it('only ever goes on, slowest at the heart: the steps are packed there', () => {
    let last = -Infinity;
    for (let u = -1; u <= 1.0001; u += 0.01) {
      expect(marchAt(u)).toBeGreaterThan(last);
      last = marchAt(u);
      expect(marchSlope(u)).toBeGreaterThanOrEqual(MARCH_CORE);
    }
    expect(marchSlope(0)).toBe(MARCH_CORE);
    expect(marchSlope(1)).toBeCloseTo(3 - 2 * MARCH_CORE, 12);
  });
  it('finds where a ray that starts part-way along starts, as the shader’s four steps do', () => {
    for (let y = -1; y <= 1.0001; y += 0.05) expect(marchAt(marchStart(y))).toBeCloseTo(y, 5);
    expect(marchStart(-3)).toBe(-1);
    expect(marchStart(3)).toBe(1);
  });
  it('has steps whose lengths add up to the chord left, whatever their number', () => {
    for (const steps of [4, 36, 107, 146]) {
      for (const u0 of [-1, -0.4, 0, 0.6]) {
        const lengths = marchLengths(u0, steps);
        expect(lengths).toHaveLength(steps);
        for (const l of lengths) expect(l).toBeGreaterThan(0);
        expect(lengths.reduce((a, b) => a + b, 0)).toBeCloseTo(1 - marchAt(u0), 10);
      }
    }
    // (a whole chord at Astra’s most: the step at the heart is under half the one at the rim)
    const whole = marchLengths(-1, 146);
    expect(whole[73] / whole[0]).toBeLessThan(0.5);
  });
});

describe('the steps of a cloud past its near reach', () => {
  it('are sixteen drawn straight to the screen, and a quarter of the near steps in a slot, never fewer than tell the threads apart', () => {
    for (const tier of ['low', 'mid', 'high', 'ultra']) {
      const row = nebulaBudget(tier);
      expect(midSteps(row, false)).toBe(Math.min(MID_STEPS, row.nearSteps));
      expect(midSteps(row, true)).toBeGreaterThanOrEqual(midSteps(row, false));
      expect(midSteps(row, true)).toBeLessThanOrEqual(row.nearSteps);
    }
    expect(midSteps(nebulaBudget('high'), true)).toBe(37);
    expect(midSteps(nebulaBudget('low'), true)).toBe(SLOT_STEPS);
    expect(midSteps(nebulaBudget('ultra'), true)).toBe(37);
    expect(midSteps({ nearSteps: 10 }, true)).toBe(10);
  });
  it('gives a slot the larger share of the frame while its cloud is seen whole, going over to the smaller as it takes more steps', () => {
    for (const tier of ['low', 'mid', 'high', 'ultra']) {
      const row = nebulaBudget(tier);
      const mid = midSteps(row, true);
      expect(slotShare(row, row.farSteps)).toBe(row.scaleOut);
      expect(slotShare(row, mid)).toBe(row.scaleOut);
      // (no step at the switch: one step more moves the share by one step's part of the way, no more)
      expect(Math.abs(slotShare(row, mid + 1) - row.scaleOut)).toBeLessThanOrEqual(Math.abs(row.scale - row.scaleOut) / Math.max(1, row.nearSteps - mid) + 1e-12);
      expect(slotShare(row, row.nearSteps)).toBe(row.nearSteps > mid ? row.scale : row.scaleOut);
      expect(slotShare(row, row.nearSteps + 50)).toBe(slotShare(row, row.nearSteps));
    }
    // (and on High what a slot costs stays under 32 full steps all the way between)
    const h = nebulaBudget('high');
    for (let s = midSteps(h, true); s <= h.nearSteps; s++) expect(s * slotShare(h, s) ** 2).toBeLessThan(32);
    // (what a slot costs the frame, its steps over its pixels, is under the 32 full steps High took, either side of the switch)
    const high = nebulaBudget('high');
    expect(midSteps(high, true) * high.scaleOut ** 2).toBeLessThan(32);
    expect(high.nearSteps * high.scale ** 2).toBeLessThan(32);
  });
});

describe('a bright front between two samples', () => {
  const k = 15, f0 = -0.021, sharp = 3;
  // the sheet itself: `sharp` times thinner than Astra's, and as many times brighter
  const sheet = (f) => sharp * 2 ** (-k * sharp * Math.abs(f - f0));
  const mean = (a, b, n = 20000) => {
    let sum = 0;
    for (let i = 0; i < n; i++) sum += sheet(a + ((b - a) * (i + 0.5)) / n);
    return sum / n;
  };
  it('is Astra’s own with no sample before', () => {
    expect(frontMean(f0, f0, k, sharp)).toBe(1);
    expect(frontMean(f0 + 1 / k, f0, k, sharp)).toBeCloseTo(0.5, 12);
  });
  it('is the sheet’s mean from the sample before to this one, either way round', () => {
    for (const [a, b] of [[-0.4, 0.3], [0.3, -0.4], [-0.05, -0.01], [0.02, 0.5], [-0.021, 0.1]]) {
      expect(frontMean(b, f0, k, sharp, a)).toBeCloseTo(mean(a, b), 5);
      expect(frontMean(a, f0, k, sharp, b)).toBeCloseTo(frontMean(b, f0, k, sharp, a), 12);
    }
  });
  it('counts a sheet thinner than the step whole, whatever its thinness', () => {
    // (a step right across it: the sheet’s whole light, 2 / (k ln 2), over the step)
    for (const thin of [1, 3, 12]) expect(frontMean(1, f0, k, thin, -1) * 2).toBeCloseTo(2 / (k * Math.LN2), 4);
  });
  it('is the sheet itself where the ray runs along it, never more than its brightest', () => {
    expect(frontMean(f0 + 1e-6, f0, k, sharp, f0)).toBeCloseTo(sharp, 3);
    for (let a = -0.5; a <= 0.5; a += 0.037) for (let b = -0.5; b <= 0.5; b += 0.041) {
      const v = frontMean(b, f0, k, sharp, a);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(sharp + 1e-9);
    }
  });
});
describe('the eye’s adaptation to the glow round it', () => {
  it('is the gas’s column averaged over the sky: next to nothing far off, a half at its skin from either side, a radius at its middle', () => {
    // (against the integral itself: the ball sampled in shells, ∫ dV / s² / 4π, in radii)
    const mean = (x) => {
      let sum = 0;
      const n = 4000;
      for (let i = 0; i < n; i++) {
        const q = (i + 0.5) / n;
        const lo = Math.abs(x - q), hi = x + q;
        sum += (q === 0 ? 0 : (2 * Math.PI * q * Math.log(hi / lo)) / x) / n; // (a shell of radius q: ∫ dA / s² = 2π q / x · ln((x + q) / |x − q|))
      }
      return sum / (4 * Math.PI);
    };
    for (const x of [0.2, 0.5, 0.9, 1.1, 2, 10]) expect(skyShare(900 * x, 900)).toBeCloseTo(mean(x), 3);
    expect(skyShare(10 * 900, 900)).toBeCloseTo(1 / 300, 4);
    expect(skyShare(900 * (1 + 1e-9), 900)).toBeCloseTo(0.5, 3);
    expect(skyShare(900, 900)).toBe(0.5);
    expect(skyShare(0, 900)).toBe(1);
  });
  it('takes the gas down smoothly as you come in, never up, to a quarter at the middle', () => {
    let was = adaptGain(skyShare(20 * 900, 900));
    expect(was).toBeGreaterThan(0.99);
    for (let k = 2000; k >= 0; k--) {
      const now = adaptGain(skyShare((900 * k) / 100, 900));
      expect(now).toBeLessThanOrEqual(was + 1e-12);
      // (no jump at the skin: the steepest hundredth of a radius is the one onto it, where the mean column has
      // a logarithm’s cusp, 0.013; four hundredths off it, under 0.009)
      expect(was - now).toBeLessThan(0.015);
      was = now;
    }
    expect(was).toBeCloseTo(1 / (1 + ADAPT), 12);
    expect(ADAPT).toBe(3); // (a quarter at the middle: rules.js says why)
  });
});

describe('the eye inside a remnant', () => {
  it('adapts to a hollow shell’s gas, not a ball’s: more than twice as bright at its middle, a cloud’s heart unchanged', () => {
    const shell = adaptGain(skyShare(0, 1) * columnOf('shell'));
    const ball = adaptGain(skyShare(0, 1) * columnOf('cloud'));
    expect(ball).toBeCloseTo(0.25, 6);
    expect(shell).toBeGreaterThan(2 * ball);
    expect(columnOf('shell')).toBeCloseTo(FORMS.shell.outer - FORMS.shell.inner, 9);
    for (const f of ['cloud', 'nursery', 'vortex', 'rift']) expect(columnOf(f)).toBe(1);
    // (far off it is the same: the share is a third of a per cent at ten radii, either way)
    expect(adaptGain(skyShare(10, 1) * columnOf('shell'))).toBeGreaterThan(0.99);
  });
});

describe('the work inside a cloud', () => {
  it('is within each level’s budget, and the light toward the star is kept between its samples', () => {
    for (const tier of ['low', 'mid', 'high', 'ultra']) {
      const row = nebulaBudget(tier);
      expect(marchWork(row)).toBeLessThanOrEqual(INSIDE_MOST[tier]);
      // (less than a light step at every sample would cost)
      expect(marchWork(row)).toBeLessThan(row.scale * row.scale * row.nearSteps * (1 + row.lightSteps));
    }
    expect(LIGHT_EVERY).toBeGreaterThanOrEqual(2);
  });
  it('is taken by the march: the light worked out every LIGHT_EVERY-th sample, kept between, every ray started fresh', () => {
    const frag = createNebulae({ tier: 'ultra' }).group.getObjectByName('nebula-clouds').material;
    expect(frag.defines.NEB_LIGHT_EVERY).toBe(LIGHT_EVERY);
    expect(frag.fragmentShader).toContain('if (nebLitTurn == 0) {');
    expect(frag.fragmentShader).toContain('nebLitTurn = 0;');
  });
});

describe('slotFit', () => {
  it('is the whole slot at the sharpest step, and each way the square root of the steps a softer step leaves', () => {
    for (const tier of ['low', 'mid', 'high', 'ultra']) {
      const row = nebulaBudget(tier);
      expect(slotFit(row, row)).toBe(1);
      let was = 1;
      for (let s = 1; s <= 4; s++) {
        const paced = nebulaAtStep(row, s);
        const fit = slotFit(row, paced);
        expect(fit).toBeLessThanOrEqual(was);
        expect(fit * fit * row.nearSteps).toBeCloseTo(paced.nearSteps, 9);
        was = fit;
      }
    }
  });
});
