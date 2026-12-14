import { describe, expect, it, vi } from 'vitest';
import { orbitAt } from '../../expanse/shared/orbits';

// (what is drawn and heard is three.js and Web Audio: stood in for here, so the play's own rules run in Node)
vi.mock('./bursts', () => ({ createBursts: () => ({ impact() {}, shatter() {}, swallow() {}, vapour() {}, update: () => false, dispose() {} }) }));
vi.mock('./rays', () => ({ createRays: () => ({ arcs() {}, beam() {}, hold() {}, payload() {}, heat() {}, shards() {}, update: () => false, dispose() {} }) }));
vi.mock('./craters', () => ({ createCraters: () => ({ sync() {}, count: () => 0, dispose() {} }) }));
vi.mock('./novae', () => ({ createNovae: () => ({ blow() {}, update: () => false, dispose() {} }) }));
vi.mock('./sounds', () => {
  const none = () => {};
  return { boom: none, shatter: none, swallow: none, vapour: none, nova: none, launch: none, lift: none, fling: none, ready: none, refuse: none, sight: none, hum: () => ({ level: none, stop: none }) };
});

const { createPlanetPlay } = await import('./play');

// A system made by hand, as cosmos.test.js's: a star of 200 at the middle and a rock world of 40 on the
// generator's law at an orbit of 1500; at the shared clock's 0 it is at its `at`.
const revs = (orbit) => Math.max(1, Math.round(4 * 64 * (1000 / orbit) ** 1.5)) / 64;
const row = { id: 'S:1', name: 'Testworld', at: [1500, 0, 0], centre: [0, 0, 0], revs: revs(1500), radius: 40, type: 'rock', moonList: [] };
const system = { id: 'S', at: [0, 0, 0], reach: 3000, seed: 1, star: { size: 200, class: 'G' }, planets: [row] };
const T = 0;
const NOSE = [0, 0, -1];
const memory = () => {
  const m = new Map();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) };
};
const play = (crew, { ship = { x: 1500, y: 0, z: 300 }, emit = () => {} } = {}) => {
  const world = { kind: 'planet', row, planet: null, system, solid: { at: orbitAt(row, T) }, body: { group: null }, ready: true, gone: false };
  // (the star as near.js lists it: its system with it, so the vaporiser can aim at it)
  const star = { id: system.id, at: system.at, r: system.star.size, system };
  const p = createPlanetPlay({ parent: null, universe: 'test', bodies: () => [world], stars: () => [star], storage: memory(), emit });
  p.setCrew(crew);
  // (by default the ship 300 off the world, its nose on it)
  p.step(0, T, ship, NOSE);
  return { p, ship };
};
// B twice: the sight opened, then the power used on what it's locked on to
const fire = (p) => {
  expect(p.press()).toMatchObject({ ok: true, open: true });
  return p.press();
};

describe('the planet powers played', () => {
  it('flies Han’s payload in and sets it off on the world: a crater, and the world knocked off its orbit', () => {
    const { p, ship } = play('falcon');
    expect(fire(p)).toMatchObject({ ok: true, id: 'payload' });
    expect(p.debug.act()).not.toBe(null);
    let t = T;
    for (let i = 0; i < 600 && p.debug.act(); i++) p.step(1 / 30, (t += 1 / 30), ship, NOSE);
    expect(p.debug.act()).toBe(null);
    const rec = p.cosmos.record(row.id);
    expect(rec?.craters).toHaveLength(1);
    expect(['loose', 'gone']).toContain(rec.mode);
    expect(p.debug.arms()).toMatchObject({ uses: 1, active: false });
  });

  it('heats the world under Rick’s beam while the nose stays on it', () => {
    const { p, ship } = play('cruiser');
    expect(fire(p)).toMatchObject({ ok: true, id: 'vaporiser' });
    let t = T;
    for (let i = 0; i < 30; i++) p.step(1 / 30, (t += 1 / 30), ship, NOSE);
    expect(p.cosmos.record(row.id).heat).toBeGreaterThan(0);
  });

  it('refuses a press with no world before the nose, and spends nothing', () => {
    const { p, ship } = play('falcon');
    p.step(0, T, ship, [0, 0, 1]);
    expect(p.press()).toMatchObject({ ok: true, open: true });
    expect(p.press()).toMatchObject({ ok: false, why: 'none' });
    expect(p.debug.arms().uses).toBe(2);
    expect(p.sighting()).toBe(true);
  });

  it('opens the attack sight on the first press, spending nothing, and shuts it on Esc', () => {
    const said = [];
    const { p } = play('falcon', { emit: (e) => said.push(e.what) });
    expect(p.sighting()).toBe(false);
    expect(p.press()).toMatchObject({ ok: true, id: 'payload', open: true });
    expect(p.sighting()).toBe(true);
    expect(p.debug.act()).toBe(null);
    expect(p.debug.arms().uses).toBe(2);
    expect(said).toContain('aim');
    expect(p.close()).toBe(true);
    expect(p.sighting()).toBe(false);
    expect(p.close()).toBe(false);
    // (opened with none left, it opens to say when the next is back, and the next press is refused)
    p.debug.arms().uses = 0;
    p.press();
    expect(p.press()).toMatchObject({ ok: false, why: 'empty' });
  });

  it('shuts the sight when the power it fired is over, or something stops it', () => {
    const { p, ship } = play('cruiser');
    fire(p);
    expect(p.sighting()).toBe(true);
    p.press(); // (B again: the beam stopped)
    expect(p.debug.act()).toBe(null);
    expect(p.sighting()).toBe(false);
    p.press();
    p.cancel(); // (a jump, a crash, the nav map)
    expect(p.sighting()).toBe(false);
    expect(ship).toBeTruthy();
  });

  it('locks Rick’s beam on to a sun, heats it, and blows it: the star gone and its world thrown', () => {
    // (the ship off the star's far side from the world, its nose on the star)
    const said = [];
    const { p, ship } = play('cruiser', { ship: { x: 0, y: 0, z: 1200 }, emit: (e) => said.push(e.why) });
    expect(p.debug.target()).toBe(system.id);
    expect(fire(p)).toMatchObject({ ok: true, id: 'vaporiser' });
    expect(p.debug.act()).toMatchObject({ star: true, id: system.id });
    let t = T;
    for (let i = 0; i < 30 * 40 && p.debug.act(); i++) p.step(1 / 30, (t += 1 / 30), ship, NOSE);
    expect(p.cosmos.sun(system.id).mode).toBe('gone');
    expect(p.cosmos.record(row.id).mode).not.toBe('orbit');
    p.draw(1 / 30, null);
    expect(said).toContain('nova');
    // (a gone star is no target)
    expect(p.cosmos.star(system)).toMatchObject({ gone: true });
  });

  it('keeps every other crew’s power off the suns', () => {
    const { p } = play('falcon', { ship: { x: 0, y: 0, z: 1200 } });
    expect(p.debug.target()).toBe(null);
  });

  it('breaks a world the Maw tears up near the ship, and says so; not far off, not as it re-forms, not with motion reduced', () => {
    const notes = [];
    const shakes = [];
    const make = (reduced) => {
      const world = { kind: 'planet', row, planet: null, system, solid: { at: orbitAt(row, T) }, body: { group: null }, ready: true, gone: false, swatch: '#887766' };
      const p = createPlanetPlay({ parent: null, universe: 'test', reduced, bodies: () => [world], storage: memory(), note: (text) => notes.push(text), shake: (k) => shakes.push(k) });
      p.step(0, T, { x: 1500, y: 0, z: 300 }, NOSE);
      return p;
    };
    const p = make(false);
    p.tear({ id: row.id, at: [1500, 0, 0], r: 40, torn: true });
    expect(notes).toEqual(['Testworld was torn up by the Maw']);
    expect(shakes.length).toBe(1);
    expect(shakes[0]).toBeGreaterThan(0);
    p.tear({ id: row.id, at: [1500, 0, 0], r: 40, torn: false });
    p.tear({ id: row.id, at: [1e6, 0, 0], r: 40, torn: true });
    make(true).tear({ id: row.id, at: [1500, 0, 0], r: 40, torn: true });
    expect(notes.length).toBe(1);
    expect(shakes.length).toBe(1);
    // (a star it tears up near the ship goes, named; a thing breaks up unnamed; neither as it comes back)
    p.tear({ id: 'E:1,0:3', at: [1500, 0, 0], r: 40, torn: true, kind: 'star', name: 'Ledex' });
    p.tear({ id: 'E:1,0:3', at: [1500, 0, 0], r: 40, torn: true, kind: 'star' });
    p.tear({ id: 'E:1,0:w9', at: [1500, 0, 0], r: 9000, torn: true, kind: 'thing' });
    p.tear({ id: 'E:1,0:w9', at: [1500, 0, 0], r: 9000, torn: false, kind: 'thing' });
    expect(notes).toEqual(['Testworld was torn up by the Maw', 'Ledex was torn up by the Maw', 'A star was torn up by the Maw']);
    expect(shakes.length).toBe(4);
  });
});
