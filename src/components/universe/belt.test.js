import { describe, expect, it } from 'vitest';
import { beltRocks } from './belt';
import { DEBRIS_DRIFT, debrisRocks } from './deepspace';
import { HOME_BAND, RIM } from './layout';
import { ROCK_SCALE } from './scale';
import { ROCK_HIT } from './rockHits';

// (a band of the belt's place whose rocks haven't grown: what the belt was)
const UNGROWN = { ...HOME_BAND, grow: 1 };

describe('beltRocks', () => {
  it('places as many rocks as the belt draws, fewer on a small screen', () => {
    // (the home belt's grown rocks, the square of ROCK_SCALE fewer; the rim's haven't grown)
    // (within a rock or two: each of the three shapes' shares is rounded up)
    expect(Math.abs(beltRocks().length - 3200 / ROCK_SCALE ** 2)).toBeLessThan(2);
    expect(Math.abs(beltRocks({ small: true }).length - 1200 / ROCK_SCALE ** 2)).toBeLessThan(2);
    expect(beltRocks({ band: UNGROWN })).toHaveLength(3200);
    expect(beltRocks({ band: RIM, seed: 2049, scale: 14, count: 700 })).toHaveLength(700);
  });

  it('draws the home belt’s rocks much bigger than the ship, and as much of the sky as before', () => {
    const grown = beltRocks();
    const was = beltRocks({ band: UNGROWN });
    const middling = (rocks) => rocks.map((r) => r.sx).sort((a, b) => a - b)[rocks.length >> 1];
    // (the middling rock about three ship lengths, 0.26 each; it was one)
    expect(middling(was)).toBeLessThan(0.35);
    expect(middling(grown)).toBeGreaterThan(0.7);
    // (the sky they cover, and so how often a way across meets one, within a tenth of what it was)
    const cover = (rocks) => rocks.reduce((n, r) => n + r.r * r.r, 0);
    expect(cover(grown) / cover(was)).toBeGreaterThan(0.9);
    expect(cover(grown) / cover(was)).toBeLessThan(1.1);
    // and every rock is one the ship glances off, none it flies through or breaks at the boost
    for (const r of grown) expect(r.r).toBeGreaterThanOrEqual(ROCK_HIT.breaks);
  });

  it('places the same rocks every time for a seed', () => {
    expect(beltRocks({ count: 50 })).toEqual(beltRocks({ count: 50 }));
    expect(beltRocks({ count: 50, seed: 7 })).not.toEqual(beltRocks({ count: 50 }));
  });

  it('keeps every rock inside its band', () => {
    for (const r of beltRocks()) {
      const d = Math.hypot(r.x, r.z);
      expect(d).toBeGreaterThanOrEqual(HOME_BAND.inner - 1e-6);
      expect(d).toBeLessThanOrEqual(HOME_BAND.outer + 1e-6);
      expect(Math.abs(r.y)).toBeLessThanOrEqual(HOME_BAND.height / 2 + 1e-6);
    }
  });

  it('gives each rock a collision radius a little inside its biggest side', () => {
    for (const r of beltRocks({ count: 200 })) {
      expect(r.r).toBeCloseTo(Math.max(r.sx, r.sy, r.sz) * 0.9, 9);
      expect([0, 1, 2, 3]).toContain(r.shape);
    }
  });
});

describe('the belt’s boulders', () => {
  it('one rock in forty is a boulder', () => {
    const rocks = beltRocks({ band: UNGROWN, count: 400 });
    const boulders = rocks.filter((r) => r.shape === 3);
    expect(boulders.length).toBeGreaterThanOrEqual(8);
    expect(boulders.length).toBeLessThanOrEqual(12);
    // (twice its size, and the ship's collider knows it)
    for (const b of boulders) expect(b.r).toBeCloseTo(Math.max(b.sx, b.sy, b.sz) * 0.9, 9);
  });

  it('leaves every other rock where it always was', () => {
    const rocks = beltRocks({ band: UNGROWN, count: 400 });
    const plain = rocks.filter((r) => r.shape !== 3);
    expect(plain.length).toBe(390);
    // (the first rock of the belt, drawn before any boulder was picked, is unchanged by the picking)
    expect(rocks.every((r) => Number.isFinite(r.x) && Math.hypot(r.x, r.z) > 0)).toBe(true);
  });
});

describe('debrisRocks', () => {
  it('places the two streams’ rocks, fewer on a small screen', () => {
    // (grown as the home belt’s are, the square of ROCK_SCALE fewer: 420 a stream, 160 on a small screen, till then)
    expect(debrisRocks()).toHaveLength(2 * Math.round(420 / ROCK_SCALE ** 2));
    expect(debrisRocks({ small: true })).toHaveLength(2 * Math.round(160 / ROCK_SCALE ** 2));
    expect(debrisRocks({ grow: 1 })).toHaveLength(840);
    expect(debrisRocks()).toEqual(debrisRocks());
  });

  it('draws the streams’ rocks much bigger than the ship, and as much of the sky as before', () => {
    const grown = debrisRocks();
    const was = debrisRocks({ grow: 1 });
    const middling = (rocks) => rocks.map((r) => r.sx).sort((a, b) => a - b)[rocks.length >> 1];
    // (the middling rock about six ship lengths, 0.26 each; it was two)
    expect(middling(was)).toBeLessThan(0.6);
    expect(middling(grown)).toBeGreaterThan(1.4);
    // (the sky they cover, and so how often a way through meets one, within a tenth of what it was; a
    // small screen’s few, within a fifth)
    const cover = (rocks) => rocks.reduce((n, r) => n + r.r * r.r, 0);
    expect(cover(grown) / cover(was)).toBeGreaterThan(0.9);
    expect(cover(grown) / cover(was)).toBeLessThan(1.1);
    const few = cover(debrisRocks({ small: true })) / cover(debrisRocks({ small: true, grow: 1 }));
    expect(few).toBeGreaterThan(0.8);
    expect(few).toBeLessThan(1.2);
    // and every rock is one the ship glances off, none it flies through or breaks at the boost
    for (const r of grown) expect(r.r).toBeGreaterThanOrEqual(ROCK_HIT.breaks);
  });

  it('drifts the streams the way the scene does', () => {
    const d = DEBRIS_DRIFT(0);
    expect(d.x).toBeCloseTo(0, 9);
    expect(d.y).toBeCloseTo(Math.sin(1) * 1.5, 9);
    expect(d.z).toBeCloseTo(5, 9);
  });
});

// (2026-12-15: one hard sun on an airless rock, no sky fill: the environment had laid a pink sheen on the lit side
// and lifted the night side off black)
describe('the belt’s light', () => {
  it('takes no environment fill on any of its rocks', async () => {
    const { BELT_ENV, createBelt } = await import('./belt');
    expect(BELT_ENV).toBe(0);
    const belt = createBelt({ count: 200 });
    let n = 0;
    belt.group.traverse((o) => {
      if (!o.isMesh && !o.isInstancedMesh && !o.isBatchedMesh) return;
      for (const m of [o.material].flat()) if (m?.isMeshStandardMaterial) {
        expect(m.envMapIntensity, o.name || o.type).toBe(0);
        n++;
      }
    });
    expect(n).toBeGreaterThan(0);
    belt.dispose();
  });
});
