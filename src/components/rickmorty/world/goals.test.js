import { describe, expect, it } from 'vitest';
import { HOTSPOTS, LINKS, newCruiser, newMorty } from './rules';
import { ACTS, AREA_NAME, GOAL, OUT, PROMPT, WAY, goalOf, linkVerb, roomAt } from './goals';
import { DESTINATIONS } from './dimensions/destinations';
import { newSim, crowdOf } from './sim';

const at = (area, x = 0, z = 0) => ({ ...newSim(), area, m: newMorty({ x, z, face: 0 }), c: newCruiser() });

describe('the prompts', () => {
  it('has one for every link and hotspot, and the cruiser and landing', () => {
    for (const l of LINKS) expect(PROMPT[`link:${l.id}`].link).toBe(l);
    for (const h of HOTSPOTS) expect(PROMPT[`spot:${h.id}`].spot).toBe(h);
    expect(PROMPT.cruiser.verb).toBe('Board');
    expect(PROMPT.land.verb).toBe('Land');
  });
  it('says what a link does by its kind', () => {
    expect(linkVerb({ kind: 'portal' })).toBe('Step through');
    expect(linkVerb({ kind: 'stairs', to: 'upstairs' })).toBe('Go up');
    expect(linkVerb({ kind: 'hatch', to: 'basement' })).toBe('Go down');
    expect(linkVerb({ kind: 'door' })).toBe('Go in');
  });
});

describe('the tables', () => {
  it('names every area, Szechuan Palace and each destination among them', () => {
    expect(AREA_NAME.szechuan).toBe('Szechuan Palace');
    for (const d of DESTINATIONS) expect(AREA_NAME[d.id]).toBe(d.name);
  });
  it('keeps the town’s rushes in ACTS', () => {
    expect(ACTS.seedrush).toEqual(['street', 'seeds']);
    expect(ACTS['sz-guard']).toEqual(['szechuan', 'sauce']);
  });
  it('points every goal, way and way out at a prompt that exists', () => {
    for (const k of Object.values(GOAL).map(([, key]) => key).filter((key) => key !== 'cruiser')) expect(PROMPT[k], k).toBeDefined();
    for (const ways of Object.values(WAY)) for (const id of Object.values(ways)) expect(PROMPT[`link:${id}`], id).toBeDefined();
    for (const id of Object.values(OUT)) expect(PROMPT[`link:${id}`], id).toBeDefined();
  });
});

describe('goalOf', () => {
  it('is nothing while flying, or in a duel', () => {
    expect(goalOf({ id: 'cable' }, { ...at('house'), flying: true })).toBeNull();
    expect(goalOf({ id: 'diner' }, { ...at('street'), duel: {} })).toBeNull();
  });
  it('is the spot itself in its own area', () => {
    expect(goalOf({ id: 'cable' }, at('house'))).toBe(PROMPT['spot:cable'].spot);
  });
  it('is the cruiser where it stands, for flying', () => {
    const s = at('street');
    expect(goalOf({ id: 'fly' }, s)).toEqual({ x: s.c.x, z: s.c.z });
  });
  it('is the way towards it from elsewhere, and the way out where there’s none', () => {
    expect(goalOf({ id: 'cable' }, at('street'))).toBe(PROMPT['link:house-door'].link);
    expect(goalOf({ id: 'cable' }, at('school'))).toBe(PROMPT['link:school-exit'].link);
  });
  it('follows a rush under way in the street or Szechuan Palace first', () => {
    const mark = { x: 1, z: 2 };
    const act = (area, name) => (area === 'street' && name === 'rushGoal' ? mark : null);
    expect(goalOf({ id: 'cable' }, at('street'), null, act)).toBe(mark);
    expect(goalOf(null, at('street'), null, act)).toBe(mark);
    // (not on a planet: there, its portal home)
    const planet = DESTINATIONS.find((d) => PROMPT[`link:${d.id}-portal`]);
    expect(goalOf(null, at('street'), planet, act)).toBe(PROMPT[`link:${planet.id}-portal`].link);
  });
  it('is nothing with nothing next, in C-137', () => {
    expect(goalOf(null, at('street'))).toBeNull();
  });
});

describe('roomAt and the crowd', () => {
  it('names no room off the plan', () => {
    expect(roomAt('street', 1e6, 1e6)).toBeNull();
  });
  it('keeps the crowd to who’s standing, made again when someone’s shot', () => {
    const run = { crowdN: -1, game: { shot: [], people: [{ id: 'a', x: 0, z: 0, r: 1, h: 2 }, { id: 'b', x: 1, z: 1, r: 1, h: 2 }] } };
    expect(crowdOf(run).map((p) => p.id)).toEqual(['a', 'b']);
    run.game.shot.push('a');
    expect(crowdOf(run)).toEqual([{ id: 'b', x: 1, z: 1, r: 1 }]);
  });
});
