import { describe, expect, it } from 'vitest';
import { KINDS } from '../galaxy/shared/weather';
import { MOONS } from '../universe/shared/places';
import { budget } from '../../lib/budgets';
import { AIR, COST, WORLDS, forecastOf, hazeOf, layersOf, secondsOf, weatherOf, whenOf } from './air';

const T0 = secondsOf(Date.UTC(2026, 11, 15, 12));
const HOUR = 3600;
// (twelve days, every two hours: long enough for a front to cross and a dust storm to rise and die)
const survey = (id) => Array.from({ length: 144 }, (_, i) => weatherOf(id, T0 + i * 2 * HOUR));
const said = (rows, word) => rows.filter((w) => w.words.some((x) => x.includes(word))).length / rows.length;
const fair = (rows) => rows.filter((w) => !w.words.length).length / rows.length;
const most = (rows, kind) => Math.max(...rows.map((w) => w.layers[kind]));

describe('the weather over the Curve’s ten worlds', () => {
  it('is the Curve’s ten, each with air the forecast can read', () => {
    expect([...WORLDS].sort()).toEqual(MOONS.map((m) => m.id).sort());
    for (const id of WORLDS) {
      const f = forecastOf(id, T0);
      expect(f.regime, id).not.toBe('none');
      expect(f.regime, id).not.toBe('giant');
      expect(Number.isFinite(f.temperature), id).toBe(true);
    }
  });

  it('runs on every world: every number in range, every second of twelve days', () => {
    for (const id of WORLDS) {
      for (const w of survey(id)) {
        for (const [kind, k] of Object.entries(w.layers)) {
          expect(k, `${id} ${kind}`).toBeGreaterThanOrEqual(0);
          expect(k, `${id} ${kind}`).toBeLessThanOrEqual(1);
        }
        expect(w.deck, id).toBeGreaterThanOrEqual(0);
        expect(w.deck, id).toBeLessThanOrEqual(1);
        expect(w.dim, id).toBeGreaterThanOrEqual(0.35);
        expect(w.dim, id).toBeLessThanOrEqual(1);
        expect(w.gust, id).toBeGreaterThanOrEqual(0);
        expect(w.gust, id).toBeLessThanOrEqual(1);
        expect(Number.isFinite(w.haze) && w.haze >= 0, id).toBe(true);
        expect(w.visibility, id).toBeGreaterThan(0);
      }
    }
  });

  it('is one sky for everyone: the same second, the same weather', () => {
    for (const id of WORLDS) expect(JSON.stringify(weatherOf(id, T0 + 777)), id).toBe(JSON.stringify(weatherOf(id, T0 + 777)));
  });

  it('changes: no world’s sky stands still for twelve days', () => {
    for (const id of WORLDS) {
      const rows = survey(id);
      const seen = new Set(rows.map((w) => JSON.stringify([w.words, Object.values(w.layers).map((k) => Math.round(k * 10)), Math.round(w.deck * 10)])));
      expect(seen.size, id).toBeGreaterThan(3);
    }
  });

  it('gives each world its own weather, as its atlas entry has it', () => {
    const rows = Object.fromEntries(WORLDS.map((id) => [id, survey(id)]));
    // Gazorpazorp: dust in the air always, storms of it, and never a drop
    expect(said(rows.gazorpazorp, 'dust')).toBeGreaterThan(0.9);
    expect(AIR.gazorpazorp.wears.rain).toBeUndefined();
    expect(rows.gazorpazorp.every((w) => w.haze > 0.0003)).toBe(true);
    // Bird World: mist off the basin most hours, a warm rain now and then
    expect(said(rows.birdworld, 'mist') + said(rows.birdworld, 'fog')).toBeGreaterThan(0.5);
    expect(most(rows.birdworld, 'rain')).toBeGreaterThan(0.3);
    // Earth C-137 and the Snake Planet: fair most of the time, a shower as a front goes over
    for (const id of ['cronenberg', 'snakeplanet']) {
      expect(fair(rows[id]), id).toBeGreaterThan(0.6);
      expect(most(rows[id], 'rain'), id).toBeGreaterThan(0.3);
      expect(most(rows[id], 'pollen'), id).toBeGreaterThan(0.5);
    }
    // Squanch: fair over its sea, rain at times
    expect(fair(rows.squanch)).toBeGreaterThan(0.5);
    expect(most(rows.squanch, 'rain')).toBeGreaterThan(0.3);
    // Pluto: a trace of air, never rain, frost blown along the ground at times
    expect(forecastOf('pluto', T0).pressure).toBeLessThan(0.05);
    expect(AIR.pluto.wears.rain).toBeUndefined();
    expect(said(rows.pluto, 'snow')).toBeGreaterThan(0.05);
    expect(fair(rows.pluto)).toBeGreaterThan(0.3);
    // Gear World and the Purge Planet: a standing haze, dust at times, no rain
    for (const id of ['gearworld', 'purge']) {
      expect(AIR[id].wears.rain, id).toBeUndefined();
      expect(Math.min(...rows[id].map((w) => w.layers.ash)), id).toBeGreaterThan(0.3);
    }
    // the resort: still air and valley mist, nothing falling
    expect(said(rows.resort, 'mist') + said(rows.resort, 'fog')).toBeGreaterThan(0.4);
    expect(said(rows.resort, 'rain') + said(rows.resort, 'snow')).toBe(0);
    // Nuptia 4: dry and fair
    expect(fair(rows.nuptia)).toBeGreaterThan(0.85);
  });

  it('wears only what the engines draw, in the world’s own colour', () => {
    for (const id of WORLDS) {
      const layers = layersOf(id);
      expect(layers.length, id).toBeGreaterThan(0);
      for (const l of layers) {
        expect(Object.keys(KINDS), `${id} ${l.kind}`).toContain(l.kind);
        expect(l.color, `${id} ${l.kind}`).toMatch(/^#[0-9a-f]{6}$/);
        expect(l.count, `${id} ${l.kind}`).toBeGreaterThan(0);
      }
      expect(Object.keys(weatherOf(id, T0).layers), id).toEqual(layers.map((l) => l.kind));
    }
  });

  it('stays in a frame’s budget: two draws at most and a bounded count of particles, fewer on Low', () => {
    for (const id of WORLDS) {
      const layers = layersOf(id);
      expect(layers.length, id).toBeLessThanOrEqual(COST.draws);
      const full = layers.reduce((n, l) => n + l.count, 0);
      expect(full, id).toBeLessThanOrEqual(COST.particles);
      // (the engines draw 45 % of a layer on the small tier: weather.js's `small`)
      expect(Math.round(full * 0.45), id).toBeLessThanOrEqual(COST.small);
      // (a layer's draws beside the level's whole budget of them: under one in a hundred on Low)
      expect(layers.length / budget('low').calls, id).toBeLessThan(0.01);
    }
  });

  it('turns a visibility into a fog that leaves 2 % of contrast at that range', () => {
    for (const v of [200, 1000, 10000]) expect(1 - Math.exp(-((hazeOf(v) * v) ** 2))).toBeCloseTo(0.98, 3);
    expect(hazeOf(Infinity)).toBe(0);
  });

  it('finds the next second a sky does something, for a picture of it', () => {
    const t = whenOf('snakeplanet', (w) => w.layers.rain > 0.3, T0);
    expect(t).toBeGreaterThanOrEqual(T0);
    expect(weatherOf('snakeplanet', t).layers.rain).toBeGreaterThan(0.3);
    expect(whenOf('gazorpazorp', (w) => w.layers.rain > 0, T0, { within: 86400 })).toBe(null);
  });
});
