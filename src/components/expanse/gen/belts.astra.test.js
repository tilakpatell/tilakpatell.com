// (the switched-on state: Astra's worlds, lib/space/astraWorlds.js, mocked on for this file)
import { vi } from 'vitest';
vi.mock('../../../lib/space/astraWorlds.js', () => ({ ASTRA_WORLDS: true }));

import { describe, expect, it } from 'vitest';
import { BELT, BELT_KINDS, BELT_LEAN, beltOf, gapsOf } from './belts';
import { extentOf } from './extent';
import { PRINTED, digest, plainSector } from './fixtures/fingerprint';
import { revsFor } from './orbits';
import { UNIVERSE } from './seed';
import { makeSector } from './sector';
import { addBodies } from './systems';
import { REGION_KINDS } from '../../../lib/space/regions';

const sectors = PRINTED.slice(0, 8).map(([sx, sz]) => addBodies(makeSector(UNIVERSE, sx, sz)));
const systems = sectors.flatMap((s) => s.systems);
const region = (kind) => ({ kind });

describe('a system’s belt', () => {
  it('is the system’s own, the same every time, and touches nothing the system had', () => {
    const before = sectors.map((s) => digest(plainSector(s)));
    const a = systems.map((s) => beltOf(s));
    expect(systems.map((s) => beltOf(s))).toEqual(a);
    expect(sectors.map((s) => digest(plainSector(s)))).toEqual(before);
    expect(a.filter(Boolean).length).toBeGreaterThan(systems.length * 0.35);
    expect(a.filter(Boolean).length).toBeLessThan(systems.length * 0.65);
    expect(beltOf({ seed: systems[0].seed, star: systems[0].star, planets: systems[0].planets })).toEqual(a[0]);
  });
  it('lies in a gap of the planets, clear of each one’s whole reach, or out past them all', () => {
    let between = 0;
    let past = 0;
    for (const s of systems) {
      const b = beltOf(s);
      if (!b) continue;
      expect(b.outer).toBeGreaterThan(b.inner);
      expect(b.mid).toBeCloseTo((b.inner + b.outer) / 2, 9);
      expect(b.revs).toBe(revsFor(b.mid));
      expect(b.thick).toBeGreaterThanOrEqual(BELT.thick[0]);
      expect(b.thick).toBeLessThanOrEqual(BELT.thick[1]);
      expect(Number.isInteger(b.seed)).toBe(true);
      expect(b.inner).toBeGreaterThan(s.star.size * 3);
      for (const p of s.planets) {
        // (no planet's reach, its moons' and rings' with it, comes within the clear margin of the belt: a
        // ship parked at the system, 56 past a planet's band, is inside that margin and out of the rocks)
        const lo = p.orbit - extentOf(p);
        const hi = p.orbit + extentOf(p);
        expect(hi <= b.inner - BELT.clear + 1e-6 || lo >= b.outer + BELT.clear - 1e-6, `${s.id} ${p.id}`).toBe(true);
      }
      if (s.planets.some((p) => p.orbit > b.outer)) between++;
      else past++;
    }
    // (planets stand a whole reach and 40 to 400 clear of each other, so most belts have room between two; a
    // system of planets close set has its belt out past them all. Rewritten 2026-12-15: the planets are Astra's,
    // three to nine a system where the old law made one to seven, so a belt out past them all is rare now)
    expect(between).toBeGreaterThan(20);
    expect(past).toBeGreaterThan(0);
  });
  it('lists a system’s gaps widest first, each wide enough for a belt', () => {
    for (const s of systems.slice(0, 200)) {
      const g = gapsOf(s);
      for (let i = 0; i < g.length; i++) {
        expect(g[i].outer - g[i].inner).toBeGreaterThanOrEqual(BELT.least);
        if (i) expect(g[i].outer - g[i].inner).toBeLessThanOrEqual(g[i - 1].outer - g[i - 1].inner);
      }
    }
  });
});

describe('a region’s lean', () => {
  const share = (kind) => systems.filter((s) => beltOf(s, region(kind))).length / systems.length;
  const mostly = (kind) => {
    const made = systems.map((s) => beltOf(s, region(kind))).filter(Boolean);
    return made.filter((b) => b.kind === BELT_LEAN[kind].kind).length / made.length;
  };
  it('has a lean for every kind of region, each of a kind of belt that exists', () => {
    for (const k of REGION_KINDS) {
      expect(BELT_LEAN[k.id], k.id).toBeTruthy();
      expect(BELT_KINDS[BELT_LEAN[k.id].kind], k.id).toBeTruthy();
    }
  });
  it('differs at a glance: the Quiet has few belts, a nursery and the Rime many, each of its own stuff', () => {
    expect(share('deep')).toBeLessThan(0.25);
    expect(share('cradle')).toBeGreaterThan(0.7);
    expect(share('ice')).toBeGreaterThan(0.7);
    expect(share('ice')).toBeGreaterThan(share('reef') * 1.3);
    expect(mostly('ice')).toBeGreaterThan(0.7);
    expect(mostly('grave')).toBeGreaterThan(0.7);
    // (the Rime's are ice and a forge's are ore: no two leaning kinds of region share a colour with the Rime)
    expect(BELT_KINDS.ice.colours).not.toEqual(BELT_KINDS.ore.colours);
    expect(BELT_KINDS.dust.dust).toBeGreaterThan(BELT_KINDS.wreck.dust * 2);
  });
  it('keeps or drops a system’s belt, never reshuffles it: what a region keeps is where the Core’s would be', () => {
    for (const s of systems.slice(0, 300)) {
      const plain = beltOf(s);
      const reef = beltOf(s, region('reef'));
      expect(reef?.seed).toBe(plain?.seed);
      const deep = beltOf(s, region('deep'));
      if (deep) expect(deep.seed).toBe(plain.seed);
    }
  });
});
