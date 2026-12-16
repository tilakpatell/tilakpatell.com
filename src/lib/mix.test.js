import { describe, expect, it } from 'vitest';
import { MIX, clipCurve, createRepeatGuard, duckOf, heldLevel } from './mix';

const dB = (v) => 20 * Math.log10(v);

describe('the mix: buses, ducking under a voice, a ceiling, no sound too often', () => {
  it('sets the buses under the voice: effects and engines below it, the engines below the effects', () => {
    expect(MIX.bus.voice).toBe(1);
    expect(MIX.bus.effects).toBeLessThan(MIX.bus.voice);
    expect(MIX.bus.engines).toBeLessThan(1);
    expect(dB(MIX.bus.engines * MIX.bus.effects)).toBeLessThan(dB(MIX.bus.effects));
  });

  it('ducks nothing in silence and the effects and engines by a few decibels under a voice', () => {
    expect(duckOf(0, 'effects')).toBe(1);
    expect(duckOf(MIX.duck.from * 0.9, 'engines')).toBe(1);
    const fx = dB(duckOf(0.2, 'effects'));
    const engines = dB(duckOf(0.2, 'engines'));
    expect(fx).toBeLessThan(-4);
    expect(fx).toBeGreaterThan(-9);
    expect(engines).toBeLessThan(fx); // (the drone gives way most)
    expect(engines).toBeGreaterThan(-12);
    // (deeper the louder the voice, up to its depth)
    expect(duckOf(MIX.duck.from * 1.5, 'effects')).toBeGreaterThan(duckOf(MIX.duck.full, 'effects'));
    expect(duckOf(Number.NaN, 'effects')).toBe(1);
  });

  it('holds a voice’s level through the gaps between its words', () => {
    let held = 0;
    held = heldLevel(held, 0.05, 0.05);
    expect(held).toBe(0.05);
    for (let i = 0; i < 4; i++) held = heldLevel(held, 0, 0.05); // (a fifth of a second's gap)
    expect(duckOf(held, 'effects')).toBeLessThan(0.75);
    for (let i = 0; i < 40; i++) held = heldLevel(held, 0, 0.05); // (two seconds' silence: the line is over)
    expect(duckOf(held, 'effects')).toBe(1);
    expect(heldLevel(Number.NaN, Number.NaN, 0.05)).toBe(0);
  });

  it('comes down fast under a voice and back slowly after it', () => {
    expect(MIX.duck.attack).toBeLessThan(0.15);
    expect(MIX.duck.release).toBeGreaterThan(MIX.duck.attack * 3);
  });

  it('clips nothing: the last stage never passes its ceiling, and leaves a quiet signal alone', () => {
    const curve = clipCurve(1025);
    expect(curve.length).toBe(1025);
    let last = -Infinity;
    for (const v of curve) {
      expect(Math.abs(v)).toBeLessThanOrEqual(MIX.ceiling + 1e-6);
      expect(v).toBeGreaterThanOrEqual(last);
      last = v;
    }
    expect(MIX.ceiling).toBeLessThan(1);
    // (the middle of the curve is the input itself: x = 2i/(n-1) - 1)
    const at = (x) => curve[Math.round(((x + 1) / 2) * (curve.length - 1))];
    expect(at(0)).toBeCloseTo(0, 6);
    expect(at(0.25)).toBeCloseTo(0.25, 3);
    expect(at(-0.5)).toBeCloseTo(-0.5, 2);
  });

  it('lets a sound repeat only after its gap, and only so many times a minute', () => {
    const guard = createRepeatGuard({ boom: { gap: 5, perMinute: 3 } });
    expect(guard.allow('boom', 0)).toBe(true);
    expect(guard.allow('boom', 2)).toBe(false);
    expect(guard.allow('boom', 5)).toBe(true);
    expect(guard.allow('boom', 10)).toBe(true);
    expect(guard.allow('boom', 15)).toBe(false); // (three in the last minute)
    expect(guard.allow('boom', 61)).toBe(true);
    // (a sound it has no rule for plays as it always did)
    expect(guard.allow('other', 0)).toBe(true);
    expect(guard.allow('other', 0)).toBe(true);
  });

  it('holds the ships’ repeating sounds to a gap and a rate that won’t wear', () => {
    for (const name of ['boost', 'flyby', 'tieScream']) {
      const rule = MIX.repeat[name];
      expect(rule, name).toBeTruthy();
      expect(rule.gap).toBeGreaterThanOrEqual(2);
      expect(rule.perMinute).toBeLessThanOrEqual(8);
    }
  });
});
