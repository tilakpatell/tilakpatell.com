import { describe, expect, it } from 'vitest';
import { POI_NAMES, chartedAt, groundRadius } from './generated';
import { sphereField } from './sphereField';
import { angleBetween, dirOfUv } from './sphere';
import { rowSpecOf as specWith } from './planetSpec';
import { MOONS, lookupOf, randomDirs, randomSystems } from './fixtures/generated';
import { SAMPLE as EXPANSE, rowSpecOf as planetSpecOf } from './fixtures/expanse.js';
import { TYPE_LOOK } from './planetTables';
import { generatedSpecOf } from './generated';
import { planetLook } from '../../space/planetLook.js';

// every key a roster spec has (its 17 and ROSTER_EXTRA's)
const KEYS = Object.keys(planetSpecOf('hoth'));
const rows = randomSystems(60, 4).flat();
const lookup = lookupOf(rows);
const landable = rows.filter((r) => !['gas', 'ringed'].includes(r.type)).slice(0, 40);

describe('generatedSpecOf', () => {
  it('makes a round planet of every landable type, and a moon, with every field a spec has', () => {
    for (const r of [...landable, ...MOONS]) {
      const s = specWith(r.id, { expanse: (id) => lookup(id) ?? MOONS.find((m) => m.id === id) ?? null });
      for (const k of KEYS) expect(k in s, `${r.id} ${k}`).toBe(true);
      expect(s.round.radius).toBeGreaterThanOrEqual(15000);
      expect(s.round.radius).toBeLessThanOrEqual(60000);
      expect(JSON.parse(JSON.stringify(s))).toEqual(s);
    }
  });

  it('sizes the ground from the universe radius', () => {
    expect(groundRadius({ radius: 18 })).toBe(15000);
    expect(groundRadius({ radius: 70 })).toBe(60000);
    expect(groundRadius({ radius: 140 })).toBe(60000);
    expect(groundRadius({ radius: 44 })).toBe(37500);
    expect(groundRadius({})).toBe(15000);
  });

  it('puts its places on dry, gentle land, apart, and starts the chart at the first', () => {
    for (const r of landable) {
      const s = specWith(r.id, { expanse: lookup });
      const f = sphereField(s);
      s.pois.forEach((p, i) => {
        expect(POI_NAMES[p.kind]).toBe(p.name);
        expect(f.sample(p.dir).h).toBeGreaterThan((s.water?.level ?? -Infinity) + 3);
        for (const q of s.pois.slice(0, i)) expect(angleBetween(p.dir, q.dir)).toBeGreaterThanOrEqual(0.3);
      });
      if (s.pois.length) expect(Math.hypot(...s.pois[0].at)).toBe(0);
    }
  });

  it('uses the same seeded geography and places on the historical buildable sample', () => {
    let places = 0;
    for (const row of EXPANSE) {
      const s = planetSpecOf(row.id);
      expect(s).toEqual({ ...generatedSpecOf(row, row.type), buildable: true });
      if (s.soft) continue;
      const field = sphereField(s);
      for (const poi of s.pois) {
        expect(poi.name).toBe(POI_NAMES[poi.kind]);
        expect(field.heightAt(poi.dir)).toBeGreaterThan((s.water?.level ?? -Infinity) + 3);
        places++;
      }
    }
    expect(places).toBeGreaterThan(0);
  });

  it('sets the high and low colour bands from the terrain actually flown', () => {
    for (const row of EXPANSE) {
      const s = planetSpecOf(row.id);
      if (s.soft) continue;
      const { hLow, hHigh } = s.ground.palette;
      const field = sphereField(s);
      const land = randomDirs(512, s.seed).map(field.heightAt).filter((h) => !s.water || h >= s.water.level);
      // A second, independent survey should put most dry land inside
      // the colour ramp, with some terrain reaching its upper colour.
      expect(land.filter((h) => h >= hLow && h <= hHigh).length, row.id).toBeGreaterThan(0.5 * land.length);
      expect(Math.max(...land), row.id).toBeGreaterThan(hHigh);
    }
  });

  it('charts again at any spot: the origin and the POIs move, nothing else', () => {
    const s = specWith(landable[0].id, { expanse: lookup });
    const t = chartedAt(s, dirOfUv(0.1, 0.3));
    expect(angleBetween(t.round.at, dirOfUv(0.1, 0.3))).toBeLessThan(1e-12);
    expect({ ...t, round: null, pois: null }).toEqual({ ...s, round: null, pois: null });
    expect(t.pois.map((p) => p.dir)).toEqual(s.pois.map((p) => p.dir));
  });

  it('is the same spec from any lookup that knows the row (the universe’s or the flight’s)', () => {
    for (const r of landable.slice(0, 10)) expect(specWith(r.id, { expanse: [r] })).toEqual(specWith(r.id, { expanse: lookup }));
  });

  it('wears its variety in the flight: the sky in its palette, the haze in its fog', () => {
    const s = specWith(landable[1].id, { expanse: lookup });
    expect(s.palette.skyLow).toBe(s.sky.low);
    expect(s.fog.far).toBe(Math.round(21000 - 9000 * s.sky.haze));
  });

  it('keeps a gas giant a plane cloud deck, recoloured', () => {
    const g = rows.find((r) => r.type === 'gas');
    const s = specWith(g.id, { expanse: lookup });
    expect(s).toMatchObject({ round: null, soft: true, pois: [], water: null, buildable: false });
  });

  it('lays a giant’s deck and its sky in the colours its look wears from space, its clouds its pale band', () => {
    const giants = randomSystems(200, 9).flat().filter((r) => r.type === 'gas' || r.type === 'ringed').slice(0, 30);
    const giantLookup = lookupOf(randomSystems(200, 9).flat());
    expect(giants.length).toBe(30);
    for (const g of [...giants, ...EXPANSE.filter((p) => p.type === 'gas')]) {
      const s = planetSpecOf(g.id) ?? specWith(g.id, { expanse: giantLookup });
      const { pal } = planetLook({ ...g, id: String(g.id).toLowerCase(), seed: String(g.seed), moons: g.moons ?? 0, rings: Boolean(g.rings) });
      expect(s.palette).toMatchObject({ low: pal.band1, high: pal.band2, rock: pal.band4, accent: pal.band5, deep: pal.band4 });
      expect(s.ground.palette).toMatchObject({ low: pal.band1, high: pal.band2 });
      expect(s.sky.cloudColour).toBe(pal.band2);
      expect([s.sky.low, s.sky.high]).toEqual([s.palette.skyLow, s.palette.skyHigh]);
    }
  });

  // (both found on claude/trusting-sagan-tda0fm: an ocean's sea painted as puddles on its beaches,
  // an exotic's spires seeded onto the template's own)
  it('leaves an ocean’s sea and a lava planet’s glow off its ground', () => {
    for (const type of ['ocean', 'lava']) {
      const r = rows.find((x) => x.type === type) ?? { id: `e:9,9:0:0`, name: 'X', type, seed: '12345', radius: 40, system: { faction: null, traffic: 0, hazard: null } };
      expect(generatedSpecOf(r, type).ground.palette.accent, type).toBe(TYPE_LOOK[type].ground.palette.accent);
    }
  });

  // (about 1,300 whole specs at some 2.6 ms each to find its 60 exotics: 3.4 s
  // on a quiet machine, and over vitest’s 5 s on CI’s busy runner, so the
  // allowance says so rather than the test finding fewer)
  it('puts an exotic’s growth in place of the template’s own row, never a second one beside it', { timeout: 20_000 }, () => {
    const base = { name: 'X', radius: 40, system: { faction: null, traffic: 0, hazard: null } };
    let n = 0;
    for (let i = 0; i < 4000 && n < 60; i++) {
      const row = { ...base, id: `e:7,7:${i % 20}:${i % 7}`, type: ['ice', 'lava', 'rock', 'forest'][i % 4], seed: String(1000003n * BigInt(i + 1)) };
      const s = specWith(row.id, { expanse: [row] });
      if (!s.exotic) continue;
      n++;
      const keys = s.clutter.map((c) => `${c.kind}@${c.depth ?? 0}`);
      expect(new Set(keys).size, `${row.id} ${keys}`).toBe(keys.length);
    }
    expect(n).toBeGreaterThan(20);
  });

  it('stands nothing on a gas giant’s cloud deck, glowing or not', () => {
    const kinds = new Set(TYPE_LOOK.gas.clutter.map((c) => c.kind));
    let exotic = 0;
    for (let i = 0; i < 3000 && exotic < 5; i++) {
      const row = { id: `e:8,8:${i % 20}:${i % 7}`, name: 'G', type: 'gas', seed: String(7000003n * BigInt(i + 1)), radius: 100, system: { faction: null, traffic: 0, hazard: null } };
      const s = specWith(row.id, { expanse: [row] });
      if (s.exotic) exotic++;
      expect(s.clutter.every((c) => kinds.has(c.kind)), `${row.id} ${s.exotic}`).toBe(true);
    }
    expect(exotic).toBeGreaterThan(0);
  });

  it('shows several biomes on its sphere', () => {
    let many = 0;
    for (const r of landable) {
      const f = sphereField(specWith(r.id, { expanse: lookup }));
      const count = new Map();
      for (let j = 0; j < 32; j++) for (let i = 0; i < 64; i++) { const b = f.biomeAt(dirOfUv((i + 0.5) / 64, (j + 0.5) / 32)); count.set(b, (count.get(b) ?? 0) + 1); }
      const big = [...count.values()].filter((n) => n >= 0.03 * 2048).length;
      expect(big, r.id).toBeGreaterThanOrEqual(2);
      if (big >= 3) many++;
    }
    expect(many / landable.length).toBeGreaterThanOrEqual(0.9);
  });
});
