import { describe, expect, it } from 'vitest';
import { CLIMATE_SPHERE, SHORE, SLOPE_STEP, shoreOf, sphereField } from './sphereField';
import { CHARACTERS } from './characters';
import { weightsAt } from './biomes';
import { angleBetween, chartOf, dirOfLatLon, dirOfUv } from './sphere';
import { randomDirs, roundSpec } from './fixtures/generated';

const TYPES = ['rock', 'ice', 'desert', 'forest', 'lava', 'ocean'];

describe('sphereField', () => {
  it.each(TYPES.flatMap((type, i) => [[type, CHARACTERS[i]], [type, CHARACTERS[i + 2]]]))('%s, %s: finite, within −200…1200, never more than 60 m in 4 m', (type, kind) => {
    const spec = roundSpec({ type, kind });
    const f = sphereField(spec);
    for (const [i, d] of randomDirs(800, 5).entries()) {
      const h = f.heightAt(d);
      expect(h).toBeGreaterThanOrEqual(-200);
      expect(h).toBeLessThanOrEqual(1200);
      if (angleBetween(d, spec.pois[0].dir) * spec.round.radius < 240) continue;
      const n = chartOf(d, spec.round.radius).toDir(Math.cos(i) * 4, Math.sin(i) * 4);
      expect(Math.abs(f.heightAt(n) - h)).toBeLessThanOrEqual(60);
    }
  });

  it('has no seam where the map wraps nor at the poles', () => {
    const f = sphereField(roundSpec({ type: 'ice', kind: 'ridges' }));
    for (let i = 1; i < 200; i++) {
      const v = i / 200;
      expect(Math.abs(f.heightAt(dirOfUv(1 - 1e-9, v)) - f.heightAt(dirOfUv(1e-9, v)))).toBeLessThan(0.01);
    }
    for (const pole of [0, 1]) {
      const hs = Array.from({ length: 36 }, (_, k) => f.heightAt(dirOfUv(k / 36, pole === 0 ? 1e-6 : 1 - 1e-6)));
      expect(Math.max(...hs) - Math.min(...hs)).toBeLessThan(1);
    }
  });

  it('holds a POI flat at the land’s own height there', () => {
    const spec = roundSpec();
    const f = sphereField(spec);
    const at = spec.pois[0].dir;
    const level = f.heightAt(at);
    expect(f.heightAt(chartOf(at, spec.round.radius).toDir(110, 0))).toBeCloseTo(level, 6);
  });

  it('samples what it answers: sample(dir).h is heightAt(dir), its slope 0…1, its biome biomeAt(dir)', () => {
    const f = sphereField(roundSpec({ type: 'desert', kind: 'mesas' }));
    for (const d of randomDirs(50, 8)) {
      const s = f.sample(d);
      expect(s.h).toBe(f.heightAt(d));
      expect(s.slope).toBeGreaterThanOrEqual(0);
      expect(s.slope).toBeLessThan(1);
      expect(s.biome).toBe(f.biomeAt(d));
    }
    expect(SLOPE_STEP).toBe(32);
    expect(CLIMATE_SPHERE.frequency).toBe(1.6);
  });

  it('answers a height with the biomes’ weights it was made with: groundAt(dir) is heightAt(dir) and the weights of climateAt(dir)', () => {
    const spec = roundSpec({ type: 'forest', kind: 'continents' });
    const f = sphereField(spec);
    for (const d of [...randomDirs(80, 12), spec.pois[0].dir]) {
      const { h, w } = f.groundAt(d);
      expect(h).toBe(f.heightAt(d));
      expect(w).toEqual(weightsAt(spec.biomes, ...f.climateAt(d)));
    }
  });

  it('is colder at the poles than at the equator, on the whole', () => {
    const f = sphereField(roundSpec({ type: 'forest', kind: 'continents' }));
    const mean = (lat) => Array.from({ length: 72 }, (_, k) => f.climateAt(dirOfLatLon(lat, k * 5))[0]).reduce((a, b) => a + b) / 72;
    expect(mean(0)).toBeGreaterThan(mean(80) + 0.2);
  });

  it('lays a shore at a third of the land’s slope: shoreOf rises with the land and is the land’s own from SHORE out', () => {
    expect(shoreOf(0)).toBe(0);
    expect(shoreOf(SHORE)).toBe(SHORE);
    expect(shoreOf(-SHORE)).toBe(-SHORE);
    expect(shoreOf(SHORE + 50)).toBe(SHORE + 50);
    expect(shoreOf(1) / 1).toBeCloseTo(0.3, 1);
    for (let d = -SHORE - 5; d < SHORE + 5; d += 0.5) expect(shoreOf(d + 0.5)).toBeGreaterThan(shoreOf(d));
  });

  it('answers the land’s marks with its height, and none on a place’s levelled ground', () => {
    const spec = roundSpec({ type: 'rock', kind: 'mesas' });
    const f = sphereField(spec);
    let rocky = 0;
    for (const d of randomDirs(3000, 17)) {
      const g = f.groundAt(d);
      expect(g.h).toBe(f.heightAt(d));
      expect(g.rock).toBeGreaterThanOrEqual(0);
      expect(g.rock).toBeLessThanOrEqual(1);
      if (g.rock > 0.5) rocky++;
    }
    expect(rocky).toBeGreaterThan(10);
    const at = f.groundAt(spec.pois[0].dir);
    expect(at.rock).toBe(0);
    expect(at.sed).toBe(0);
    const s = f.sample(spec.pois[0].dir);
    expect([s.rock, s.sed]).toEqual([0, 0]);
  });

  it('keeps a mark for a fine sampler and drops it for a coarse one, the height the same either way', () => {
    const spec = roundSpec({ type: 'rock', kind: 'mesas' });
    const f = sphereField(spec);
    let marked = 0;
    for (const d of randomDirs(2000, 19)) {
      const fine = f.groundAt(d, 8), far = f.groundAt(d, 512), own = f.groundAt(d);
      expect(fine).toEqual(own);
      expect(far.h).toBe(own.h);
      expect(far.w).toEqual(own.w);
      expect([far.rock, far.sed]).toEqual([0, 0]);
      if (own.rock > 0) marked++;
    }
    expect(marked).toBeGreaterThan(20);
  });
});
