import { describe, expect, it } from 'vitest';
import { BAY, HULLS, MAP_METRE, bayOf, mapLength } from './hulls';
import { CLASSES as GATE } from '../../scripts/scale/rule.mjs';
import {
  CLASSES,
  CROWD,
  HANGAR,
  HOME,
  HOME_GROWTH,
  HOME_RANGE,
  KIND_CLASS,
  MOUTH,
  PARTS,
  classOf,
  holds,
  homeMetres,
  mouthFor,
} from './stationSizes';
import { UNIVERSES } from '../components/universe/universes';
import { LENGTH } from '../components/universe/scale';
import { ARCHETYPES } from '../components/universe/places/stationKit';
import { HANGAR as HOME_HANGAR } from '../components/universe/places/home/station/home/plan';
import { HANGAR as PROJECTS_HANGAR } from '../components/universe/places/home/station/projects/plan';
import { FIT } from '../components/universe/places/hangarRun';

const inside = (n, [lo, hi]) => n >= lo && n <= hi;

describe('the classes of station', () => {
  it('run outpost, station, hub, each range in order and clear of the next', () => {
    const names = Object.keys(CLASSES);
    expect(names).toEqual(['outpost', 'station', 'hub']);
    names.forEach((n, i) => {
      const { range, holds: people } = CLASSES[n];
      expect(range[0]).toBeLessThan(range[1]);
      expect(people[0]).toBeLessThan(people[1]);
      if (i) {
        expect(range[0]).toBeGreaterThan(CLASSES[names[i - 1]].range[1]);
        expect(people[0]).toBeGreaterThanOrEqual(CLASSES[names[i - 1]].holds[1]);
      }
      expect(CLASSES[n].source).toBeTruthy();
    });
  });
  it('lie inside the scale gate’s station class', () => {
    for (const { range } of Object.values(CLASSES)) range.forEach((m) => expect(inside(m, GATE.station.range)).toBe(true));
  });
  it('the largest is longer than a Star Destroyer, the least longer than every hull a pad takes', () => {
    expect(CLASSES.station.range[0]).toBeGreaterThan(HULLS.destroyer.metres);
    expect(CLASSES.outpost.range[0]).toBeGreaterThan(BAY.freighter * 10);
  });
});

describe('the six home stations', () => {
  const core = UNIVERSES.filter((u) => u.kind === 'core');
  it('are every core station of universes.js, and no other', () => {
    expect(Object.keys(HOME).sort()).toEqual(core.map((u) => u.id).sort());
  });
  it('are each the size universes.js draws it at to the 0.26 ship, restated to the Falcon (its metres written out)', () => {
    expect(HOME_GROWTH).toBeCloseTo(mapLength('falcon') / LENGTH, 6);
    for (const u of core) {
      const drawn = (2 * u.size) / MAP_METRE; // metres across as the map draws it today
      expect(homeMetres(drawn)).toBeCloseTo(drawn * HOME_GROWTH, 6);
      expect(Math.abs(HOME[u.id].metres - drawn * HOME_GROWTH)).toBeLessThan(1); // written to the metre
    }
  });
  it('keep their present shares, Home the largest', () => {
    const most = Math.max(...core.map((u) => u.size));
    for (const u of core) expect(HOME[u.id].metres / HOME.home.metres).toBeCloseTo(u.size / most, 3);
    expect(HOME.home.metres).toBe(Math.max(...Object.values(HOME).map((h) => h.metres)));
  });
  it('lie inside the proportion the table states, and between a station and a hub', () => {
    for (const { metres } of Object.values(HOME)) {
      expect(inside(metres, HOME_RANGE)).toBe(true);
      expect(metres).toBeGreaterThan(CLASSES.station.range[0]);
      expect(metres).toBeLessThan(CLASSES.hub.range[0]);
    }
  });
});

describe('each generated kind', () => {
  it('has a class, and every class it names is one', () => {
    const kinds = new Set(Object.values(ARCHETYPES).flat());
    expect([...kinds].sort()).toEqual(Object.keys(KIND_CLASS).sort());
    for (const k of kinds) expect(Object.keys(CLASSES)).toContain(classOf(k));
  });
  it('classOf a kind it does not know is null', () => {
    expect(classOf('nowhere')).toBe(null);
  });
});

describe('the true parts', () => {
  it('are in the scale gate’s class where it has one', () => {
    expect(inside(PARTS.storey.metres, GATE.storey.range)).toBe(true);
    expect(inside(PARTS.door.metres, GATE.door.range)).toBe(true);
    for (const m of PARTS.plate.range) expect(inside(m, GATE.prop.range)).toBe(true);
    for (const p of Object.values(PARTS)) expect(p.source).toBeTruthy();
  });
  it('a storey stands over a person and his door', () => {
    expect(PARTS.door.metres).toBeGreaterThan(1.8);
    expect(PARTS.storey.metres).toBeGreaterThan(PARTS.door.metres);
  });
});

describe('a hangar’s mouth, by the class of ship it takes', () => {
  it('is keyed by hulls.js’s BAY, and none for a hull no pad takes', () => {
    expect(Object.keys(MOUTH).sort()).toEqual(Object.keys(BAY).sort());
    expect(mouthFor('falcon')).toBe(MOUTH.freighter);
    expect(mouthFor('xwing')).toBe(MOUTH.fighter);
    expect(mouthFor('destroyer')).toBe(null);
    expect(bayOf('destroyer')).toBe('none');
  });
  it('each clears the box of the longest ship of its class, a fighter’s smaller than a freighter’s', () => {
    for (const [cls, m] of Object.entries(MOUTH)) {
      expect(m.width).toBeGreaterThanOrEqual(BAY[cls]);
      expect(m.width).toBeGreaterThan(m.height);
      expect(m.source).toBeTruthy();
    }
    expect(MOUTH.fighter.width).toBeLessThan(MOUTH.freighter.width);
    expect(MOUTH.fighter.height).toBeLessThan(MOUTH.freighter.height);
  });
  it('a fighter’s is the freighter’s rule on the X-wing’s box: twice its span, at the freighter mouth’s aspect', () => {
    const { span } = MOUTH.fighter.from;
    expect(MOUTH.fighter.width).toBe(Math.round(2 * span));
    expect(MOUTH.fighter.height).toBe(Math.round((MOUTH.fighter.width * MOUTH.freighter.height) / MOUTH.freighter.width));
  });
});

describe('the freighter’s hangar in the code is the table’s', () => {
  for (const [name, H] of [['Home', HOME_HANGAR], ['Projects', PROJECTS_HANGAR]]) {
    it(`${name}’s plan: its mouth, its room, its pads`, () => {
      expect(2 * H.door.half).toBe(MOUTH.freighter.width);
      expect(H.door.h).toBe(MOUTH.freighter.height);
      expect(H.x1 - H.x0).toBe(HANGAR.freighter.width);
      expect(H.z1 - H.z0).toBe(HANGAR.freighter.depth);
      expect(H.h).toBe(HANGAR.freighter.height);
      expect(H.pads.map((p) => p.r)).toEqual(HANGAR.freighter.pads);
    });
  }
  it('hangarRun.js’s pads: 01 takes the Falcon and up to HANGAR.freighter.takes, 02 and 03 a fighter of the bay’s class', () => {
    const [big, ...small] = HANGAR.freighter.pads;
    expect(big / FIT).toBeCloseTo(HANGAR.freighter.takes, 1);
    expect(HANGAR.freighter.takes).toBeGreaterThanOrEqual(HULLS.falcon.metres);
    // (hulls.js's BAY.freighter, 44 m, is the Ghost's 43.9: longer than pad 01 takes. Stated here, not mended:
    // the stations lane's report on #3001; the table's number is the code's.)
    expect(HANGAR.freighter.takes).toBeLessThan(BAY.freighter);
    for (const r of small) {
      expect(r).toBeGreaterThanOrEqual(FIT * BAY.fighter);
      expect(r).toBeLessThan(FIT * BAY.freighter);
    }
  });
});

describe('a crowd', () => {
  it('takes a stated floor a person, from a cited figure, and a hall holds its floor over it', () => {
    expect(CROWD.busy).toBe(1.4);
    expect(CROWD.free).toBe(3.3);
    expect(CROWD.source).toMatch(/Fruin/);
    expect(holds(1400)).toBe(1000);
    expect(holds(10)).toBe(7);
    expect(holds(3300, CROWD.free)).toBe(1000);
  });
});
