import { describe, expect, it } from 'vitest';
import { lookup } from '../../../astra/expedition.js';
import { GENTLE, heightOn } from './hosted.js';
import { chartOf } from './sphere.js';
import { NAMED_ASTRA, namedRow } from './namedAstra.js';
import { namedAddress, namedAstraSpecOf, namedWorldOf } from './namedSpec.js';
import { TERRAIN_VERSION, groundVersionOf, planetSpecOf } from './planetSpec.js';
import { WORLDS } from './planetTables.js';

const tableRow = (id) => WORLDS.find((w) => w.id === id);

describe('the named worlds’ table', () => {
  it('names only worlds the site has, each once, each on a real Astra world, with its switch and its ground', () => {
    expect(new Set(NAMED_ASTRA.map((r) => r.id)).size).toBe(NAMED_ASTRA.length);
    for (const r of NAMED_ASTRA) {
      expect(tableRow(r.id), r.id).toBeTruthy();
      expect(typeof r.on, r.id).toBe('boolean');
      expect(Number.isInteger(r.ground) && r.ground >= 1, r.id).toBe(true);
      const base = lookup(r.base);
      expect(base && base.k !== 7, `${r.id}: ${r.base} is a planet or a moon`).toBe(true);
      expect(Math.abs(r.spot.lat) <= 90 && Math.abs(r.spot.lon) <= 180, r.id).toBe(true);
      expect(r.astra.r, r.id).toBeGreaterThan(200);
      // (a world that still needs something of Astra stays off)
      if (r.needs.length) expect(r.on, `${r.id} needs ${r.needs[0]}`).toBe(false);
    }
    expect(namedRow('tatooine')?.base).toBe('u1:mw:3360:6');
    expect(namedRow('nowhere')).toBeNull();
  });
});

describe('a named world with its switch off', () => {
  it.each(NAMED_ASTRA.filter((r) => !r.on).map((r) => r.id))('%s is the hand-made spec, with nothing of Astra’s', (id) => {
    const spec = planetSpecOf(id);
    expect(namedAstraSpecOf(tableRow(id))).toBeNull();
    expect(spec.address).toBeUndefined();
    expect(spec.hosted).toBeUndefined();
    expect(spec.biomes.length).toBeGreaterThan(0);
    expect(spec.round).toBeNull();
    expect(groundVersionOf(spec)).toBe(TERRAIN_VERSION);
  });
});

describe.each(NAMED_ASTRA.map((r) => r.id))('%s as Astra’s world', (id) => {
  const row = namedRow(id);
  const w = tableRow(id);
  const spec = namedAstraSpecOf(w, { force: true });

  it('is its base underneath with the planet’s own radius, colour and spin over it, and Astra’s lookup finds it', () => {
    const o = namedWorldOf(row);
    const base = lookup(row.base);
    expect(lookup(namedAddress(id))).toBe(o);
    expect(namedWorldOf(row)).toBe(o);
    expect(o.id).toBe(`n1:${id}`);
    for (const [k, v] of Object.entries(row.astra)) if (k !== 'world') expect(o[k], k).toBe(v);
    // (what is not the planet's own is the base's, read live: its star, its kind, its seed, its moons)
    expect(o.star).toBe(base.star);
    expect(o.k).toBe(base.k);
    expect(o.seed).toBe(base.seed);
    expect(o.moons).toBe(base.moons);
    // (and the base itself is untouched)
    expect(base.id).toBe(row.base);
    expect(Object.prototype.hasOwnProperty.call(base, 'named')).toBe(false);
  });

  it('keeps the site’s id, name and type, and is Astra’s ground at the planet’s real size', () => {
    expect(spec).toMatchObject({ id, name: w.name, type: w.type, address: `n1:${id}`, soft: false, buildable: true });
    // (a moon where its base is one, its giant's address its parent; a planet otherwise)
    const primary = lookup(row.base).primary;
    expect(spec.kind).toBe(primary ? 'moon' : 'planet');
    expect(spec.parent).toBe(primary?.id ?? null);
    expect(spec.round.radius).toBe(row.astra.r * 1000);
    expect(spec.hosted).toMatchObject({ radiusKm: row.astra.r, seed: lookup(row.base).seed, k: lookup(row.base).k });
    expect(spec.astra.radiusKm).toBe(row.astra.r);
    expect(spec.biomes).toEqual([]);
    // (only the ground goes: the kit's scattered models are carried whole)
    expect(spec.clutter).toEqual(w.clutter ?? []);
    expect(spec.dress).toEqual({ palette: w.palette });
    expect(groundVersionOf(spec)).toBe(TERRAIN_VERSION + row.ground);
  });

  it('stands its origin on dry land within reach of its spot', () => {
    const at = spec.round.at;
    expect(Math.hypot(...at)).toBeCloseTo(1, 9);
    expect(heightOn(spec.hosted, at)).toBeGreaterThan(0);
    const lat = (Math.asin(at[1]) * 180) / Math.PI;
    expect(Math.abs(lat - row.spot.lat)).toBeLessThan(15);
  });

  it('carries every authored place, pit, landmark and sun, each place as far off as it was, on gentle dry ground', () => {
    expect(spec.pois.map((p) => p.id)).toEqual((w.pois ?? []).map((p) => p.id));
    expect(spec.pits).toEqual(w.pits ?? []);
    expect(spec.landmarks).toEqual(w.landmarks ?? []);
    expect(spec.hero).toEqual(w.hero ?? null);
    expect(spec.suns).toEqual(w.suns ?? null);
    const chart = chartOf(spec.round.at, spec.round.radius);
    for (const [i, p] of spec.pois.entries()) {
      const was = w.pois[i].at;
      // (moved, if at all, no further than the search for gentle land goes)
      expect(Math.hypot(p.at[0] - was[0], p.at[1] - was[1]), p.id).toBeLessThanOrEqual(GENTLE.step * GENTLE.tries);
      const h = (x, z) => heightOn(spec.hosted, chart.toDir(x, z));
      const here = h(p.at[0], p.at[1]);
      expect(here, `${p.id} is above the sea`).toBeGreaterThan(0);
      const slope = Math.max(Math.abs(h(p.at[0] + p.r, p.at[1]) - here), Math.abs(h(p.at[0], p.at[1] + p.r) - here)) / p.r;
      expect(slope, `${p.id} stands on gentle ground`).toBeLessThanOrEqual(GENTLE.slope * 2);
    }
  });

  it('is the same spec every time it is asked for', () => {
    expect(namedAstraSpecOf(w, { force: true })).toEqual(spec);
  });
});

describe('asking for a named world before its switch is on', () => {
  it('gives Astra’s spec through planetSpecOf with `asAstra`, and the hand-made one without', () => {
    expect(planetSpecOf('tatooine', { asAstra: true }).address).toBe('n1:tatooine');
    expect(planetSpecOf('tatooine').address).toBeUndefined();
    // (a world with no row is the hand-made one either way)
    expect(planetSpecOf('hoth', { asAstra: true }).address).toBeUndefined();
  });
});

describe('a named moon', () => {
  it.each(['endor', 'yavin'])('%s goes round a giant of Astra’s, which is its parent', (id) => {
    const o = namedWorldOf(namedRow(id));
    expect([3, 4]).toContain(o.primary.k);
    expect(namedAstraSpecOf(tableRow(id), { force: true })).toMatchObject({ kind: 'moon', parent: o.primary.id });
  });
});
