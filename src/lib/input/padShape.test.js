import { describe, expect, it } from 'vitest';
import { PAD_DEFAULTS, LAYOUTS, LIMITS, shapeAxis, shapeSticks, triggerOn, readPadSettings } from './padShape';

// the shared reader's dead zone today (games/pad.js), which the default must keep
const DEAD = 0.18;
const today = (v) => (Math.abs(v) < DEAD ? 0 : (v - Math.sign(v) * DEAD) / (1 - DEAD));

function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const between = (r, lo, hi) => lo + r() * (hi - lo);
// settings drawn from the whole of what the settings allow
const anySettings = (r) => ({ dead: between(r, LIMITS.dead[0], LIMITS.dead[1]), curve: between(r, LIMITS.curve[0], LIMITS.curve[1]) });

describe('the limits, as the proof takes them (proofs/Proofs/PadShape.lean)', () => {
  it('keep a dead zone under 1 and a curve not below nought, at both ends', () => {
    expect(LIMITS.dead[0]).toBeGreaterThanOrEqual(0);
    expect(LIMITS.dead[1]).toBeLessThan(1);
    expect(LIMITS.curve[0]).toBeGreaterThan(0);
    expect(PAD_DEFAULTS.dead).toBeLessThan(1);
    expect(PAD_DEFAULTS.curve).toBeGreaterThan(0);
  });
});

describe('the default', () => {
  it('is today’s fixed dead zone, straight, the sticks where they are', () => {
    expect(PAD_DEFAULTS).toEqual({ layout: 'default', dead: DEAD, curve: 1, trigger: 0.5 });
    for (let v = -1; v <= 1.0001; v += 0.01) expect(shapeAxis(v)).toBeCloseTo(today(v), 12);
  });
});

describe('a stick’s shape (properties, 2,000 runs each)', () => {
  it('never leaves −1 to 1, whatever comes in', () => {
    const r = rng(1);
    for (let i = 0; i < 2000; i++) {
      const s = anySettings(r);
      for (const v of [between(r, -3, 3), -1, 1, 0, Infinity, -Infinity, NaN]) {
        const out = shapeAxis(v, s);
        expect(Number.isFinite(out)).toBe(true);
        expect(Math.abs(out)).toBeLessThanOrEqual(1);
      }
    }
  });

  it('is nought inside the dead zone, and full at the stick’s end', () => {
    const r = rng(2);
    for (let i = 0; i < 2000; i++) {
      const s = anySettings(r);
      expect(shapeAxis(between(r, -s.dead, s.dead) * 0.999, s)).toBe(0);
      expect(shapeAxis(1, s)).toBeCloseTo(1, 12);
      expect(shapeAxis(-1, s)).toBeCloseTo(-1, 12);
    }
  });

  it('is monotone: further pushed is never less', () => {
    const r = rng(3);
    for (let i = 0; i < 2000; i++) {
      const s = anySettings(r);
      const a = between(r, -1, 1);
      const b = between(r, -1, 1);
      const [lo, hi] = a < b ? [a, b] : [b, a];
      expect(shapeAxis(lo, s)).toBeLessThanOrEqual(shapeAxis(hi, s));
    }
  });

  it('is odd: the left is the right turned over', () => {
    const r = rng(4);
    for (let i = 0; i < 2000; i++) {
      const s = anySettings(r);
      const v = between(r, -1, 1);
      expect(shapeAxis(-v, s)).toBeCloseTo(-shapeAxis(v, s), 12);
    }
  });

  it('is gentler near the middle with a steeper curve', () => {
    expect(shapeAxis(0.5, { dead: 0.1, curve: 2 })).toBeLessThan(shapeAxis(0.5, { dead: 0.1, curve: 1 }));
  });
});

describe('the layout', () => {
  it('swaps the sticks, and leaves them by default', () => {
    expect(LAYOUTS).toEqual(['default', 'swapped']);
    const raw = { lx: 0.5, ly: -0.6, rx: -0.7, ry: 0.9 };
    const s = { ...PAD_DEFAULTS, dead: 0, curve: 1 };
    expect(shapeSticks(raw, s)).toEqual({ lx: 0.5, ly: -0.6, rx: -0.7, ry: 0.9 });
    expect(shapeSticks(raw, { ...s, layout: 'swapped' })).toEqual({ lx: -0.7, ly: 0.9, rx: 0.5, ry: -0.6 });
  });

  it('shapes each axis with the dead zone and the curve', () => {
    const out = shapeSticks({ lx: 0.1, ly: 1, rx: -0.5, ry: 0 }, PAD_DEFAULTS);
    expect(out).toEqual({ lx: 0, ly: 1, rx: today(-0.5), ry: 0 });
  });
});

describe('a trigger', () => {
  it('is on past its threshold', () => {
    expect(triggerOn(0.49)).toBe(false);
    expect(triggerOn(0.51)).toBe(true);
    expect(triggerOn(0.2, { trigger: 0.15 })).toBe(true);
    expect(triggerOn(NaN)).toBe(false);
  });

  it('is monotone in how far it is pulled (a property)', () => {
    const r = rng(5);
    for (let i = 0; i < 2000; i++) {
      const t = between(r, LIMITS.trigger[0], LIMITS.trigger[1]);
      const a = r();
      const b = r();
      if (triggerOn(Math.min(a, b), { trigger: t })) expect(triggerOn(Math.max(a, b), { trigger: t })).toBe(true);
    }
  });
});

describe('the settings kept', () => {
  it('are the defaults for anything unreadable, and held inside their limits', () => {
    for (const raw of [null, 3, 'x', [], {}]) expect(readPadSettings(raw)).toEqual(PAD_DEFAULTS);
    expect(readPadSettings({ layout: 'swapped', dead: 0.9, curve: -1, trigger: 'x' })).toEqual({ layout: 'swapped', dead: LIMITS.dead[1], curve: LIMITS.curve[0], trigger: PAD_DEFAULTS.trigger });
    expect(readPadSettings({ layout: 'sideways' }).layout).toBe('default');
  });
});
