import { describe, expect, it, vi } from 'vitest';
import { orbitAt } from '../../expanse/shared/orbits';

// (what is drawn and heard is three.js and Web Audio: stood in for here, so the play's own rules run in Node)
vi.mock('./bursts', () => ({ createBursts: () => ({ impact() {}, shatter() {}, swallow() {}, vapour() {}, update: () => false, dispose() {} }) }));
vi.mock('./rays', () => ({ createRays: () => ({ arcs() {}, beam() {}, hold() {}, payload() {}, heat() {}, shards() {}, update: () => false, dispose() {} }) }));
vi.mock('./craters', () => ({ createCraters: () => ({ sync() {}, count: () => 0, dispose() {} }) }));
vi.mock('./sounds', () => {
  const none = () => {};
  return { boom: none, shatter: none, swallow: none, vapour: none, launch: none, lift: none, fling: none, ready: none, refuse: none, hum: () => ({ level: none, stop: none }) };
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
const play = (crew) => {
  const world = { kind: 'planet', row, planet: null, system, solid: { at: orbitAt(row, T) }, body: { group: null }, ready: true, gone: false };
  const p = createPlanetPlay({ parent: null, universe: 'test', bodies: () => [world], storage: memory() });
  p.setCrew(crew);
  // (the ship 300 off the world, its nose on it)
  const ship = { x: 1500, y: 0, z: 300 };
  p.step(0, T, ship, NOSE);
  return { p, ship };
};

describe('the planet powers played', () => {
  it('flies Han’s payload in and sets it off on the world: a crater, and the world knocked off its orbit', () => {
    const { p, ship } = play('falcon');
    expect(p.press()).toMatchObject({ ok: true, id: 'payload' });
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
    expect(p.press()).toMatchObject({ ok: true, id: 'vaporiser' });
    let t = T;
    for (let i = 0; i < 30; i++) p.step(1 / 30, (t += 1 / 30), ship, NOSE);
    expect(p.cosmos.record(row.id).heat).toBeGreaterThan(0);
  });

  it('refuses a press with no world before the nose, and spends nothing', () => {
    const { p, ship } = play('falcon');
    p.step(0, T, ship, [0, 0, 1]);
    expect(p.press()).toMatchObject({ ok: false, why: 'none' });
    expect(p.debug.arms().uses).toBe(2);
  });
});
