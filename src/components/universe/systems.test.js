import { describe, expect, it } from 'vitest';
import { HELD, MOVERS, STATIONS_ORBIT, SYSTEMS, WORLDS_ORBIT, WORLD_IDS, orbitYear, ringAt, systemLine, systemOf, worldAt, yearWords } from './systems';
import { destinationById as destination } from './nav';
import { HOME_BAND, BODIES, HOME_AT, LAID, RING, SUN } from './layout';
import { STARS, WORLD_LIGHT } from './lighting';
import { NEIGHBOURHOODS } from './neighbourhoods';
import { byId } from './universes';
import { WONDERS } from './deep';
import { WORLD_CYCLE } from '../../lib/space/year';
import { orbitOf, ECLIPTIC_TILT } from '../../lib/space/milkyway';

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

  it('puts Earth, the stations round it, the outer giants and the Wanderer in the Sun’s system, Earth an orbit out', () => {
    const home = SYSTEMS.find((s) => s.star === 'sun');
    const stations = BODIES.filter((id) => byId(id).kind === 'core');
    expect([...home.worlds].sort()).toEqual([...stations, 'travel', 'aurelia', 'glacia', 'wanderer'].sort());
    // Earth is Earth's orbit from the Sun on the law (lib/space/milkyway.js), and the stations within their ring of that
    expect(systemOf('travel').out).toBeCloseTo(orbitOf(1), 6);
    for (const id of stations) {
      expect(Math.abs(systemOf(id).out - orbitOf(1)), id).toBeLessThanOrEqual(RING + 10);
      expect(systemOf(id).ring.r, id).toBeCloseTo(RING, -1);
    }
  });

  it('turns the stations round home, the middle of their ring, and the belt round the Sun: two places that are one point today', () => {
    // (the real-galaxy lane's design moves the Sun out and leaves home where it is: a station's ring must not go with it)
    expect(HOME_AT).toEqual([0, 0, 0]);
    for (const id of ['home', 'experience', 'projects', 'resume', 'contact', 'terminal']) {
      const { ring } = systemOf(id);
      expect([ring.centre[0], ring.centre[2]]).toEqual([HOME_AT[0], HOME_AT[2]]);
      expect(ring.r).toBeCloseTo(RING, 6);
    }
    // (the belt is still home's, until it is rebuilt as the main belt round the Sun: the home system's plan)
    expect(HOME_BAND.at).toBe(HOME_AT);
    // a world goes round its star, where its star is
    // a world goes round its star, where its star is: Earth round the Sun; but the giants that went round the home
    // sun while it stood at home keep the rings they were laid on, round home, until each goes to its real host
    const earth = systemOf('travel');
    expect([earth.ring.centre[0], earth.ring.centre[2]]).toEqual([SUN.at[0], SUN.at[2]]);
    // (a ring is level, at its world's own height, round its star's axis: Earth is held, an orbit off a Sun that stands
    // over the map's plane by the ecliptic's tilt, milkyway.js's ECLIPTIC_TILT, so its level ring is the orbit's
    // shadow on that height, and its card's distance, `out`, is the orbit's own)
    expect(earth.ring.r).toBeCloseTo(orbitOf(1) * Math.cos(ECLIPTIC_TILT), 6);
    expect(earth.out).toBeCloseTo(orbitOf(1), 6);
    for (const id of ['aurelia', 'glacia', 'wanderer']) expect([systemOf(id).ring.centre[0], systemOf(id).ring.centre[2]], id).toEqual([HOME_AT[0], HOME_AT[2]]);
  });

  it('puts each fandom round its neighbourhood’s star, where it has one', () => {
    const by = Object.fromEntries(SYSTEMS.map((s) => [s.star, s.worlds]));
    expect(by.ember).toEqual(['marvel']);
    expect(by.brio).toEqual(['invincible']);
    expect(by.volt).toEqual(['transformers']);
    // (Earth was Halcyon's; it is home now, the Sun's, and Halcyon lights no fandom's world)
    expect(by.halcyon).toBeUndefined();
    expect(by.sun).toContain('travel');
    expect(by.laurel).toEqual(['office']);
    expect(by.maris).toEqual(['caribbean']);
    expect(by.solano).toEqual(['breakingbad']);
    expect(by.twins).toEqual(['gaming']);
    // and the neighbourhoods that had only a glow have a sun of their own now
    expect(by.vesper).toEqual(['middleearth']);
    expect(by.auryn).toEqual(['potter']);
    expect(by.chorus).toEqual(['music']);
    expect(by.schism).toEqual(['rickmorty']);
    // and the gate, lit by a glare with nothing at its source till 2026-12-06, goes round the sun it came from
    expect(by.lodestar).toEqual(['starwars']);
    // the Curve's worlds round the Curve's own sun
    for (const id of BODIES.filter((b) => byId(b).kind === 'moon')) expect(systemOf(id).star, id).toBe('curvesun');
  });

  it('lists a system’s worlds nearest first, each at its own distance and in its own light', () => {
    for (const { star, worlds } of SYSTEMS) {
      const outs = worlds.map((id) => systemOf(id).out);
      expect([...outs].sort((a, b) => a - b), star).toEqual(outs);
    }
    // Equal-radius orbits at different stars retain distinct light levels.
    const heroes = ['marvel', 'invincible', 'transformers'].map(systemOf);
    expect(heroes[0].share).toBeGreaterThan(1.2);
    expect(heroes[1].share).toBeLessThan(heroes[0].share * 0.85);
    expect(heroes[2].share).toBeLessThan(heroes[1].share * 0.85);
    expect(heroes[2].share).toBeLessThan(0.7);
    // and no world's share is outside what the picture can show
    for (const id of WORLD_IDS) {
      const { share, star } = systemOf(id);
      if (star) expect(share, id).toBeGreaterThanOrEqual(WORLD_LIGHT.least);
      expect(share, id).toBeLessThanOrEqual(WORLD_LIGHT.most);
    }
    // the outer giants stand in the Sun's system with Earth, and are in the light Earth is in
    expect(systemOf('aurelia').share).toBe(systemOf('travel').share);
  });

  it('gives every hand-made world a star, the owner’s “all worlds have a sun”: no neighbourhood is lit by a glow alone, and the Wanderer is the home sun’s', () => {
    expect(NEIGHBOURHOODS.filter((n) => n.light).map((n) => n.id)).toEqual([]);
    for (const id of WORLD_IDS) {
      const s = systemOf(id);
      expect(s.star, id).toBeTruthy();
      expect(starOf(s.star).glow, id).toBeFalsy();
      expect(s.share, id).toBeGreaterThan(0);
    }
    // (the gate is lit as the Maelstrom's glare lit it: a share of about 1)
    expect(systemOf('starwars')).toMatchObject({ star: 'lodestar', light: 'lodestar' });
    expect(systemOf('starwars').share).toBeCloseTo(1, 1);
    // (the Wanderer: a rogue caught by the Sun, in the light Earth is in while it stands in its system)
    expect(systemOf('wanderer')).toMatchObject({ kind: 'planet', star: 'sun', light: 'sun', share: systemOf('travel').share });
    expect(WONDERS.find((w) => w.id === 'wanderer').kind).toBe('rogue');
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

  it('says a world’s system in a sentence for its card, a station’s too, and nothing for a world with no star', () => {
    // (a world that goes round has its year too; one held still has none to say)
    expect(systemLine('marvel')).toBe('In Ember’s system, 4,100 out from its star, a year of 1.6 days.');
    // (Earth: the Sun's, an orbit out on the law the system is drawn on, and held, so no year is said)
    expect(systemLine('travel')).toBe('In the Sun’s system, 150,000 out from its star.');
    expect(systemLine('transformers')).toBe('In Volt’s system, 4,100 out from its star, a year of 1.6 days.');
    expect(systemLine('middleearth')).toBe('In Vesper’s system, 8,200 out from its star, a year of 4.4 days.');
    expect(systemLine('music')).toBe('In Chorus’ system, 4,000 out from its star, a year of 1.5 days.');
    // (the giants that went round the home sun while it stood at home go round Earth till each goes to its own host)
    expect(systemLine('aurelia')).toBe('Round Earth, 21,600 out, a year of 16 days.');
    expect(systemLine('wanderer')).toBe('Round Earth, 40,000 out, a year of 49 days.');
    expect(systemLine('starwars')).toBe('In Lodestar’s system, 7,300 out from its star, a year of 3.7 days.');
    expect(systemLine('gazorpazorp')).toBe('In The Curve’s Sun’s system, 1,700 out from its star, a year of 3.9 hours.');
    expect(systemLine('gaming')).toMatch(/^In The Twins’ system, 5,[0-9]00 out from its star, a year of 2\.6 days\.$/);
    expect(systemLine('nowhere')).toBe('');
    // a station's, to the nearest hundred over a thousand, with its year in hours (minutes till the ring went out
    // to 1,600 with the stations grown to their true size, 2026-12-17); and its card says it after its own line
    if (STATIONS_ORBIT) {
      expect(systemLine('contact')).toBe('Round Earth, 1,600 out, a year of 9.2 hours.');
      expect(destination('contact').about).toBe('Say hello. Round Earth, 1,600 out, a year of 9.2 hours.');
    } else {
      expect(systemLine('contact')).toBe('');
      expect(destination('contact').about).toBe('Say hello');
    }
    // and the nav map's card for each world carries it
    for (const id of WORLD_IDS) {
      const line = systemLine(id);
      if (line) expect(destination(id).about, id).toContain(line);
    }
  });

  it('gives a year by the distance: a station’s hours, a fandom’s more', () => {
    expect(orbitYear(RING)).toBeLessThan(10 * 3600); // (9.2 hours on the ring of 1,600, 2026-12-17; 42 minutes on 286)
    // the stations turn as one, a rigid hexagon: the same whole turns a cycle, about a unit a second till the home system
    // grew about its bigger sun (scale.js's SUN_SCALE, 2026-12-09): 205 out, the same law made it 0.85 and a year of 25 minutes;
    // with the ring out of the sun's glow (layout.js's RING_OUT, 2026-12-12), 286 out, 0.72 and 42 minutes (Kepler's 3/2: proofs/Proofs/HomeRing.lean)
    const stations = BODIES.filter((b) => byId(b).kind === 'core');
    for (const id of stations) {
      expect(systemOf(id).ring.revs, id).toBe(126);
      expect(systemOf(id).year, id).toBe(STATIONS_ORBIT ? WORLD_CYCLE / 126 : orbitYear(systemOf(id).out));
      expect(systemOf(id).ring.centre[0], id).toBe(0);
      expect(systemOf(id).ring.centre[2], id).toBe(0);
    }
    // and on the ring of 1,600 with the stations grown to their true size (2026-12-17), 126 turns a cycle: a year of
    // 9.2 hours, 0.3 of a unit a second (11 m a second on the ruler)
    expect(WORLD_CYCLE / 126 / 3600).toBeCloseTo(9.2, 1);
    expect((2 * Math.PI * RING) / (WORLD_CYCLE / 126)).toBeCloseTo(0.302, 3);
    expect(systemOf('marvel').year).toBeGreaterThan(3600);
    expect(systemOf('travel').year).toBeGreaterThan(systemOf('marvel').year * 2);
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
      if ((s.kind === 'station' && !STATIONS_ORBIT) || HELD[id]) expect(s.held, id).toMatch(/\.$/);
      const t = 1_800_000_123;
      if (s.round) {
        expect(worldAt(id, t), id).toEqual(ringAt(id, t));
        // its year as it is flown: whole turns of the worlds' cycle
        expect(s.year, id).toBe(WORLD_CYCLE / s.ring.revs);
      } else expect(worldAt(id, t), id).toEqual([...s.at]);
    }
    expect(MOVERS).toEqual(WORLD_IDS.filter((id) => systemOf(id).round));
    // (every world but Earth, which is home and held)
    expect(MOVERS).toHaveLength((STATIONS_ORBIT ? WORLD_IDS.length : WORLD_IDS.length - 6) - 1);
    expect(MOVERS).not.toContain('travel');
    // the owner's yes: the stations go round the home sun, as one, with their switch on; and his word of
    // 2026-12-06, every world round a sun: the gate goes round Lodestar, holding its face as a station does
    const stations = BODIES.filter((b) => byId(b).kind === 'core');
    for (const id of stations) expect(MOVERS.includes(id), id).toBe(STATIONS_ORBIT);
    expect(MOVERS).toContain('starwars');
    expect(systemOf('starwars').spin).toBeNull();
    // every held world is one there is (a why for a world that is gone is a lie)
    for (const id of Object.keys(HELD)) expect(WORLD_IDS, id).toContain(id);
    expect(worldAt('nowhere', 0)).toBeNull();
    // and worldAt writes into the array it is handed, for a caller every frame
    const out = [0, 0, 0];
    expect(worldAt('marvel', 5, out)).toBe(out);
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
