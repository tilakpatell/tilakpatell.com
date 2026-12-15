import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { PC, all, catalogs, milky } from '../../astra/catalog.js';
import { lookup } from '../../astra/expedition.js';
import { FIELD_PC, MOST_PC, cellAt, cellStars, galaxyAt, madeGalaxy, starsNear } from './starsNear';
import { cellGalaxies } from './galaxyLattice';

// Astra's own catalogue, as the explorer bundles it (gzip under another name)
beforeAll(async () => {
  const real = globalThis.fetch;
  globalThis.fetch = async (url) => new Response(readFileSync(url));
  try {
    await catalogs(Object.fromEntries(['hyg', 'exoplanets', 'galaxies', 'quasars'].map((f) => [f, `public/astra/explorer/assets/${f}.bin`])));
  } finally {
    globalThis.fetch = real;
  }
});

const pcOf = (v) => [v.x / PC, v.y / PC, v.z / PC];

describe('what is near a point, by Astra', () => {
  it('puts the Sun in the Milky Way and finds its real neighbours, nearest first, each an address Astra opens', () => {
    expect(galaxyAt([0, 0, 0])).toBe(milky);
    const near = starsNear([0, 0, 0], 5);
    expect(near.length).toBeGreaterThan(5);
    expect(near.map((s) => s.dist)).toEqual([...near.map((s) => s.dist)].sort((a, b) => a - b));
    const names = near.filter((s) => s.kind === 'catalogue').map((s) => s.name);
    expect(names.some((n) => /Proxima|Rigil|Alpha Cen|Barnard|Sirius/i.test(n))).toBe(true);
    for (const s of near) {
      expect(lookup(s.address), s.address).toBeTruthy();
      expect(s.dist).toBeLessThanOrEqual(5);
    }
  });

  it('holds every catalogue star of a sphere: the cell index against a whole read of the catalogue', () => {
    const at = [12, -30, 25];
    const r = 60;
    const want = [...all.values()].filter((o) => o.k === 7 && o.pos && /^[ht]/.test(o.id) && Math.hypot(...pcOf(o.pos).map((v, i) => v - at[i])) <= r).map((o) => o.id).sort();
    const got = starsNear(at, r).filter((s) => s.kind === 'catalogue').map((s) => s.address).sort();
    expect(got).toEqual(want);
    expect(want.length).toBeGreaterThan(100);
  });

  it('lays Astra’s field stars, 40 parsecs a cell, the same every call, each its own s1 address', () => {
    const at = [300, 40, -200];
    const field = starsNear(at, 30).filter((s) => s.kind === 'field');
    expect(field.length).toBeGreaterThan(10);
    for (const s of field) {
      expect(s.address).toMatch(/^s1:mw:-?\d+:-?\d+:-?\d+:\d+$/);
      expect(pcOf(lookup(s.address).pos)).toEqual(s.pos);
    }
    expect(starsNear(at, 30).map((s) => s.address)).toEqual(starsNear(at, 30).map((s) => s.address));
    expect(FIELD_PC).toBe(40);
    expect(() => starsNear(at, MOST_PC + 1)).toThrow();
  });

  it('puts a made galaxy into Astra, so its numbered systems and field stars open as the Milky Way’s do', () => {
    const g = cellGalaxies([300, -40, 120])[0];
    const id = g.id;
    const o = madeGalaxy(id);
    expect(o).toMatchObject({ id, gal: true, made: true });
    expect(all.get(id)).toBe(o);
    expect(galaxyAt(g.pos)).toBe(o);
    const system = lookup(`u1:${id}:7`);
    expect(system?.planets?.length).toBeGreaterThanOrEqual(3);
    expect(system.planets.length).toBeLessThanOrEqual(9);
    expect(lookup(system.planets[0].id)).toBe(system.planets[0]);
    // its own field stars, round its middle
    const stars = starsNear(g.pos, 20).filter((s) => s.kind === 'field');
    expect(stars.length).toBeGreaterThan(0);
    expect(stars[0].address.startsWith(`s1:${id}:`)).toBe(true);
    // and between galaxies, none
    expect(galaxyAt([g.pos[0] + 4e6, g.pos[1], g.pos[2]])?.id ?? null).not.toBe(id);
    expect(madeGalaxy('g1.0.0.0.999999')).toBeNull();
  });

  it('names the map’s sector as the 40-parsec cell an s1 address does, and holds every star in it, the same every call', () => {
    const at = [3, -2, 1];
    const c = cellAt(at);
    expect(c.key).toMatch(/^s1:mw:-?\d+:-?\d+:-?\d+$/);
    expect(c.lo.every((v, i) => v <= at[i] && at[i] < c.hi[i])).toBe(true);
    const stars = cellStars(c.key);
    expect(stars).toEqual(cellStars(c.key));
    // the Sun's own neighbours are among them, and every star in it is inside it
    const near = starsNear(at, 4).filter((s) => s.pos.every((v, i) => v >= c.lo[i] && v < c.hi[i]));
    expect(stars.map((s) => s.address)).toEqual(expect.arrayContaining(near.map((s) => s.address)));
    for (const s of stars) expect(s.pos.every((v, i) => v >= c.lo[i] && v < c.hi[i]), s.address).toBe(true);
    // a field star's address is its cell's key and an index
    for (const s of stars.filter((x) => x.kind === 'field')) expect(s.address.startsWith(c.key + ':')).toBe(true);
    for (const k of ['s1:mw:0:0', 'E:1,2', 's1:nowhere:0:0:0', null]) expect(cellStars(k)).toEqual([]);
    // at a made galaxy's middle the cell is that galaxy's, with its own field stars in it
    const g = cellGalaxies([-210, 77, 5])[0];
    const there = cellAt(g.pos);
    expect(there.key.startsWith(`s1:${g.id}:`)).toBe(true);
    expect(cellStars(there.key).length).toBeGreaterThan(0);
  });
});
