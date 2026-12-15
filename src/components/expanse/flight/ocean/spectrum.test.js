import { describe, expect, it } from 'vitest';
import { CASCADES, MODES, RMS, VARIANCE_K, coxMunk, heightAt, lattice, metresOf, oceanModes, shapeModes, swellPhase, varianceTable } from './spectrum';
import { seaState } from './seaState';

const body = { seed: 37.25, g: 9.81, pressure: 1 };
const state = seaState(body, 9);
const energyOf = (m) => { let e = 0; for (let i = 3; i < m.length; i += 4) e += m[i] * m[i]; return e; };

describe('the sea’s spectrum', () => {
  it('is three cascades of 64 waves, each a whole number of cycles across its tile', () => {
    expect(CASCADES.map((c) => c.period)).toEqual([960, 240, 24]);
    for (const c of CASCADES) {
      const m = lattice(c, state);
      expect(m.length).toBe(MODES * 4);
      for (let i = 0; i < m.length; i += 4) {
        expect(Number.isInteger(m[i]) && Number.isInteger(m[i + 1])).toBe(true);
        expect(Math.hypot(m[i], m[i + 1])).toBeGreaterThan(0);
        // (deep water's dispersion: ω² = g k)
        const k = (2 * Math.PI * Math.hypot(m[i], m[i + 1])) / c.period;
        expect(m[i + 2] ** 2).toBeCloseTo(state.g * k, 3);
      }
    }
  });

  it('wraps exactly: the height a tile on is the height here', () => {
    const sea = CASCADES.map((cascade) => ({ cascade, modes: oceanModes(cascade, state), metres: 1 }));
    for (const one of sea) {
      const p = one.cascade.period;
      // (the chop is read turned by a 3-4-5 rotation, so a tile on along its own axes)
      const [dx, dy] = one.cascade.name === 'chop' ? [0.8 * p, -0.6 * p] : [p, 0];
      expect(heightAt([one], 13.7 + dx, -4.2 + dy, 3.3)).toBeCloseTo(heightAt([one], 13.7, -4.2, 3.3), 3);
    }
  });

  it('is the same every time, and another planet’s is its own', () => {
    expect(oceanModes(CASCADES[1], state)).toEqual(oceanModes(CASCADES[1], state));
    expect(lattice(CASCADES[1], seaState({ ...body, seed: 38 }, 9))).not.toEqual(lattice(CASCADES[1], state));
  });

  it('holds each cascade’s energy at its own, whatever the wind', () => {
    for (const wind of [1, 6, 14, 30]) {
      const s = seaState(body, wind);
      for (const c of CASCADES.slice(0, 2)) expect(Math.sqrt(energyOf(oceanModes(c, s)) / 2)).toBeCloseTo(RMS[c.name], 4);
    }
  });

  it('turns to a new wind by moving energy, never a wave: frequencies and bearings stay', () => {
    const base = lattice(CASCADES[1], state);
    const a = shapeModes(base, base.slice(), CASCADES[1], state);
    const b = shapeModes(base, base.slice(), CASCADES[1], { ...state, windHeading: state.windHeading + 2 });
    let moved = 0;
    for (let i = 0; i < a.length; i += 4) {
      expect([b[i], b[i + 1], b[i + 2]]).toEqual([a[i], a[i + 1], a[i + 2]]);
      moved += Math.abs(a[i + 3] - b[i + 3]);
    }
    expect(moved).toBeGreaterThan(0.1);
  });

  it('puts the wind sea’s energy downwind', () => {
    const s = { ...seaState(body, 16), windShare: 1 };
    const m = oceanModes(CASCADES[1], s);
    let down = 0, up = 0;
    for (let i = 0; i < m.length; i += 4) {
      const along = (Math.cos(s.windHeading) * m[i] + Math.sin(s.windHeading) * m[i + 1]) / Math.hypot(m[i], m[i + 1]);
      if (along > 0) down += m[i + 3] ** 2; else up += m[i + 3] ** 2;
    }
    expect(down).toBeGreaterThan(8 * up);
  });

  it('stands about as high as the sea state says: four root mean squares the significant height', () => {
    const s = seaState(body, 12);
    const sea = CASCADES.map((cascade) => ({ cascade, modes: oceanModes(cascade, s), metres: metresOf(cascade, s) }));
    let sum = 0, n = 0;
    for (let x = 0; x < 960; x += 37) for (let y = 0; y < 960; y += 41) { sum += heightAt(sea, x, y, 0) ** 2; n++; }
    const hs = 4 * Math.sqrt(sum / n);
    expect(hs).toBeGreaterThan(0.6 * s.significant);
    expect(hs).toBeLessThan(1.6 * s.significant);
  });

  it('gives a lake no swell and far smaller waves', () => {
    const lake = seaState(body, 9, 0, 0, { fresh: true });
    expect(metresOf(CASCADES[0], lake)).toBe(0);
    expect(metresOf(CASCADES[1], lake)).toBeLessThan(0.2 * metresOf(CASCADES[1], state));
  });

  it('tables the slope variance past each cut-off: all of it at the longest, less and less after, none at the end', () => {
    for (const wind of [3, 9, 20]) {
      const s = seaState(body, wind);
      const sea = CASCADES.map((cascade) => ({ cascade, modes: oceanModes(cascade, s), metres: metresOf(cascade, s) }));
      const t = varianceTable(sea, s.speed);
      expect(t.length).toBe(VARIANCE_K.n);
      for (let j = 1; j < t.length; j++) expect(t[j]).toBeLessThanOrEqual(t[j - 1] + 1e-9);
      expect(t[t.length - 1]).toBeCloseTo(0, 6);
      // (the whole is the measured sea's, or the tiles' own where they carry more)
      expect(t[0]).toBeGreaterThanOrEqual(coxMunk(s.speed) - 1e-6);
      expect(t[0]).toBeLessThan(0.4);
    }
    // (a rougher sea is rougher at every cut-off that still holds waves)
    const at = (wind) => { const s = seaState(body, wind); return varianceTable(CASCADES.map((cascade) => ({ cascade, modes: oceanModes(cascade, s), metres: metresOf(cascade, s) })), s.speed); };
    expect(at(15)[0]).toBeGreaterThan(at(4)[0]);
    expect(coxMunk(8)).toBeCloseTo(0.04396, 5);
  });

  it('carries two long trains past the tiles, their phase wrapped', () => {
    const p = swellPhase(state, 2.5e6, -1.1e6, 9000);
    expect(Math.abs(p[0])).toBeLessThan(2 * Math.PI);
    expect(Math.abs(p[1])).toBeLessThan(2 * Math.PI);
    expect((2 * Math.PI) / Math.hypot(p[2], p[3])).toBeCloseTo(169 * state.fetch, 6);
  });
});
