import { describe, expect, it } from 'vitest';
import { CLIMATE_SPHERE, SHORE, SLOPE_STEP, shoreOf, sphereField } from './sphereField';
import { CHARACTERS } from './characters';
import { chartedAt, generatedSpecOf } from './generated';
import { weightsAt } from './biomes';
import { angleBetween, chartOf, dirOfLatLon, dirOfUv } from './sphere';
import { randomDirs, randomSystems, roundSpec } from './fixtures/generated';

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
      const { h, w, warm, moist } = f.groundAt(d);
      expect(h).toBe(f.heightAt(d));
      expect([warm, moist]).toEqual(f.climateAt(d));
      const coarse = f.groundAt(d, 512);
      expect([coarse.warm, coarse.moist]).toEqual([warm, moist]);
      expect(w).toEqual(weightsAt(spec.biomes, ...f.climateAt(d)));
    }
  });

  it('replaces the surveyed continents with Astra geography while keeping pads, climate and charts', () => {
    const spec = roundSpec({ type: 'forest', kind: 'continents' });
    const profiled = { ...spec, astra: { seed: 81.375, k: 1, gravity: 9.8 } };
    const base = sphereField(spec), f = sphereField(profiled);
    const copy = sphereField(JSON.parse(JSON.stringify({ ...profiled, round: { ...spec.round, at: [0, 1, 0] } })));
    const pad = spec.pois[0].dir;
    expect(f.heightAt(pad)).toBe(base.heightAt(pad));
    expect(f.groundAt(chartOf(pad, spec.round.radius).toDir(90, 0))).toMatchObject({ h: base.heightAt(pad), rock: 0, sed: 0 });
    let raised = 0, cut = 0, water = 0, changedShore = 0, worstStep = 0;
    for (const d of randomDirs(1500, 92)) {
      const g = f.groundAt(d), old = base.heightAt(d);
      expect(g.h).toBe(f.heightAt(d));
      expect(g.h).toBe(copy.heightAt(d));
      expect([g.warm, g.moist]).toEqual(base.climateAt(d));
      if (g.h < 0) water++;
      if ((old < 0) !== (g.h < 0)) changedShore++;
      if (g.h > old + 30) raised++;
      if (g.h < old - 10) cut++;
      worstStep = Math.max(worstStep, Math.abs(f.heightAt(chartOf(d, spec.round.radius).toDir(4, 0)) - g.h));
    }
    expect(Math.abs(water / 1500 - spec.character.sea)).toBeLessThan(0.09);
    expect(changedShore).toBeGreaterThan(250);
    expect(raised).toBeGreaterThan(20);
    expect(cut).toBeGreaterThan(10);
    expect(worstStep).toBeLessThan(60);
    expect(f.sample(pad).h).toBe(base.heightAt(pad));
  });

  it('is colder at the poles than at the equator, on the whole', () => {
    const f = sphereField(roundSpec({ type: 'forest', kind: 'continents' }));
    const mean = (lat) => Array.from({ length: 72 }, (_, k) => f.climateAt(dirOfLatLon(lat, k * 5))[0]).reduce((a, b) => a + b) / 72;
    expect(mean(0)).toBeGreaterThan(mean(80) + 0.2);
  });

  it('holds the original dry landing heights and the survey on both sides of each pad edge', () => {
    const rows = randomSystems(26, 84).flat().filter((r) => TYPES.includes(r.type));
    let places = 0;
    for (const row of rows) {
      const spec = generatedSpecOf(row, row.type);
      const field = sphereField(spec), survey = sphereField({ ...spec, astra: undefined });
      for (const p of spec.pois) {
        places++;
        const chart = chartOf(p.dir, spec.round.radius);
        expect(field.sample(p.dir).slope).toBe(0);
        for (const x of [0, p.r, p.r + p.edge - 1]) {
          const d = chart.toDir(x, 0);
          expect(field.groundAt(d)).toEqual(survey.groundAt(d));
        }
        if (spec.water) expect(field.heightAt(p.dir)).toBeGreaterThan(spec.water.level + 3);
      }
    }
    expect(places).toBeGreaterThan(10);
  });

  it('keeps the original landing even when a world has no named places and the chart moves', () => {
    const rows = randomSystems(105, 84).flat().filter((r) => r.type === 'ocean');
    let checked = 0;
    for (const row of rows) {
      const s = generatedSpecOf(row, row.type);
      if (s.pois.length) continue;
      const d = s.round.at, survey = sphereField({ ...s, astra: undefined });
      const moved = sphereField(chartedAt(s, [0, 1, 0]));
      expect(moved.heightAt(d)).toBe(survey.heightAt(d));
      expect(moved.heightAt(d)).toBe(sphereField(s).heightAt(d));
      expect(sphereField({ ...s, buildable: true }).groundAt(d)).toEqual(survey.groundAt(d));
      expect(moved.heightAt(d)).toBeGreaterThan(s.water.level + 3);
      checked++;
    }
    expect(checked).toBeGreaterThan(0);
  });

  it.each(CHARACTERS)('bounds the new %s terrain, including close approaches and the map seam', (kind) => {
    const spec = { ...roundSpec({ type: 'rock', kind, radius: 15000 }), astra: { seed: 23.75, k: 0, gravity: 4 } };
    const f = sphereField(spec);
    let maxStep = 0, bad = 0;
    for (const d of randomDirs(800, 15)) {
      const g = f.groundAt(d);
      if (!(g.h >= -200 && g.h <= 1150 && g.rock >= 0 && g.rock <= 1 && g.sed >= 0 && g.sed <= 1)) bad++;
      maxStep = Math.max(maxStep, Math.abs(f.heightAt(chartOf(d, 15000).toDir(4, 0)) - g.h));
    }
    expect(bad).toBe(0);
    expect(maxStep).toBeLessThan(60);
    for (let i = 0; i <= 40; i++) {
      expect(f.heightAt(dirOfUv(0, i / 40))).toBeCloseTo(f.heightAt(dirOfUv(1, i / 40)), 7);
    }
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
