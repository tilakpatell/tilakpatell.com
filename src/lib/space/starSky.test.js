import { describe, expect, it } from 'vitest';
import { SHIMMER, SKY_STAR, STAR_LUM, lumOf, pickSeen, shimmerAt, starHue, starSeen, starStops, starTint } from './starSky';

describe('a star that is a place, as a sky shows it', () => {
  it('gives a hot star more light than a cool one, and a big one of a class more than a small', () => {
    const order = ['O', 'B', 'A', 'F', 'G', 'K', 'M'];
    for (let i = 1; i < order.length; i++) expect(STAR_LUM[order[i - 1]]).toBeGreaterThan(STAR_LUM[order[i]]);
    expect(lumOf('G', 1.2)).toBeCloseTo(STAR_LUM.G * 1.44, 9);
    expect(lumOf('nothing known')).toBe(1);
  });

  it('falls with the square of the distance: twice as far is two doublings fewer', () => {
    const near = starStops(2, 3, 19);
    expect(starStops(2, 6, 19)).toBeCloseTo(near - 2, 9);
    expect(starStops(4, 3, 19)).toBeCloseTo(near + 1, 9);
    expect(starStops(2, 3, 38)).toBeCloseTo(near + 1, 9);
    // (and never a number that is not one, however near or however dark)
    expect(Number.isFinite(starStops(1, 0, 19))).toBe(true);
    expect(starStops(0, 5, 19)).toBeCloseTo(Math.log2(SKY_STAR.least), 9);
  });

  it('is brighter and bigger the more light arrives, between none and the most', () => {
    let was = starSeen(-6);
    expect(was.bright).toBe(0);
    expect(was.size).toBe(SKY_STAR.size[0]);
    for (let s = -5; s <= 9; s += 0.5) {
      const now = starSeen(s);
      expect(now.bright).toBeGreaterThanOrEqual(was.bright);
      expect(now.size).toBeGreaterThanOrEqual(was.size);
      expect(now.big).toBeGreaterThanOrEqual(was.big);
      was = now;
    }
    expect(was.bright).toBe(SKY_STAR.bright[2]);
    expect(was.size).toBe(SKY_STAR.size[2]);
    expect(was.big).toBe(1);
    expect(starSeen(1).big).toBe(0);
  });

  it('tints a star by its own colour, its brightest channel 1, a blue one bluer than its hex', () => {
    const blue = starTint('#9bb0ff');
    expect(Math.max(...blue)).toBeCloseTo(1, 9);
    expect(blue[2]).toBe(1);
    expect(blue[0]).toBeLessThan(0.3);
    const gold = starTint('#ffb56c');
    expect(gold[0]).toBe(1);
    expect(gold[2]).toBeLessThan(0.15);
    expect(starTint('#9bb0ff')).toBe(blue);
  });

  it('shows a faint star near white and a bright one in its own colour, never as strong as its tint', () => {
    const gold = starTint('#ffb56c');
    const blue = starTint('#9bb0ff');
    const spread = (c) => Math.max(...c) - Math.min(...c);
    const faint = starHue(gold, 0.05);
    const bright = starHue(gold, SKY_STAR.bright[2]);
    expect(spread(faint)).toBeLessThan(spread(bright));
    expect(spread(bright)).toBeLessThan(spread(gold));
    // (a faint one only a hint of its colour; the brightest about two thirds of it)
    expect(spread(faint)).toBeLessThan(0.4 * spread(gold));
    expect(spread(bright)).toBeGreaterThan(0.6 * spread(gold));
    // (its hue kept: the gold still warmest in red, the blue in blue; and its light, the mean of its channels)
    expect(faint[0]).toBeGreaterThan(faint[2]);
    expect(starHue(blue, 1)[2]).toBeGreaterThan(starHue(blue, 1)[0]);
    const mean = (c) => (c[0] + c[1] + c[2]) / 3;
    expect(mean(bright)).toBeCloseTo(mean(gold), 9);
    expect(starHue([1, 1, 1], 0.5)).toEqual([1, 1, 1]);
  });

  it('shimmers a little, each star in its own time, the same at the same moment on every machine', () => {
    let low = 2;
    let high = 0;
    for (let t = 0; t < 60; t += 0.05) {
      const { light, lean } = shimmerAt(0.37, t);
      low = Math.min(low, light);
      high = Math.max(high, light);
      expect(Math.abs(lean)).toBeLessThanOrEqual(1);
    }
    expect(low).toBeGreaterThanOrEqual(1 - SHIMMER.amp);
    expect(high).toBeLessThanOrEqual(1 + SHIMMER.amp);
    expect(high - low).toBeGreaterThan(SHIMMER.amp);
    expect(shimmerAt(0.37, 12.5)).toEqual(shimmerAt(0.37, 12.5));
    expect(shimmerAt(0.37, 12.5).light).not.toBeCloseTo(shimmerAt(0.81, 12.5).light, 3);
  });
});

describe('the star the nose is on', () => {
  const at = (a) => [Math.sin(a), 0, Math.cos(a)];
  const nose = [0, 0, 1];
  it('is the one nearest the nose within the cone, and none outside it', () => {
    const stars = [
      { id: 'a', dir: at(0.03), seen: 0.5 },
      { id: 'b', dir: at(-0.05), seen: 0.5 },
      { id: 'c', dir: at(0.2), seen: 1 },
    ];
    expect(pickSeen(nose, stars)).toMatchObject({ id: 'a' });
    expect(pickSeen(nose, stars).angle).toBeCloseTo(0.03, 6);
    expect(pickSeen(nose, [stars[2]])).toBeNull();
  });
  it('lets a bright star take the aim from a faint one beside it', () => {
    const stars = [
      { id: 'faint', dir: at(0.02), seen: 0.2 },
      { id: 'bright', dir: at(-0.03), seen: 1.1 },
    ];
    expect(pickSeen(nose, stars).id).toBe('bright');
    // (but not from one the nose is right on)
    expect(pickSeen(nose, [{ id: 'faint', dir: at(0.004), seen: 0.2 }, stars[1]]).id).toBe('faint');
  });
  it('keeps the one it had by a little, and holds it past the cone', () => {
    const stars = [
      { id: 'a', dir: at(0.03), seen: 0.5 },
      { id: 'b', dir: at(-0.035), seen: 0.5 },
    ];
    expect(pickSeen(nose, stars, { keep: 'b' }).id).toBe('b');
    expect(pickSeen(nose, stars, { keep: 'b', stick: 0 }).id).toBe('a');
    const wide = [{ id: 'a', dir: at(0.09), seen: 0.5 }];
    expect(pickSeen(nose, wide, { keep: 'a' })).toBeNull();
    expect(pickSeen(nose, wide, { keep: 'a', hold: 0.11 })).toMatchObject({ id: 'a' });
    expect(pickSeen(nose, wide, { keep: 'gone', hold: 0.11 })).toBeNull();
  });
});
