// Every hull is as long as src/data/hulls.js says: the crews' own ships, in
// flight and on foot, the traffic, the director's capital ships and the
// wars' fleets and fighters. A size set by hand for any of these fails here.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { HULLS, MAP_METRE, PERSON, bayOf, mapLength, mapSpeed, massOf } from '../../data/hulls';
import { METRE, shipLength } from './foot';
import { CREWS } from './crews';
import { TYPES } from './traffic';
import { FIGHTERS, WARS } from './wars';
import { LENGTH as CAPITAL } from './capitalRules';
import { POSITIONS } from './layout';
import { SHIP, autopilot, hullFlight, parkAt, spawn, step } from './ship';
import { byId } from './universes';
import { ORDER } from './layout';
import { ENTRY } from './entry';

const src = (f) => readFileSync(new URL(f, import.meta.url), 'utf8');

describe('the hulls’ table', () => {
  it('gives every row a length, a source and how it flies', () => {
    for (const [id, h] of Object.entries(HULLS)) {
      expect(h.metres, id).toBeGreaterThan(0);
      expect(h.source.length, id).toBeGreaterThan(8);
      for (const k of ['cruise', 'boost', 'accel', 'brake', 'turn', 'roll']) expect(h[k], `${id} ${k}`).toBeGreaterThan(0);
      expect(h.boost, id).toBeGreaterThan(h.cruise);
    }
  });

  it('is one metre with the people on foot: a person is 1.8 m', () => {
    expect(METRE).toBe(MAP_METRE);
    expect(PERSON * METRE).toBeCloseTo(0.0486, 4);
  });

  it('keeps five hulls in their true proportions', () => {
    const r = (a, b) => mapLength(a) / mapLength(b);
    expect(r('destroyer', 'falcon')).toBeCloseTo(1600 / 34.75, 6); // about forty-six Falcons
    expect(r('destroyer', 'falcon')).toBeGreaterThan(45);
    expect(r('falcon', 'xwing')).toBeCloseTo(34.75 / 13.4, 6);
    expect(r('xwing', 'tie')).toBeCloseTo(13.4 / 7.24, 6);
    expect(r('falcon', 'cruiser')).toBeCloseTo(34.75 / 6, 6);
    expect(mapLength('cruiser') / (PERSON * METRE)).toBeCloseTo(6 / 1.8, 6);
  });

  it('says which bay each fits and its mass class', () => {
    expect(bayOf('xwing')).toBe('fighter');
    expect(bayOf('falcon')).toBe('freighter');
    expect(bayOf('destroyer')).toBe('none');
    expect(massOf('tie')).toBe('light');
    expect(massOf('destroyer')).toBe('capital');
  });

  it('flies in the order the owner asked for', () => {
    const h = HULLS;
    // Rick's cruiser the fastest in normal flight; a Star Destroyer the slowest
    expect(h.cruiser.boost).toBeGreaterThan(h.xwing.boost);
    expect(h.xwing.boost).toBeGreaterThan(h.falcon.boost);
    expect(h.falcon.boost).toBeGreaterThan(h.rv.boost);
    expect(h.rv.boost).toBeGreaterThan(h.destroyer.boost);
    // the fighters the nimblest; a Star Destroyer slow to gather way and to turn
    for (const f of ['xwing', 'tie', 'interceptor', 'awing']) expect(h[f].turn, f).toBeGreaterThan(h.falcon.turn);
    expect(h.falcon.turn).toBeGreaterThan(h.destroyer.turn * 10);
    expect(h.falcon.accel).toBeGreaterThan(h.destroyer.accel * 10);
  });

  // (on its cruise and its boost alone, 25 to 40 s and 12 to 20 s till the stations grew to their true size and their
  // ring to 1,600, 2026-12-17: a hop of 1,325 now, minutes on the hull's own speeds, and the home drive (ship.js's
  // HOME_PULSE) opens to keep it at the owner's 18 to 20 s, which ship.test.js times by the flight's own step)
  it('takes minutes between two of home’s stations on a hull’s own speeds, never under eight seconds', () => {
    // centre to centre, less a station's door each end (the ship parks off it)
    const hop = Math.hypot(...POSITIONS.home.map((v, i) => v - POSITIONS.experience[i])) - 2 * 36;
    const t = (id, k) => hop / mapSpeed(HULLS[id][k]);
    expect(t('falcon', 'cruise')).toBeGreaterThanOrEqual(25);
    expect(t('falcon', 'boost')).toBeGreaterThanOrEqual(12);
    expect(t('falcon', 'boost')).toBeGreaterThanOrEqual(60);
    for (const id of ['cruiser', 'xwing', 'falcon', 'rv']) expect(t(id, 'boost'), id).toBeGreaterThanOrEqual(8);
  });
});

describe('every hull drawn is the table’s length', () => {
  it('the crews’ own ships, flying and parked', () => {
    for (const c of CREWS) expect(shipLength(c.id), c.id).toBe(mapLength(c.id));
  });
  it('the Star Destroyer alone of the ships you fly is too big for any bay: it docks and lands nowhere', () => {
    for (const c of CREWS) expect(bayOf(c.id) === 'none', c.id).toBe(c.id === 'destroyer');
    expect(src('./scene.js')).toMatch(/bayOf\(state\.kind\) === 'none'/);
  });
  it('the traffic', () => {
    for (const [kind, t] of Object.entries(TYPES)) expect(t.size, kind).toBe(mapLength(kind));
  });
  it('the director’s capital ships', () => {
    for (const [kind, len] of Object.entries(CAPITAL)) expect(len, kind).toBe(mapLength(kind));
  });
  it('the wars’ fighters and fleets', () => {
    for (const [kind, f] of Object.entries(FIGHTERS)) expect(f.size, kind).toBe(mapLength(kind));
    for (const w of Object.values(WARS)) for (const side of w.sides) for (const c of side.capitals) expect(c.size, `${w.id} ${c.kind}`).toBe(mapLength(c.kind));
  });
  it('sets no length by hand where a hull is sized', () => {
    expect(src('./wars.js')).not.toMatch(/size: [0-9.]+[,}]/);
    expect(src('./traffic.js')).not.toMatch(/^\s+\w+: \{ size: [0-9.]+/m);
    expect(src('./capitalRules.js')).not.toMatch(/LENGTH = \{ destroyer: [0-9]/);
    // (a number written as a hull's size, a parked scale, or the flying model's one length for all)
    expect(src('./foot.js')).not.toMatch(/PARKED = \{/);
    expect(src('./shipModelsCore.js')).not.toMatch(/setScalar\(LENGTH \/ BUILT\)/);
    expect(src('./footScene.js')).not.toMatch(/PARKED\[/);
  });
});

describe('every crew’s ship flies at the table’s speeds', () => {
  // (in the home system, under its ceiling, the drive held down, so it's the hull's own boost and cruise)
  const flown = (kind, input, secs) => {
    let s = { ...spawn(null), y: SHIP.ceiling - 6, speed: 0 };
    for (let t = 0; t < secs; t += 1 / 60) s = step(s, { ...input, interdicted: true, hull: hullFlight(kind) }, 1 / 60, []).ship;
    return s.speed;
  };
  it('reads them from hulls.js and nowhere else', () => {
    for (const c of CREWS) {
      const h = hullFlight(c.id);
      expect(h.cruise, c.id).toBe(mapSpeed(HULLS[c.id].cruise));
      expect(h.boost, c.id).toBe(mapSpeed(HULLS[c.id].boost));
    }
    expect(src('./scene.js')).toMatch(/hull: hullFlight\(state\.kind\)/);
  });
  it.each(['cruiser', 'xwing', 'falcon', 'rv'])('the %s cruises and boosts at its own', (kind) => {
    expect(flown(kind, { throttle: 1 }, 12)).toBeCloseTo(hullFlight(kind).cruise, 1);
    expect(flown(kind, { throttle: 1, boost: true }, 12)).toBeCloseTo(hullFlight(kind).boost, 1);
  });
  it('lands at cruise: every crew’s cruise is under what a landing allows through the air', () => {
    for (const c of CREWS) expect(hullFlight(c.id).cruise, c.id).toBeLessThan(ENTRY.fast);
  });
});

describe('a hop between two of home’s stations, flown', () => {
  // (the autopilot, parking at the next station along: up to speed, the hop, and slowing in to park)
  const hop = (kind) => {
    const order = ORDER.filter((id) => byId(id).kind === 'core');
    let s = spawn(order[0]);
    const park = parkAt(order[1], [s.x, s.z]);
    let t = 0;
    let done = false;
    for (; t < 60 && !done; t += 1 / 60) {
      const a = autopilot(s, order[1], park);
      done = a.done;
      s = step(s, { ...a.input, hull: hullFlight(kind) }, 1 / 60).ship;
    }
    return t;
  };
  it('takes the Falcon tens of seconds, not one, and nobody under eight', () => {
    const falcon = hop('falcon');
    expect(falcon).toBeGreaterThanOrEqual(12);
    expect(falcon).toBeLessThanOrEqual(22);
    for (const c of CREWS) expect(hop(c.id), c.id).toBeGreaterThanOrEqual(8);
  });
});
