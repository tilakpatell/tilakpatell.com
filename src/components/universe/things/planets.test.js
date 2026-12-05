import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { fullSector, orbitAt, UNIVERSE } from '../../expanse/shared/gen';
import { FINE, ORBIT_CYCLE } from '../../expanse/gen/orbits';
import { planetTraits } from '../places/cards';
import { SURVEY_KEY, addSurvey, hazardOf, loadSurveys, promptOf, saveSurveys, surveyPay, verbAt } from '../../../lib/space/planetPlay.js';
import { THINGS } from '../words';
import { createLedger } from './rules';
import { createThingPlay } from './index';

const memStore = () => {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), m };
};

describe('playing a planet', () => {
  const sector = fullSector(UNIVERSE, 3, 0, 1);
  const sys = sector.systems.find((s) => s.planets.length);
  const p = sys.planets[0];

  it('surveys it once from orbit, pays by what it has, and keeps it in the log', () => {
    const store = memStore();
    const paid = [];
    const said = [];
    const play = createThingPlay({ sectors: () => [sector], pay: (w, n) => paid.push([w, n]), say: (t) => said.push(t), store });
    const t = 0;
    const at = orbitAt(p, t);
    const state = { ship: { x: at[0] + p.radius * 2, y: at[1], z: at[2] }, clock: 0, shield: 100 };
    play.update(state, 0.3, t);
    expect(play.near()).toMatchObject({ id: p.id, kind: 'planet', verb: 'survey' });
    expect(play.press(state)).toBe(true);
    const tr = planetTraits(p, sys);
    expect(paid).toEqual([['found', surveyPay(tr)]]);
    expect(said.at(-1)).toContain(`Surveyed ${p.name}`);
    expect(loadSurveys(store)).toEqual([p.id]);
    play.update(state, 0.3, t);
    expect(play.near()?.verb ?? null).toBe(tr.anomaly ? 'probe' : null);
  });

  // (the scene draws its planets, parks a trip on them and lists them at its own clock, state.spaceT, which
  // stands at 0 for a visitor who asks for less motion: a planet is played where it's drawn, not where real
  // time would have it)
  it('plays a planet where it is drawn at the clock it’s handed, 0 for less motion', () => {
    // (seconds, as a Date.now() / 1000 is: half its year past the start of the law's cycles, so half way round)
    const real = ORBIT_CYCLE * FINE * 429 + ORBIT_CYCLE / p.revs / 2;
    const at = orbitAt(p, 0);
    expect(Math.hypot(...orbitAt(p, real).map((v, i) => v - at[i]))).toBeGreaterThan(p.radius * 7 + 400); // (out of reach there)
    const state = () => ({ ship: { x: at[0] + p.radius * 2, y: at[1], z: at[2] }, clock: 0, shield: 100 });
    const still = createThingPlay({ sectors: () => [sector], pay: () => {} });
    still.update(state(), 0.3, 0);
    expect(still.near()).toMatchObject({ id: p.id, kind: 'planet', verb: 'survey' });
    const timed = createThingPlay({ sectors: () => [sector], pay: () => {} });
    timed.update(state(), 0.3, real);
    expect(timed.near()).toBeNull();
    // (the scene's wiring, read from its source as other scene wiring is pinned: its clock, never Date.now())
    const scene = readFileSync(new URL('../scene.js', import.meta.url), 'utf8');
    const calls = scene.split('\n').filter((line) => line.includes('thingPlay.update('));
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatch(/thingPlay\.update\(state, dt, state\.spaceT\);/);
  });

  // (the scene has one note, and a resume by a planet would have its key cut the first minute's line, "Back where you
  // left off…", short, or the line cut the key, said once: while a note that mustn't be cut is up, the key waits)
  it('holds a new planet’s key while the scene’s note is not to be cut, and says it once that’s down', () => {
    const said = [];
    let held = true;
    const play = createThingPlay({ sectors: () => [sector], pay: () => {}, say: (t) => said.push(t), noteHeld: () => held });
    const at = orbitAt(p, 0);
    const state = { ship: { x: at[0] + p.radius * 2, y: at[1], z: at[2] }, clock: 0, shield: 100 };
    play.update(state, 0.3, 0);
    expect(play.near()).toMatchObject({ id: p.id, verb: 'survey' }); // (in reach, and E works all the while)
    play.update(state, 0.3, 0);
    expect(said).toEqual([]);
    held = false;
    play.update(state, 0.3, 0);
    expect(said).toEqual([THINGS.prompt('survey', p.name)]);
    play.update(state, 0.3, 0);
    expect(said).toHaveLength(1); // (said once)
    // (out of reach before the note is down: owed no more)
    const gone = [];
    let up = true;
    const away = createThingPlay({ sectors: () => [sector], pay: () => {}, say: (t) => gone.push(t), noteHeld: () => up });
    away.update(state, 0.3, 0);
    away.update({ ...state, ship: { x: at[0] + p.radius * 40 + 2000, y: at[1], z: at[2] } }, 0.3, 0);
    up = false;
    away.update({ ...state, ship: { x: at[0] + p.radius * 40 + 2000, y: at[1], z: at[2] } }, 0.3, 0);
    expect(gone).toEqual([]);
  });

  it('asks for the anomaly once it’s surveyed, and for nothing after', () => {
    const ledger = createLedger();
    const tr = { anomaly: { id: 'song' }, tags: ['anomaly'] };
    expect(verbAt(tr, ledger, 'x')).toBe('survey');
    ledger.pay('x:survey', 1, 1);
    expect(verbAt(tr, ledger, 'x')).toBe('probe');
    ledger.pay('x:probe', 1, 1);
    expect(verbAt(tr, ledger, 'x')).toBe(null);
  });

  it('keeps the log once each, newest last, and a broken store is no log', () => {
    expect(addSurvey(addSurvey(['a', 'b'], 'a'), 'c')).toEqual(['b', 'a', 'c']);
    const bad = { getItem: () => '{nope', setItem: () => { throw new Error('full'); } };
    expect(loadSurveys(bad)).toEqual([]);
    expect(() => saveSurveys(bad, ['a'])).not.toThrow();
    expect(SURVEY_KEY).toBe('tp-surveys');
  });
});

describe('what the HUD reads of a planet', () => {
  it('a hazard as a warning or a danger, and pirates as none', () => {
    expect(hazardOf({ hazard: { id: 'heat', level: 1 } })).toEqual({ id: 'heat', level: 'warn', n: 1 });
    expect(hazardOf({ hazard: { id: 'heat', level: 3 } })).toEqual({ id: 'heat', level: 'danger', n: 3 });
    expect(hazardOf({ hazard: { id: 'pirates', level: 2 } })).toBe(null);
    expect(hazardOf({ hazard: null })).toBe(null);
  });
  it('the key and what it does now', () => {
    const ledger = createLedger();
    expect(promptOf({ tags: [] }, ledger, 'p')).toEqual({ key: 'E', verb: 'survey' });
    ledger.pay('p:survey', 1, 1);
    expect(promptOf({ tags: [] }, ledger, 'p')).toBe(null);
  });
});

describe('harvesting a planet', () => {
  it('offers it once surveyed, with a hold to fill, and says what the market says', () => {
    const sector = fullSector(UNIVERSE, 3, 0, 1);
    const sys = sector.systems.find((s) => s.planets.length);
    const p = sys.planets[0];
    const said = [];
    const reap = (o) => (o.id === p.id ? 'Into the hold: 3 iron' : null);
    reap.ready = () => true;
    const play = createThingPlay({ sectors: () => [sector], pay: () => {}, say: (t) => said.push(t), reap });
    const at = orbitAt(p, 0);
    const state = { ship: { x: at[0] + p.radius * 2, y: at[1], z: at[2] }, clock: 0, shield: 100 };
    const ledger = play.ledger;
    ledger.pay(`${p.id}:survey`, 1, 1);
    ledger.pay(`${p.id}:probe`, 1, 1);
    play.update(state, 0.3, 0);
    expect(play.near()).toMatchObject({ id: p.id, verb: 'harvest' });
    expect(play.press(state)).toBe(true);
    expect(said.at(-1)).toBe('Into the hold: 3 iron');
    expect(verbAt({ tags: [], resources: [{ id: 'iron', amount: 1 }] }, ledger, p.id)).toBe(null);
  });
});
