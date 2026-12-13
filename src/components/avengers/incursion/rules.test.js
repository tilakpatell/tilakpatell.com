import { describe, expect, it } from 'vitest';
import { APPROACH, BROKEN, DEEP, FAR, FROM, SHOW_LENGTH, STILLS, STILL_END, TOUCH, ROCKS, approachGap, centresApart, effects, gapOf, ramp, showing, stillFor, tierPlan } from './rules';

describe('how far apart the Earths stand', () => {
  it('touches with nothing held and stands furthest with everything', () => {
    expect(gapOf(0)).toBeCloseTo(TOUCH);
    expect(gapOf(1)).toBeCloseTo(FAR);
    expect(TOUCH).toBeLessThan(0);
    expect(centresApart(0)).toBe(2);
  });
  it('only parts them further as more fronts are held, and holds a stray number to the ends', () => {
    let last = -Infinity;
    for (let i = 0; i <= 60; i += 1) {
      const g = gapOf(i / 60);
      expect(g).toBeGreaterThanOrEqual(last);
      last = g;
    }
    expect(gapOf(-3)).toBe(gapOf(0));
    expect(gapOf(9)).toBe(gapOf(1));
    expect(gapOf(NaN)).toBe(gapOf(0));
  });
});

describe('the arrival', () => {
  it('starts further than any reading and lands on the reading, never past it', () => {
    expect(approachGap(0, gapOf(0.5))).toBeCloseTo(FROM);
    expect(approachGap(APPROACH, gapOf(0.5))).toBeCloseTo(gapOf(0.5));
    expect(approachGap(APPROACH * 3, gapOf(0.5))).toBeCloseTo(gapOf(0.5));
    let last = Infinity;
    for (let t = 0; t <= APPROACH; t += 0.1) {
      const g = approachGap(t, TOUCH);
      expect(g).toBeLessThanOrEqual(last);
      expect(g).toBeGreaterThanOrEqual(TOUCH - 1e-9);
      last = g;
    }
  });
});

describe('the midnight showing', () => {
  it('goes in, grinds, breaks up, whites out and comes back to the clock’s own reading', () => {
    const from = gapOf(0.5);
    const phases = [];
    for (let t = 0; t <= SHOW_LENGTH + 1; t += 0.05) {
      const s = showing(t, from);
      if (phases.at(-1) !== s.phase) phases.push(s.phase);
    }
    expect(phases).toEqual(['in', 'grind', 'burst', 'white', 'hold', 'dark', 'back', 'done']);
    expect(showing(0, from).gap).toBeCloseTo(from);
    expect(showing(SHOW_LENGTH + 1, from)).toEqual({ phase: 'done', gap: from, veil: 0, black: 0, burst: 0, done: true });
  });
  it('never comes back out until the white has covered it and gone to black', () => {
    let deepest = Infinity;
    for (let t = 0; t <= SHOW_LENGTH; t += 0.02) {
      const s = showing(t, gapOf(1));
      if (s.phase === 'back') {
        expect(deepest).toBeCloseTo(BROKEN);
        expect(s.veil > 0.99 && s.black === 1).toBe(true);
        break;
      }
      expect(s.gap).toBeLessThanOrEqual(deepest + 1e-9);
      deepest = s.gap;
    }
    expect(DEEP).toBeGreaterThan(BROKEN);
  });
  it('keeps the veil, the black and the burst between nought and one, white before it is black', () => {
    for (let t = 0; t <= SHOW_LENGTH; t += 0.05) {
      const s = showing(t, TOUCH);
      for (const k of [s.veil, s.black, s.burst]) expect(k >= 0 && k <= 1).toBe(true);
      if (s.phase === 'white' || s.phase === 'hold') expect([s.burst, s.black]).toEqual([1, 0]);
      if (s.phase === 'in' || s.phase === 'grind' || s.phase === 'burst') expect(s.veil).toBe(0);
    }
  });
});

describe('what the collision does', () => {
  it('meets in the air first, cracks the crust only at the touch', () => {
    const apart = effects(gapOf(1));
    for (const k of Object.values(apart)) expect(k).toBe(0);
    const near = effects(0.2);
    expect(near.air).toBeGreaterThan(0);
    expect(near.crack).toBe(0);
    expect(near.molten).toBe(0);
    const in_ = effects(-0.3);
    expect(in_.crack).toBeGreaterThan(0);
    expect(in_.molten).toBeGreaterThan(0);
    expect(in_.dark).toBeGreaterThan(near.dark);
  });
  it('only grows as the gap closes, and the burst takes the crust, the melt and the debris whole', () => {
    let last = effects(3);
    for (let g = 3; g >= -1.2; g -= 0.01) {
      const e = effects(g);
      for (const k of Object.keys(e).filter((k) => k !== 'trails')) {
        expect(e[k]).toBeGreaterThanOrEqual(last[k]);
        expect(e[k]).toBeLessThanOrEqual(1);
      }
      last = e;
    }
    const b = effects(2, 1);
    expect([b.crack, b.molten, b.ejecta, b.fire, b.trails]).toEqual([1, 1, 1, 1, 0]);
    expect(ramp(0.5, 0.5, 1)).toBe(0);
    expect(ramp(-0.5, 0.5, 1)).toBe(1);
  });
});

describe('the mood and the guns', () => {
  it('is cold far apart and the comics’ crimson at the touch, burning first on the limb', () => {
    expect(effects(gapOf(1)).mood).toBe(0);
    expect(effects(gapOf(0)).mood).toBe(1);
    expect(effects(gapOf(1)).fire).toBe(0);
    expect(effects(0.5).fire).toBeGreaterThan(0);
    expect(effects(0.5).fire).toBeLessThan(effects(0).fire);
  });
  it('fires across the gap at middle distances only, never far apart, touching or breaking up', () => {
    expect(effects(gapOf(1)).trails).toBe(0);
    expect(effects(0.6).trails).toBeGreaterThan(0.5);
    expect(effects(gapOf(0)).trails).toBe(0);
    expect(effects(0.6, 1).trails).toBe(0);
    for (let g = -1; g < 3; g += 0.01) expect(effects(g).trails).toBeLessThanOrEqual(1);
  });
});

describe('what each tier loads', () => {
  it('takes the 8K maps and the most rock on High, the small maps below it', () => {
    const [low, mid, high] = ['low', 'mid', 'high'].map(tierPlan);
    expect(high.small).toBe(false);
    expect(mid.small).toBe(true);
    expect(low.small).toBe(true);
    expect(high.rocks).toBeGreaterThan(mid.rocks);
    expect(mid.rocks).toBeGreaterThan(low.rocks);
    expect(high.seg[0]).toBeGreaterThanOrEqual(512);
    expect(low.rock).toBe('asteroidlo');
    for (const p of [low, mid, high]) expect(ROCKS[p.rock]).toMatch(/\.glb$/);
    expect(tierPlan(undefined)).toEqual(low);
  });
});

describe('the stills', () => {
  it('has one for every two fronts and one for midnight', () => {
    expect(stillFor(0)).toBe(STILLS[0]);
    expect(stillFor(1)).toBe(STILLS.at(-1));
    expect(stillFor(0.5)).toBe(STILLS[2]);
    expect(STILL_END).toMatch(/midnight/);
  });
});
