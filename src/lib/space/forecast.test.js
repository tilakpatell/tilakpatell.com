import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import { lookup } from '../../astra/expedition.js';
import { climateAt } from '../../astra/climate.js';
import { forecastAt, strikesBetween, windAt, regimeOf } from './forecast.js';

const T0 = 9633 * 86400;
const fib = (i, n) => {
  const y = 1 - (2 * (i + 0.5)) / n,
    r = Math.sqrt(1 - y * y),
    a = i * 2.399963;
  return [r * Math.cos(a), y, r * Math.sin(a)];
};
const climate = (o, d, t) => climateAt({ obj: o, eye: new Vector3(...d), dayNumber: t / 86400 });
const survey = (id, n = 240, step = 7 * 3600) => {
  const o = lookup(id);
  return Array.from({ length: n }, (_, i) => {
    const d = fib(i, n),
      t = T0 + i * step;
    return { o, d, t, c: climate(o, d, t), f: forecastAt(o, d, t, climate(o, d, t)) };
  });
};
const has = (rows, word) => rows.some((r) => r.f.conditions.some((w) => w.includes(word)));

describe('the forecast on Astra’s worlds', () => {
  it('sorts worlds into their weather by kind and air', () => {
    expect(regimeOf(lookup('u1:mw:0:2'))).toBe('wet');
    expect(regimeOf(lookup('u1:mw:0:0'))).toBe('lava');
    expect(regimeOf(lookup('u1:mw:0:1'))).toBe('dry');
    expect(regimeOf(lookup('u1:mw:0:3'))).toBe('giant');
    expect(regimeOf(lookup('u1:mw:3:3'))).toBe('veiled');
    expect(regimeOf(lookup('u1:mw:1:5'))).toBe('icy');
    expect(regimeOf(lookup('u1:mw:3:1'))).toBe('none');
  });

  it('is the same sky for every client: a pure function of address, place and second', () => {
    const o = lookup('u1:mw:0:2');
    const d = fib(17, 64),
      t = T0 + 4321;
    const a = forecastAt(o, d, t, climate(o, d, t));
    const b = forecastAt(lookup('u1:mw:0:2'), { x: d[0], y: d[1], z: d[2] }, t, climate(o, d, t));
    expect(JSON.stringify(b)).toBe(JSON.stringify(a));
  });

  it('gives an airless world nothing at all', () => {
    const o = lookup('u1:mw:3:1');
    const f = forecastAt(o, [1, 0, 0], T0, climate(o, [1, 0, 0], T0));
    expect(f.regime).toBe('none');
    expect(f.visibility).toBe(Infinity);
    expect(f.conditions).toEqual([]);
  });

  it('rains, snows and thunders on a temperate wet world, and is mostly not raining', () => {
    const rows = survey('u1:mw:0:2');
    expect(has(rows, 'rain')).toBe(true);
    expect(has(rows, 'snow')).toBe(true);
    expect(has(rows, 'thunderstorm')).toBe(true);
    const wet = rows.filter((r) => r.f.precip.rate > 0).length / rows.length;
    expect(wet).toBeGreaterThan(0.05);
    expect(wet).toBeLessThan(0.5);
    for (const r of rows) {
      const p = r.f.precip;
      if (p.rate > 0) expect(p.rain + p.snow + p.sleet + p.freezing + p.hail).toBeCloseTo(1, 5);
      if (p.snow > 0.9 && p.rate > 0) expect(r.f.temperature).toBeLessThan(3);
      if (p.rain > 0.9 && p.rate > 0) expect(r.f.temperature).toBeGreaterThan(0);
      expect(r.f.visibility).toBeGreaterThan(0);
    }
  });

  it('raises dust on dry worlds and ash and volcanic lightning on a lava world', () => {
    expect(has(survey('u1:mw:0:1'), 'dust')).toBe(true);
    const lava = survey('u1:mw:0:0', 400);
    expect(has(lava, 'ash fall')).toBe(true);
    expect(has(lava, 'volcanic lightning')).toBe(true);
  });

  it('blows blizzards on icy ground', () => {
    expect(has(survey('u1:mw:0:2', 400), 'blizzard')).toBe(true);
    const blizzards = survey('u1:mw:0:2', 400).filter((r) => r.f.conditions.includes('blizzard'));
    for (const r of blizzards) {
      expect(r.f.wind.speed).toBeGreaterThanOrEqual(15.6);
      expect(r.f.visibility).toBeLessThan(400);
    }
  });

  it('keeps a veiled world overcast, near calm at the ground, racing at its cloud tops', () => {
    const o = lookup('u1:mw:3:3');
    const c = climate(o, [1, 0, 0], T0);
    const low = forecastAt(o, [1, 0, 0], T0, c);
    expect(low.cover).toBe(1);
    expect(low.wind.speed).toBeLessThan(2);
    expect(forecastAt(o, [1, 0, 0], T0, c, { altitude: 65e3 }).wind.speed).toBeGreaterThan(80);
  });

  it('thins the air and cools it with height', () => {
    const o = lookup('u1:mw:0:2');
    const d = fib(30, 64);
    const c = climate(o, d, T0);
    const g = forecastAt(o, d, T0, c);
    const h = forecastAt(o, d, T0, c, { altitude: 3000 });
    expect(h.temperature).toBeLessThan(g.temperature - 15);
    expect(h.density).toBeLessThan(g.density);
  });

  it('strikes the same lightning for everyone, in the storm, at about its rate', () => {
    const rate = (r) => r.f.storms.filter((s) => s.flashRate > 0 && s.distance < 30e3).reduce((m, s) => m + s.flashRate, 0);
    const rows = survey('u1:mw:0:2', 400).sort((a, b) => rate(b) - rate(a));
    const { o, d, t, c, f } = rows[0];
    expect(rate(rows[0])).toBeGreaterThan(1);
    const a = strikesBetween(o, d, t, t + 300, c);
    expect(strikesBetween(o, d, t, t + 300, c)).toEqual(a);
    expect(a.length).toBeGreaterThan(0);
    expect(a.length).toBeLessThan(rate(rows[0]) * 5 * 3 + 10);
    expect(f.lightning).toBeGreaterThan(0);
    for (const s of a) {
      expect(s.t).toBeGreaterThanOrEqual(t);
      expect(s.t).toBeLessThan(t + 300);
      if (s.kind === 'cloud to ground') expect(s.current).toBeGreaterThan(0);
    }
  });

  it('gusts round the mean, deterministically, and no faster than the storm allows', () => {
    const rows = survey('u1:mw:0:2', 64);
    const { o, d, t, c, f } = rows.find((r) => r.f.wind.speed > 3);
    const a = windAt(o, d, t, c);
    expect(windAt(o, d, t, c)).toEqual(a);
    let peak = 0,
      sum = 0;
    for (let s = 0; s < 600; s += 0.5) {
      const w = windAt(o, d, t + s, c, { forecast: f });
      peak = Math.max(peak, w.speed);
      sum += w.speed;
    }
    expect(sum / 1200).toBeGreaterThan(f.wind.speed * 0.7);
    expect(sum / 1200).toBeLessThan(f.wind.speed * 1.3);
    expect(peak).toBeLessThan(f.wind.speed * 2.5 + 2);
  });

  it('answers a giant with no surface weather yet (its decks are their own step)', () => {
    const o = lookup('u1:mw:0:3');
    expect(forecastAt(o, [1, 0, 0], T0, climate(o, [1, 0, 0], T0)).regime).toBe('giant');
  });
});
