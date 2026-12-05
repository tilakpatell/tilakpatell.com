import { describe, expect, it } from 'vitest';
import { SYSTEMS, WORLD_IDS, orbitYear, systemLine, systemOf, worldAt } from './systems';
import { destinationById as destination } from './nav';
import { BODIES, POSITIONS, RING } from './layout';
import { LIGHTS, STARS, WORLD_LIGHT } from './lighting';
import { NEIGHBOURHOODS } from './neighbourhoods';
import { byId } from './universes';
import { YEAR_CYCLE } from '../../lib/space/year';

const starOf = (id) => STARS.find((s) => s.id === id);

describe('the hand-made worlds’ systems', () => {
  it('says of every hand-made world what it goes round, or that it has no star', () => {
    for (const id of BODIES) expect(WORLD_IDS, id).toContain(id);
    for (const id of ['aurelia', 'glacia', 'wanderer']) expect(WORLD_IDS, id).toContain(id);
    for (const id of WORLD_IDS) {
      const s = systemOf(id);
      expect(s, id).toBeTruthy();
      if (s.star) {
        // a real star, drawn, and the world inside its reach
        const star = starOf(s.star);
        expect(star, `${id} → ${s.star}`).toBeTruthy();
        expect(star.glow, id).toBeFalsy();
        expect(s.out, id).toBeLessThan(star.reach);
        expect(s.out, id).toBeGreaterThan(star.r);
        expect(s.year, id).toBeGreaterThan(0);
      } else {
        expect(s.year, id).toBeNull();
      }
    }
    expect(systemOf('nowhere')).toBeNull();
  });

  it('puts the stations and the outer giants round the home sun, the stations nearest', () => {
    const home = SYSTEMS.find((s) => s.star === 'sun');
    const stations = BODIES.filter((id) => byId(id).kind === 'core');
    expect(home.worlds.slice(0, stations.length).sort()).toEqual([...stations].sort());
    expect(home.worlds).toContain('aurelia');
    expect(home.worlds).toContain('glacia');
    for (const id of stations) expect(systemOf(id).out).toBeCloseTo(RING, -1);
  });

  it('puts each fandom round its neighbourhood’s star, where it has one', () => {
    const by = Object.fromEntries(SYSTEMS.map((s) => [s.star, s.worlds]));
    expect([...by.ember].sort()).toEqual(['invincible', 'marvel', 'transformers']);
    expect([...by.halcyon].sort()).toEqual(['breakingbad', 'caribbean', 'office', 'travel']);
    expect(by.twins).toEqual(['gaming']);
    // and the neighbourhoods that had only a glow have a sun of their own now
    expect(by.vesper).toEqual(['potter', 'middleearth']);
    expect(by.chorus).toEqual(['music']);
    expect(by.schism).toEqual(['rickmorty']);
    // the Curve's worlds round the Curve's own sun
    for (const id of BODIES.filter((b) => byId(b).kind === 'moon')) expect(systemOf(id).star, id).toBe('curvesun');
  });

  it('lists a system’s worlds nearest first, each at its own distance and in its own light', () => {
    for (const { star, worlds } of SYSTEMS) {
      const outs = worlds.map((id) => systemOf(id).out);
      expect([...outs].sort((a, b) => a - b), star).toEqual(outs);
    }
    // a fandom's star has a near world, a middle one and a far one, each plainly dimmer than the last
    for (const star of ['ember', 'halcyon']) {
      const rows = SYSTEMS.find((s) => s.star === star).worlds.map(systemOf);
      for (let i = 1; i < rows.length; i++) {
        expect(rows[i].out - rows[i - 1].out, `${star} ${rows[i].id}`).toBeGreaterThan(1000);
        expect(rows[i].share, `${star} ${rows[i].id}`).toBeLessThan(rows[i - 1].share * 0.85);
      }
      expect(rows[0].share).toBeGreaterThan(1.2);
      expect(rows.at(-1).share).toBeLessThan(0.7);
    }
    // and no world's share is outside what the picture can show
    for (const id of WORLD_IDS) {
      const { share, star } = systemOf(id);
      if (star) expect(share, id).toBeGreaterThanOrEqual(WORLD_LIGHT.least);
      expect(share, id).toBeLessThanOrEqual(WORLD_LIGHT.most);
    }
    // the outer giants are a long way out: at the least
    expect(systemOf('aurelia').share).toBe(WORLD_LIGHT.least);
  });

  it('says plainly which have no star: the gate, a place and no world, in the Maelstrom’s glare; and the Wanderer, in nothing’s', () => {
    expect(NEIGHBOURHOODS.filter((n) => n.light).map((n) => n.id)).toEqual(['maelstrom']);
    expect(Object.keys(NEIGHBOURHOODS.find((n) => n.id === 'maelstrom').members)).toEqual(['starwars']);
    // every other world, hand-made, has a star
    for (const id of WORLD_IDS) if (id !== 'starwars' && id !== 'wanderer') expect(systemOf(id).star, id).toBeTruthy();
    const glows = NEIGHBOURHOODS.filter((n) => n.light);
    for (const n of glows) {
      for (const id of Object.keys(n.members)) {
        const s = systemOf(id);
        expect(s.star, id).toBeNull();
        expect(s.light, id).toBe(`glow:${n.id}`);
        // never more than the map's old light: a glow is no sun
        expect(s.share, id).toBeLessThanOrEqual(1);
        expect(s.share, id).toBeGreaterThan(0.9);
      }
    }
    const rogue = systemOf('wanderer');
    expect(rogue).toMatchObject({ kind: 'rogue', star: null, light: null, out: null, share: 0, year: null });
  });

  it('turns every planet, moon, giant and rogue on an axis of its own, and holds a station and the gate still', () => {
    const poles = new Set();
    for (const id of WORLD_IDS) {
      const { spin, kind } = systemOf(id);
      if (kind === 'station' || byId(id)?.portal) {
        expect(spin, id).toBeNull();
        continue;
      }
      expect(spin.turns, id).not.toBe(0);
      poles.add(`${spin.tilt.toFixed(4)},${spin.lean.toFixed(4)},${spin.turns}`);
    }
    expect(poles.size).toBe(WORLD_IDS.filter((id) => systemOf(id).spin).length);
  });

  it('says a world’s system in a sentence for its card, and nothing for a world with no star or a station', () => {
    expect(systemLine('marvel')).toBe('In Ember’s system, 4,100 out from its star.');
    expect(systemLine('middleearth')).toBe('In Vesper’s system, 8,200 out from its star.');
    expect(systemLine('music')).toBe('In Chorus’ system, 8,500 out from its star.');
    expect(systemLine('aurelia')).toBe('In the home sun’s system, 21,600 out from its star.');
    expect(systemLine('gaming')).toMatch(/^In The Twins’ system, 5,[0-9]00 out from its star\.$/);
    for (const id of ['home', 'starwars', 'wanderer', 'nowhere']) expect(systemLine(id)).toBe('');
    // and the nav map's card for each world carries it
    for (const id of WORLD_IDS) {
      const line = systemLine(id);
      if (line) expect(destination(id).about, id).toContain(line);
    }
  });

  it('gives a year by the distance: a station’s minutes, a fandom’s hours', () => {
    expect(orbitYear(RING)).toBeLessThan(30 * 60);
    expect(systemOf('marvel').year).toBeGreaterThan(3600);
    expect(systemOf('transformers').year).toBeGreaterThan(systemOf('marvel').year * 2);
  });

  it('knows where each would be on the shared clock: on its ring, where it is at the cycle’s start, the same for all', () => {
    for (const id of WORLD_IDS) {
      const s = systemOf(id);
      worldAt(id, 0).forEach((v, k) => expect(v, id).toBeCloseTo(s.at[k], 6));
      const p = worldAt(id, 1_800_000_123);
      if (!s.star) {
        expect(p, id).toEqual(s.at);
        continue;
      }
      const star = LIGHTS.find((l) => l.id === s.star);
      expect(Math.hypot(p[0] - star.at[0], p[2] - star.at[2]), id).toBeCloseTo(Math.hypot(s.at[0] - star.at[0], s.at[2] - star.at[2]), 6);
      expect(p[1]).toBe(s.at[1]);
      const again = worldAt(id, 1_800_000_123 + YEAR_CYCLE);
      again.forEach((v, k) => expect(v, id).toBeCloseTo(p[k], 4));
    }
    expect(worldAt('home', 300)).not.toEqual(POSITIONS.home);
  });
});
