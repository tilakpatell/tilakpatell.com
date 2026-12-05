import { describe, expect, it } from 'vitest';
import { HELD, MOVERS, STATIONS_ORBIT, SYSTEMS, WORLDS_ORBIT, WORLD_IDS, orbitYear, ringAt, roundWith, systemLine, systemOf, worldAt, yearWords } from './systems';
import { destinationById as destination } from './nav';
import { BODIES, LAID, RING } from './layout';
import { STARS, WORLD_LIGHT } from './lighting';
import { NEIGHBOURHOODS } from './neighbourhoods';
import { byId } from './universes';
import { WONDERS } from './deep';
import { WORLD_CYCLE } from '../../lib/space/year';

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

  it('says a world’s system in a sentence for its card, a station’s ring and year among them, and nothing for a world with no star', () => {
    // (a world that goes round has its year too; one held still has none to say)
    expect(systemLine('marvel')).toBe('In Ember’s system, 4,100 out from its star, a year of 1.6 days.');
    expect(systemLine('travel')).toBe('In Halcyon’s system, 8,200 out from its star, a year of 4.4 days.');
    expect(systemLine('transformers')).toBe('In Ember’s system, 7,500 out from its star.');
    expect(systemLine('middleearth')).toBe('In Vesper’s system, 8,200 out from its star.');
    expect(systemLine('music')).toBe('In Chorus’ system, 8,500 out from its star.');
    expect(systemLine('aurelia')).toBe('In the home sun’s system, 21,600 out from its star.');
    expect(systemLine('gaming')).toMatch(/^In The Twins’ system, 5,[0-9]00 out from its star\.$/);
    for (const id of ['starwars', 'wanderer', 'nowhere']) expect(systemLine(id)).toBe('');
    // a station says the ring the six share, to the nearest ten, and the year they share
    for (const id of BODIES.filter((b) => byId(b).kind === 'core')) expect(systemLine(id), id).toBe('In the home sun’s system, 140 out from its star, a year of 14 minutes.');
    expect(destination('home').about).toBe('Who I am, and what I do. In the home sun’s system, 140 out from its star, a year of 14 minutes.');
    // and the nav map's card for each world carries it
    for (const id of WORLD_IDS) {
      const line = systemLine(id);
      if (line) expect(destination(id).about, id).toContain(line);
    }
  });

  it('gives a year by the distance: a station’s minutes, a fandom’s hours', () => {
    expect(orbitYear(RING)).toBeLessThan(30 * 60);
    // as it is flown: whole turns of the worlds' cycle, the law unbent (lib/space/year.js), a unit a second
    expect(systemOf('home').year).toBe(WORLD_CYCLE / 4887);
    expect(systemOf('home').year / 60).toBeCloseTo(14.3, 1);
    expect((2 * Math.PI * RING) / systemOf('home').year).toBeCloseTo(1.025, 2);
    expect(systemOf('marvel').year).toBeGreaterThan(3600);
    expect(systemOf('transformers').year).toBeGreaterThan(systemOf('marvel').year * 2);
  });

  it('knows where each world with a star would be on the shared clock: on its ring, where it was laid at the cycle’s start, the same for all', () => {
    for (const id of WORLD_IDS) {
      const s = systemOf(id);
      ringAt(id, 0).forEach((v, k) => expect(v, id).toBeCloseTo(s.at[k], 6));
      const p = ringAt(id, 1_800_000_123);
      if (!s.star) {
        expect(p, id).toEqual([...s.at]);
        expect(s.ring, id).toBeNull();
        continue;
      }
      // level, at its own height, as far from the point its star's worlds go round as it was laid
      expect(Math.hypot(p[0] - s.ring.centre[0], p[2] - s.ring.centre[2]), id).toBeCloseTo(s.ring.r, 6);
      expect(p[1]).toBe(s.at[1]);
      expect(s.ring.centre[1]).toBe(s.at[1]);
      expect(Number.isInteger(s.ring.revs) && s.ring.revs >= 1, id).toBe(true);
      const again = ringAt(id, 1_800_000_123 + WORLD_CYCLE);
      again.forEach((v, k) => expect(v, id).toBeCloseTo(p[k], 4));
      // a quarter of its year on, a quarter of the way round
      const q = ringAt(id, 1_800_000_123 + WORLD_CYCLE / s.ring.revs / 4);
      const dot = (p[0] - s.ring.centre[0]) * (q[0] - s.ring.centre[0]) + (p[2] - s.ring.centre[2]) * (q[2] - s.ring.centre[2]);
      expect(dot / s.ring.r ** 2, id).toBeCloseTo(0, 6);
    }
    expect(ringAt('home', 300)).not.toEqual([...LAID.home]);
    expect(ringAt('nowhere', 0)).toBeNull();
    // a binary's worlds go round the point its two suns go round, not the sun that is the light
    const twins = WONDERS.find((w) => w.id === 'twins');
    expect(systemOf('gaming').ring.centre[0]).toBe(twins.at[0]);
    expect(systemOf('gaming').ring.centre[2]).toBe(twins.at[2]);
  });

  it('holds a world still with its why, and moves only the rest, and only with the switch on', () => {
    for (const id of WORLD_IDS) {
      const s = systemOf(id);
      expect(s.round, id).toBe(WORLDS_ORBIT && Boolean(s.star) && !s.held);
      if (!s.star) expect(s.held, id).toBeNull();
      if (s.kind === 'moon' || HELD[id]) expect(s.held, id).toMatch(/\.$/);
      const t = 1_800_000_123;
      if (s.round) {
        expect(worldAt(id, t), id).toEqual(ringAt(id, t));
        // its year as it is flown: whole turns of the worlds' cycle
        expect(s.year, id).toBe(WORLD_CYCLE / s.ring.revs);
      } else expect(worldAt(id, t), id).toEqual([...s.at]);
    }
    expect(MOVERS).toEqual(WORLD_IDS.filter((id) => systemOf(id).round));
    // the owner's word (2026-12-05, “Yes they should orbit the world”): the six stations go round the home
    // sun, behind their own switch; the gate stands still, and has no star
    expect(STATIONS_ORBIT).toBe(true);
    for (const id of BODIES.filter((b) => byId(b).kind === 'core')) {
      expect(MOVERS, id).toContain(id);
      expect(systemOf(id), id).toMatchObject({ star: 'sun', round: true, held: null, spin: null });
    }
    expect([...MOVERS].sort()).toEqual(['breakingbad', 'caribbean', 'contact', 'experience', 'home', 'invincible', 'marvel', 'office', 'projects', 'resume', 'terminal', 'travel']);
    expect(MOVERS).not.toContain('starwars');
    expect(systemOf('starwars').star).toBeNull();
    // every held world is one there is (a why for a world that is gone is a lie)
    for (const id of Object.keys(HELD)) expect(WORLD_IDS, id).toContain(id);
    expect(worldAt('nowhere', 0)).toBeNull();
    // and worldAt writes into the array it is handed, for a caller every frame
    const out = [0, 0, 0];
    expect(worldAt('marvel', 5, out)).toBe(out);
  });

  it('takes a spot beside a world round with it: turned about its star as far as the world went', () => {
    const t0 = 1_800_000_000;
    for (const [id, dt] of [['home', 215], ['projects', 61], ['marvel', 3600]]) {
      const a = worldAt(id, t0);
      const b = worldAt(id, t0 + dt);
      const { centre } = systemOf(id).ring;
      // a park 30 off the world, out from its star, its nose on the world
      const out = Math.hypot(a[0] - centre[0], a[2] - centre[2]);
      const u = [(a[0] - centre[0]) / out, (a[2] - centre[2]) / out];
      const park = { x: a[0] + u[0] * 30, y: a[1] + 0.3, z: a[2] + u[1] * 30, heading: Math.atan2(u[0], u[1]), speed: 0 };
      const now = roundWith(id, park, t0, t0 + dt);
      expect(Math.hypot(now.x - b[0], now.z - b[2]), id).toBeCloseTo(30, 6);
      expect(Math.hypot(now.x - centre[0], now.z - centre[2]), id).toBeCloseTo(out + 30, 6);
      expect(now.y).toBe(park.y);
      expect(now.speed).toBe(0);
      // (ship.js's forward: [−sin h, −cos h], still pointing at the world)
      expect(-Math.sin(now.heading) * (b[0] - now.x) - Math.cos(now.heading) * (b[2] - now.z), id).toBeCloseTo(30, 6);
      expect(roundWith(id, park, t0, t0)).toBe(park);
    }
    // a world held still, and one there is not, take nothing anywhere
    const p = { x: 1, y: 2, z: 3, heading: 0.5 };
    expect(roundWith('transformers', p, 0, 9000)).toBe(p);
    expect(roundWith('nowhere', p, 0, 9000)).toBe(p);
  });

  it('says a year in words', () => {
    expect(yearWords(1.6 * 86400)).toBe('a year of 1.6 days');
    expect(yearWords(86400)).toBe('a year of 1 day');
    expect(yearWords(12.4 * 86400)).toBe('a year of 12 days');
    expect(yearWords(14 * 3600)).toBe('a year of 14 hours');
    expect(yearWords(3600)).toBe('a year of 1 hour');
    expect(yearWords(858)).toBe('a year of 14 minutes');
    expect(yearWords(60)).toBe('a year of 1 minute');
    for (const id of MOVERS) expect(systemLine(id), id).toContain(`, ${yearWords(systemOf(id).year)}.`);
    for (const id of WORLD_IDS) if (!systemOf(id).round) expect(systemLine(id), id).not.toContain('a year of');
  });
});
