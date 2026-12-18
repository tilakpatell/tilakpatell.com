import { describe, expect, it } from 'vitest';
import { RCAS_NEAR, RCAS_STOPS, SOFTEST, TEMPORAL, drawnRatio, edgesAt, rcasStops, samplesAt, temporalCheap, temporalJitter, temporalOn, upscaling } from './finish';

describe('the finish’s numbers', () => {
  it('draws at a share of the most it may, never under the softest, never over the most', () => {
    expect(drawnRatio(1.5, 1)).toBe(1.5);
    expect(drawnRatio(1.5, 0.6)).toBeCloseTo(0.9);
    expect(drawnRatio(1, 0.5)).toBe(SOFTEST);
    expect(drawnRatio(0.5, 1)).toBe(0.5); // (a render resolution picked under the softest)
    expect(drawnRatio(2, 0.5, { softest: 1.2 })).toBe(1.2);
  });

  it('multisamples by the sharpness drawn at: none where a stair is too small to see, more as it grows, under the visitor’s cap', () => {
    expect(samplesAt(2)).toBe(0);
    expect(samplesAt(1.75)).toBe(0);
    expect(samplesAt(1.5)).toBe(2);
    expect(samplesAt(1.25)).toBe(2);
    expect(samplesAt(1.08)).toBe(4);
    expect(samplesAt(0.75)).toBe(4);
    expect(samplesAt(0.75, { small: true })).toBe(2);
    expect(samplesAt(0.75, { cap: 2 })).toBe(2);
    expect(samplesAt(1.5, { cap: 0 })).toBe(0);
  });

  it('gives a scene too sharp to multisample SMAA instead, and nothing where the visitor or the row asked for no anti-aliasing', () => {
    // (a retina screen: no samples, its edges SMAA’s)
    expect(edgesAt(2)).toEqual({ samples: 0, smaa: true });
    expect(edgesAt(1.75, { cap: 8 })).toEqual({ samples: 0, smaa: true });
    // (under 1.75, samples as samplesAt has them, and no SMAA over them)
    expect(edgesAt(1.5, { cap: 4 })).toEqual({ samples: 2, smaa: false });
    expect(edgesAt(1, { cap: 4 })).toEqual({ samples: 4, smaa: false });
    expect(edgesAt(1, { cap: 2 })).toEqual({ samples: 2, smaa: false });
    // (Low’s row, or the visitor’s anti-aliasing off: as it was, none)
    expect(edgesAt(2, { cap: 0 })).toEqual({ samples: 0, smaa: false });
    expect(edgesAt(1, { cap: 0 })).toEqual({ samples: 0, smaa: false });
    // (a chain that may not afford it: the samples alone)
    expect(edgesAt(2, { smaa: false })).toEqual({ samples: 0, smaa: false });
    expect(edgesAt(1.2, { smaa: false, cap: 4 })).toEqual({ samples: 4, smaa: false });
  });

  it('brings a scene up only when it is drawn softer than the canvas', () => {
    expect(upscaling(0.9, 1)).toBe(true);
    expect(upscaling(1.5, 1)).toBe(false);
    expect(upscaling(1 - 1e-6, 1)).toBe(false);
  });

  it('resolves over time at every level, with the visitor’s anti-aliasing on, the full read on the high tier and a cheaper one below it or on a small screen', () => {
    for (const tier of ['high', 'mid', 'low']) expect(temporalOn({ tier })).toBe(true);
    expect(temporalOn({ tier: 'high', small: true })).toBe(true);
    expect(temporalOn({ tier: 'high', cap: 8 })).toBe(true);
    expect(temporalOn({ tier: 'low', cap: 0 })).toBe(false); // (anti-aliasing off, or the map at its floor)
    expect(temporalCheap({ tier: 'high' })).toBe(false);
    expect(temporalCheap({ tier: 'high', small: true })).toBe(true);
    expect(temporalCheap({ tier: 'mid' })).toBe(true);
    expect(temporalCheap({ tier: 'low' })).toBe(true);
  });

  it('jitters the scene by a different sub-pixel offset each frame, round a cycle of TEMPORAL.phases, centred on the pixel', () => {
    const seen = new Set();
    let sx = 0;
    let sy = 0;
    for (let f = 0; f < TEMPORAL.phases; f++) {
      const [x, y] = temporalJitter(f);
      expect(Math.abs(x)).toBeLessThan(0.5);
      expect(Math.abs(y)).toBeLessThan(0.5);
      seen.add(`${x},${y}`);
      sx += x;
      sy += y;
    }
    expect(seen.size).toBe(TEMPORAL.phases);
    // (a cycle averages near the pixel's middle, so the resolved picture isn't shifted)
    expect(Math.abs(sx / TEMPORAL.phases)).toBeLessThan(0.07);
    expect(Math.abs(sy / TEMPORAL.phases)).toBeLessThan(0.07);
    expect(temporalJitter(TEMPORAL.phases + 3)).toEqual(temporalJitter(3));
  });

  it('sharpens a scene brought up a long way as FidelityFX does, and one brought up a little more gently', () => {
    expect(rcasStops(0.5)).toBe(RCAS_STOPS);
    expect(rcasStops(0.3)).toBe(RCAS_STOPS);
    expect(rcasStops(1)).toBe(RCAS_NEAR);
    expect(rcasStops(0.9)).toBeCloseTo(0.68);
    let last = -1;
    for (let s = 0.3; s <= 1; s += 0.05) {
      expect(rcasStops(s)).toBeGreaterThanOrEqual(last);
      last = rcasStops(s);
    }
  });

  it('keeps Retina MacBooks anti-aliased on High (SMAA at 2×) and Low/Mid (2× MSAA, FSR 1 upscale and cheap temporal resolve)', () => {
    expect(edgesAt(2, { small: false, cap: Infinity, smaa: true })).toEqual({ samples: 0, smaa: true });
    for (const [tier, top] of [['mid', 1.5], ['low', 1]]) {
      const drawn = drawnRatio(top, 0.8);
      expect(upscaling(drawn, 2)).toBe(true);
      expect(edgesAt(drawn, { small: true, cap: Infinity, smaa: false })).toEqual({ samples: 2, smaa: false });
      expect(temporalOn({ cap: Infinity })).toBe(true);
      expect(temporalCheap({ tier, small: true })).toBe(true);
    }
  });
});
