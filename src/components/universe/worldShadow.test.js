import { describe, expect, it } from 'vitest';
import { WORLD_SHADOW, shadowAt, shadowLight } from './worldShadow';
import { cover } from './eclipse';

const star = { at: [0, 0, -100000], r: 150 };
const eye = [0, 0, 0];

describe('shadowAt', () => {
  it('is nothing with no world in front of the star', () => {
    expect(shadowAt({ eye, star, bodies: [] })).toBe(null);
    // (beside the line, behind you, beyond the star)
    expect(shadowAt({ eye, star, bodies: [{ at: [500, 0, -1000], r: 40 }] })).toBe(null);
    expect(shadowAt({ eye, star, bodies: [{ at: [0, 0, 1000], r: 400 }] })).toBe(null);
    expect(shadowAt({ eye, star, bodies: [{ at: [0, 0, -200000], r: 4000 }] })).toBe(null);
  });

  it('is the whole star behind a world close by, and its edge a penumbra', () => {
    const world = { id: 'w', at: [0, 0, -1000], r: 80 };
    expect(shadowAt({ eye, star, bodies: [world] }).k).toBeCloseTo(1, 9);
    // (moved across the star's line, the cover falls smoothly to nothing)
    const ks = [70, 78, 80, 81, 82, 90].map((x) => shadowAt({ eye: [x, 0, 0], star, bodies: [world] })?.k ?? 0);
    for (let i = 1; i < ks.length; i++) expect(ks[i]).toBeLessThanOrEqual(ks[i - 1]);
    expect(ks[0]).toBe(1);
    expect(ks.at(-1)).toBe(0);
    expect(ks.some((k) => k > 0 && k < 1)).toBe(true);
  });

  it('is the eclipse maths: the same cover as eclipse.js for a body part way across', () => {
    const body = { at: [1.2, 0, -100], r: 0.15 };
    const as = Math.asin(star.r / 100000);
    const ab = Math.asin(body.r / Math.hypot(1.2, 100));
    const apart = Math.acos(100 / Math.hypot(1.2, 100));
    const k = shadowAt({ eye, star, bodies: [body], least: 0 })?.k ?? 0;
    expect(k).toBeCloseTo(cover(as, ab, apart), 9);
  });

  it('takes the body hiding the most, and leaves out what is too small or round you', () => {
    const near = { id: 'near', at: [0, 0, -500], r: 60 };
    const small = { id: 'rock', at: [0, 0, -5], r: WORLD_SHADOW.least / 2 };
    const round = { id: 'round', at: [0, 0, -10], r: 50 };
    const far = { id: 'far', at: [0, 0, -60000], r: 30 };
    expect(shadowAt({ eye, star, bodies: [far, small, near, round] }).body.id).toBe('near');
    expect(shadowAt({ eye, star, bodies: [small] })).toBe(null);
    expect(shadowAt({ eye, star, bodies: [round] })).toBe(null);
  });

  it('is nothing from inside the star', () => {
    expect(shadowAt({ eye: [0, 0, -100010], star, bodies: [{ at: [0, 0, -100005], r: 3 }] })).toBe(null);
  });
});

describe('shadowLight', () => {
  const sunset = [1, 0.4, 0.15];

  it('is the star whole and white with nothing in front', () => {
    expect(shadowLight(0, sunset)).toEqual({ gain: 1, colour: [1, 1, 1] });
    expect(shadowLight(0, null)).toEqual({ gain: 1, colour: [1, 1, 1] });
  });

  it('goes dark behind an airless world, and to its air’s ring of sunsets behind one with air', () => {
    expect(shadowLight(1, null).gain).toBe(0);
    const ring = shadowLight(1, sunset);
    expect(ring.gain).toBeCloseTo(WORLD_SHADOW.ring, 12);
    ring.colour.forEach((c, i) => expect(c).toBeCloseTo(sunset[i], 12));
  });

  it('only falls as more is hidden, and its tint stays a colour (0 … 1)', () => {
    let last = 2;
    for (let k = 0; k <= 1; k += 0.05) {
      const l = shadowLight(k, sunset);
      expect(l.gain).toBeLessThanOrEqual(last);
      expect(l.gain).toBeGreaterThanOrEqual(0);
      for (const c of l.colour) {
        expect(c).toBeGreaterThanOrEqual(0);
        expect(c).toBeLessThanOrEqual(1);
      }
      last = l.gain;
    }
  });

  it('writes into the object it is handed', () => {
    const out = { gain: 0, colour: [0, 0, 0] };
    expect(shadowLight(0.5, null, out)).toBe(out);
    expect(out.gain).toBe(0.5);
  });
});
