import { describe, expect, it } from 'vitest';
import { extentOf } from './extent';
import { orbitAt } from './orbits';
import { UNIVERSE, universeOf } from './seed';
import { fullSector } from './space';
import { COMPANIONS, companionAt, companionsOf, companionsReach } from './companions';

const len = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const sectors = [[1, 0, 0], [2, 0, 0], [-3, 0, 1], [1, 1, 0], [5, 0, 5]].map(([x, y, z]) => fullSector(UNIVERSE, x, y, z, { things: false }));
const systems = sectors.flatMap((s) => s.systems);

describe('binary and trinary systems', () => {
  it('gives about three systems in ten a companion, and one in twelve or so two', () => {
    // (as drawn, COMPANIONS.one and .two: since 2026-12-08 a system's first planet goes round four to six of its star's sizes
    // out, where it went round three, and nearly every companion drawn has room inside it; before, one system in five had
    // one and one in twenty-odd two)
    const n = (k) => systems.filter((s) => companionsOf(s).length === k).length / systems.length;
    expect(n(1)).toBeGreaterThanOrEqual(0.22);
    expect(n(1)).toBeLessThanOrEqual(0.33);
    expect(n(2)).toBeGreaterThanOrEqual(0.05);
    expect(n(2)).toBeLessThanOrEqual(0.11);
  });
  it('never makes one a blue giant, or more than 0.3 of its star', () => {
    for (const s of systems)
      for (const c of companionsOf(s)) {
        expect(['O', 'B']).not.toContain(c.class);
        expect(c.size).toBeLessThanOrEqual(0.3 * s.star.size + 1e-9);
      }
  });
  it('keeps each clear of its star, every planet’s whole extent and its sibling, at every time', () => {
    const g = COMPANIONS.gap - 1e-6;
    for (const s of systems) {
      const cs = companionsOf(s);
      if (!cs.length) continue;
      for (const t of [0, 1e3, 1.7e9]) {
        const at = cs.map((c) => companionAt(c, s, t));
        cs.forEach((c, i) => {
          expect(len(at[i], s.at) - c.size - s.star.size).toBeGreaterThanOrEqual(g);
          for (const p of s.planets) expect(len(at[i], orbitAt(p, t)) - c.size - extentOf(p)).toBeGreaterThanOrEqual(g);
        });
        if (cs.length === 2) expect(len(at[0], at[1]) - cs[0].size - cs[1].size).toBeGreaterThan(0);
      }
    }
  });
  it('goes round its star the way the planets do: anticlockwise from above', () => {
    const about = (r, v) => r[2] * v[0] - r[0] * v[2];
    const less = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
    let seen = 0;
    for (const s of systems)
      for (const c of companionsOf(s))
        for (const t of [0, 1.7e9]) {
          const [a, b] = [less(companionAt(c, s, t), s.at), less(companionAt(c, s, t + 1), s.at)];
          expect(about(a, less(b, a))).toBeGreaterThan(0);
          seen++;
        }
    expect(seen).toBeGreaterThan(20);
  });
  it('bounds how far any companion reaches from the planets’ orbits and radii alone, never their moons', () => {
    for (const s of systems) {
      const cs = companionsOf(s);
      for (const k of [1, 1.3]) {
        const most = companionsReach(s, k);
        for (const c of cs) expect(c.orbit + k * c.size, s.id).toBeLessThanOrEqual(most + 1e-9);
      }
      if (!cs.length) continue;
      // (a planet whose moons were never made, as a sector off the worker is: reading them throws)
      const bare = { ...s, planets: s.planets.map((p) => Object.defineProperty({ ...p }, 'moonList', { get: () => { throw new Error('moons made'); } })) };
      expect(companionsReach(bare, 1.3)).toBe(companionsReach(s, 1.3));
    }
    expect(systems.filter((s) => companionsReach(s) === 0).every((s) => companionsOf(s).length === 0)).toBe(true);
  });
  it('keeps only whether a system draws companions: the reach is worked out from the planets each time', () => {
    const s = systems.find((x) => companionsReach(x) > 0);
    const first = companionsReach(s, 1.3);
    expect(companionsReach(s, 1.3)).toBe(first);
    // (the same seed with its first planet drawn in: the reach follows the planets, not a kept number)
    const nearer = { ...s, planets: s.planets.map((p, i) => (i === 0 ? { ...p, orbit: p.orbit - 1 } : p)) };
    expect(companionsReach(nearer, 1.3)).toBeCloseTo(first - 1, 9);
  });
  it('keys each system by its seed, never its id: a pocket universe’s systems are their own', () => {
    const marble = fullSector(universeOf('marble'), 1, 0, 0, { things: false });
    const shared = sectors[0];
    for (let i = 0; i < 64; i++) companionsOf(shared.systems[i]);
    for (let i = 0; i < 64; i++) {
      const m = marble.systems[i];
      expect(companionsOf(m)).toEqual(companionsOf({ ...m, id: `fresh:${i}`, seed: m.seed }));
    }
  });
});
