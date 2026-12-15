import { describe, expect, it } from 'vitest';
import { lookup } from '../../../astra/expedition.js';
import { worldOf } from '../../space/world';
import { PLACES, astraSpecOf, coloursOf, familyOf, profileOf } from './astraSpec';
import { DRY, GENTLE, heightOn } from './hosted';
import { planetField } from './field';
import { chartOf } from './sphere';
import { astraOf } from '../../space/astra';
import { frame } from '../../../astra/catalog.js';
import { updateGenerated } from '../../../astra/generate.js';
import { Vector3 } from 'three';

// worlds of every kind, from Astra's own numbered systems
const worlds = [];
for (let n = 3000; worlds.length < 60 && n < 3400; n++) for (const p of lookup(`u1:mw:${n}`).planets) worlds.push(p);

describe('a generated planet’s spec, from Astra’s world alone', () => {
  it('names Astra’s kinds as the site’s families', () => {
    expect(familyOf({ k: 3 })).toBe('gas');
    expect(familyOf({ k: 4 })).toBe('gas');
    expect(familyOf({ k: 6 })).toBe('ice');
    expect(familyOf({ k: 1, ocean: 0.9 })).toBe('ocean');
    expect(familyOf({ k: 1, ocean: 0.4 })).toBe('forest');
    expect(familyOf({ k: 2, temp: 1400 })).toBe('lava');
    expect(familyOf({ k: 2, temp: 400 })).toBe('desert');
    expect(familyOf({ k: 0 })).toBe('rock');
  });

  it('carries Astra’s own numbers under the names the site’s profile gave them', () => {
    const o = worlds.find((w) => w.air > 0 && w.world);
    const p = profileOf(o);
    expect(p).toMatchObject({ seed: o.seed, k: o.k, radiusKm: o.r, gravity: o.g, massEarth: o.m, air: o.air, temp: o.temp, regime: o.world.regime, jet: o.world.jet });
    // (the same names the site's own profile has: everything that reads one reads the other)
    const site = astraOf({ id: 'e:1,0:0:1', name: 'x', type: 'forest', seed: '12345', radius: 6000, system: {} });
    expect(Object.keys(p).sort()).toEqual(Object.keys(site).sort());
  });

  it('colours the site’s things by Astra’s tint and air, black sky where there is no air', () => {
    for (const o of worlds.slice(0, 20)) {
      const { palette, sky } = coloursOf(o);
      for (const c of Object.values(palette)) expect(c).toMatch(/^#[0-9a-f]{6}$/);
      if (!o.air) expect(sky.low).toBe('#000000');
    }
  });

  it('is the world at the address, a ground to land on charted round dry land with its places round it', () => {
    let landed = 0;
    for (const o of worlds) {
      const s = astraSpecOf(o.id);
      expect(s.address).toBe(o.id);
      expect(s.name).toBe(o.name);
      expect(s.seed).toBe(o.seed);
      if (s.soft) {
        expect(s.round).toBeNull();
        expect([3, 4, 5, 7]).toContain(o.k);
        continue;
      }
      landed++;
      expect(s.hosted).toEqual({ k: o.k, seed: o.seed, radiusKm: o.r, climate: o.eq || o.temp || 0 });
      expect(s.round.radius).toBe(o.r * 1000);
      expect(s.clutter).toEqual([]);
      // the ground is Astra's, to the bit, and the spot dry where there is dry land
      expect(planetField(s).heightAt(0, 0)).toBe(heightOn(s.hosted, s.round.at));
      expect(s.pois.length).toBeGreaterThanOrEqual(2);
      const chart = chartOf(s.round.at, s.round.radius);
      for (const p of s.pois) {
        expect(Object.values(PLACES)).toContain(p.name);
        expect(Math.hypot(...p.off)).toBeGreaterThan(2900);
        expect(Math.hypot(p.at[0] - p.off[0], p.at[1] - p.off[1])).toBeLessThanOrEqual(GENTLE.step * Math.sqrt(GENTLE.tries) + 1);
        const [x, z] = chart.toChart(p.dir);
        expect(x).toBeCloseTo(p.at[0], 1);
        expect(z).toBeCloseTo(p.at[1], 1);
      }
      // (the same spec every time)
      expect(astraSpecOf(o.id)).toEqual(s);
    }
    expect(landed).toBeGreaterThan(10);
    expect(DRY.least).toBeGreaterThan(0);
  });

  it('opens an old id as Astra’s world at its address, and nothing for what is no world', () => {
    expect(astraSpecOf('e:2,1:3:0').address).toBe(worldOf('e:2,1:3:0').id);
    expect(astraSpecOf('e:2,1:3:0', { id: 'e:2,1:3:0' }).id).toBe('e:2,1:3:0');
    for (const no of ['u1:mw:42', 'hoth', 'e:1,0:w3']) expect(astraSpecOf(no), no).toBeNull();
  });

  it('lands where the day comes: the sun well up at the spot at some hour of every turn', () => {
    let seen = 0;
    for (const o of worlds) {
      const s = astraSpecOf(o.id);
      if (s.soft || Math.abs(o.tilt ?? 0) > 60) continue;
      const light = () => o.localPos.clone().normalize().negate();
      let best = -1;
      for (let i = 0; i < 48; i++) {
        const d = (i * (o.spin || 16)) / 48;
        updateGenerated(o.star || o, d);
        best = Math.max(best, new Vector3(...s.round.at).applyMatrix3(frame(o, d)).dot(light()));
      }
      expect(best, o.id).toBeGreaterThan(0.5);
      seen++;
    }
    expect(seen).toBeGreaterThan(10);
  });
});
