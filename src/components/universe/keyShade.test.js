import { describe, expect, it } from 'vitest';
import { RATE, createKeyShade, tintOf } from './keyShade';
import { WORLD_SHADOW } from './worldShadow';

// a star off along −x, a world between it and the eye, and the eye behind the world
const star = { at: [-1000, 0, 0], r: 20 };
const world = { id: 'w', at: [0, 0, 0], r: 10 };
const behind = [30, 0, 0];
const clear = [30, 200, 0];

describe('createKeyShade', () => {
  it('darkens the key behind a world with no air, at once on the first frame', () => {
    const ks = createKeyShade({ solids: [world], lights: [] });
    const s = ks.update({ eye: behind, star, dt: 1 / 60 });
    expect(s.k).toBeCloseTo(1, 9);
    expect(s.gain).toBeCloseTo(0, 9);
    expect(s.body.id).toBe('w');
  });

  it('tints what gets through a world with air the colour of its sunsets', () => {
    const ks = createKeyShade({ solids: [world], lights: [], airOf: () => ({ sunset: '#ff4010' }) });
    const s = ks.update({ eye: behind, star, dt: 1 / 60 });
    expect(s.gain).toBeCloseTo(WORLD_SHADOW.ring, 9);
    expect(s.colour.r).toBeGreaterThan(s.colour.b * 4);
  });

  it('eases the light back as the ship flies out, never faster than RATE a second', () => {
    const ks = createKeyShade({ solids: [world], lights: [] });
    ks.update({ eye: behind, star });
    const dt = 1 / 60;
    let was = ks.now.gain;
    for (let i = 0; i < 10; i++) {
      const s = ks.update({ eye: clear, star, dt });
      expect(s.gain - was).toBeLessThanOrEqual(RATE * dt + 1e-12);
      was = s.gain;
    }
    expect(was).toBeLessThan(1);
    // (with less motion, where it's going at once)
    expect(ks.update({ eye: clear, star, dt, reduced: true }).gain).toBe(1);
  });

  it('throws no shadow from a light, a body too small, or with no star', () => {
    expect(createKeyShade({ solids: [world], lights: ['w'] }).update({ eye: behind, star }).k).toBe(0);
    expect(createKeyShade({ solids: [{ ...world, r: WORLD_SHADOW.least / 2 }], lights: [] }).update({ eye: [3, 0, 0], star }).k).toBe(0);
    expect(createKeyShade({ solids: [world], lights: [] }).update({ eye: behind, star: null }).gain).toBe(1);
  });

  it('takes a generated world as it is built, its sunset a hex, and lets it go when it goes', () => {
    const gen = [{ gone: false, solid: { at: [0, 0, 0], r: 10, sunset: '#ff8040' } }];
    const ks = createKeyShade({ solids: [], lights: [], generated: () => gen });
    expect(ks.update({ eye: behind, star, reduced: true }).k).toBeCloseTo(1, 9);
    gen[0].gone = true;
    expect(ks.update({ eye: behind, star, reduced: true }).k).toBe(0);
  });

  it('makes a tint whose brightest channel is whole', () => {
    const t = tintOf('#804020');
    expect(Math.max(...t)).toBeCloseTo(1, 9);
    expect(t[0]).toBeGreaterThan(t[2]);
  });
});
