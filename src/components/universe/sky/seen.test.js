import { describe, expect, it } from 'vitest';
import { GRAIN, SEEN, SEEN_GLSL, STOPS_PER_MAG, TWINKLE, seenTime, seenUniforms, setSeen } from './seen';

describe("how much of the map's sky is seen", () => {
  it('is a camera exposed for a sunlit hull: the band and gas a stop and more down through the decode, muted, a deep field of points', () => {
    expect(SEEN).toEqual({ dim: 2, lit: 0, band: 0.7, sat: 0.65 });
    // (through Astra's decode, about x^2.2: at least a stop of the band's light under what it was, and its colour muted)
    expect(Math.log2(1 / SEEN.band ** 2.2)).toBeGreaterThanOrEqual(1);
    expect(SEEN.sat).toBeLessThan(1);
  });

  it('counts a magnitude as 0.4 log2 10 stops of light', () => {
    expect(STOPS_PER_MAG).toBeCloseTo(1.328771, 6);
    expect(2 ** (-STOPS_PER_MAG * 5)).toBeCloseTo(0.01, 9);
  });

  it('shares one set of uniforms with every sky material, set in one place', () => {
    const a = seenUniforms();
    expect(seenUniforms()).toBe(a);
    setSeen({ dim: 1, lit: 2, band: 0.5 });
    expect([a.uSeenDim.value, a.uSeenLit.value, a.uSeenBand.value]).toEqual([1, 2, 0.5]);
    // (a lit frame never brightens the sky, nor a band go under nothing)
    setSeen({ lit: -3, band: -1, sat: 2 });
    expect([a.uSeenLit.value, a.uSeenBand.value, a.uSeenSat.value]).toEqual([0, 0, 1]);
    setSeen(SEEN);
    expect([a.uSeenDim.value, a.uSeenLit.value, a.uSeenBand.value]).toEqual([SEEN.dim, SEEN.lit, SEEN.band]);
  });

  it('keeps the band’s grain at the Curve’s cut, fainter than the points it lets through', () => {
    expect(GRAIN).toBe(5.5);
    expect(GRAIN).toBeGreaterThan(SEEN.dim);
    expect(SEEN_GLSL).toContain('float seenGrainMag() { return 5.50 + uSeenLit; }');
  });

  it('declares the uniforms its GLSL reads', () => {
    for (const name of Object.keys(seenUniforms())) expect(SEEN_GLSL).toContain(`uniform float ${name};`);
    for (const fn of ['seenMag()', 'seenStops()', 'seenLit()', 'seenDiffuse()', 'seenChroma(vec3 c)', 'seenTwinkle(float seed, float amp)']) expect(SEEN_GLSL).toContain(fn);
  });

  // (the GLSL's twinkle, line for line)
  const twinkle = (seed, amp, t, on = 1) => {
    const s = (e0, e1, x) => { const k = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return k * k * (3 - 2 * k); };
    const f = (x) => x - Math.floor(x);
    const depth = on * (TWINKLE.most + (TWINKLE.least - TWINKLE.most) * s(TWINKLE.faint, TWINKLE.bright, amp));
    const a = TWINKLE.rates[0][0] + (TWINKLE.rates[0][1] - TWINKLE.rates[0][0]) * f(seed * 7.131);
    const b = TWINKLE.rates[1][0] + (TWINKLE.rates[1][1] - TWINKLE.rates[1][0]) * f(seed * 3.717);
    return 1 + depth * (0.6 * Math.sin(t * a + seed * 6.2832) + 0.4 * Math.sin(t * b + seed * 19.13));
  };

  it('twinkles each star a little and slowly, the faint most, never a flicker or a pulse of the field', () => {
    const at = (seed, amp) => Array.from({ length: 600 }, (_, i) => twinkle(seed, amp, i * 0.1));
    const faint = at(0.37, 0.02);
    const bright = at(0.37, 2);
    const span = (v) => Math.max(...v) - Math.min(...v);
    // (a faint star wanders under a quarter about its light, a bright one under a sixteenth: never off, never doubled)
    expect(Math.min(...faint)).toBeGreaterThan(1 - TWINKLE.most - 1e-9);
    expect(Math.max(...faint)).toBeLessThan(1 + TWINKLE.most + 1e-9);
    expect(span(faint)).toBeGreaterThan(span(bright) * 2);
    // (slow: under a sixth of its depth in a frame at 30 a second)
    let step = 0;
    for (let i = 1; i < 300; i++) step = Math.max(step, Math.abs(twinkle(0.37, 0.02, i / 30) - twinkle(0.37, 0.02, (i - 1) / 30)));
    expect(step).toBeLessThan(TWINKLE.most / 6);
    // (no two stars together: the field's mean stays within a few hundredths of its light)
    const field = Array.from({ length: 120 }, (_, t) => {
      let sum = 0;
      for (let k = 0; k < 400; k++) sum += twinkle(((k * 0.618034) % 1) + 0.001, 0.02, t * 0.5);
      return sum / 400;
    });
    expect(span(field)).toBeLessThan(0.04);
    // (still for reduced motion)
    expect(twinkle(0.37, 0.02, 5, 0)).toBe(1);
  });

  it('sets the twinkle’s clock, held still for reduced motion', () => {
    const u = seenTime(12.5, true);
    expect([u.uSeenTime.value, u.uSeenTwinkle.value]).toEqual([12.5, 1]);
    seenTime(3612.5, false);
    expect([u.uSeenTime.value, u.uSeenTwinkle.value]).toEqual([12.5, 0]);
    seenTime(0, true);
  });
});
