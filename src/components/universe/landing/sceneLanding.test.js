import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { LANDABLE, airTop } from '../entry';
import { SHIP, headingTo, spawn } from '../ship';
import { createSceneLanding } from './sceneLanding';

const MAP = { width: 4, height: 2, rgba: new Uint8Array(32), relief: null };

// a build that makes a body as buildBody would hand it back: a group, a radius and a dispose
// (`freed`, its own dispose, kept aside: the landing wraps the one it hands back)
const fakeBuild = () =>
  vi.fn((look, opts) => {
    const freed = vi.fn();
    return { look, opts, group: new THREE.Group(), radius: opts.r, dispose: freed, freed };
  });
// a link (the face the scene is handed) whose every map is the one given
const fakeLink = (map = Promise.resolve(MAP)) => ({ orbit: vi.fn(() => ({ map, glow: false })), dispose: vi.fn() });
const later = () => {
  let settle;
  const promise = new Promise((resolve, reject) => (settle = { resolve, reject }));
  return { promise, ...settle };
};
const tick = () => new Promise((r) => setTimeout(r, 0));

const planetOf = { id: 'E:1,0:3:0', row: { id: 'E:1,0:3:0', type: 'rock' }, system: { id: 'E:1,0:3' } };
const moonOf = { id: 'E:1,0:3:0:m0', row: { id: 'E:1,0:3:0:m0' }, system: planetOf.system, planet: planetOf.row };

const deps = (o = {}) => {
  const state = { ship: { ...spawn(null), x: 0, y: 0, z: 0 } };
  return {
    state,
    map: new THREE.Group(),
    workers: null,
    tier: 'mid',
    small: false,
    reduced: false,
    ship: () => state.ship,
    setShip: (s) => (state.ship = s),
    busy: () => false,
    dropAuto: vi.fn(),
    invalidate: vi.fn(),
    link: fakeLink(),
    ...o,
  };
};

describe('the scene’s landings: generated planets in their orbit maps', () => {
  it('dresses a generated planet and a moon in their orbit maps, and nothing else', () => {
    const d = deps();
    const landing = createSceneLanding(d);
    const build = fakeBuild();
    landing.dress('moon-dust', { r: 30, of: planetOf }, build);
    expect(build).toHaveBeenCalledTimes(1);
    expect(d.link.orbit).toHaveBeenCalledWith(planetOf);
    expect(build.mock.calls[0][0]).toBe('moon-dust');
    expect(build.mock.calls[0][1]).toEqual({ r: 30, of: planetOf, orbit: d.link.orbit.mock.results[0].value });
    landing.dress('moon-grey', { r: 6, small: true, of: moonOf }, build);
    expect(build.mock.calls[1][1].orbit).toBe(d.link.orbit.mock.results[1].value);
    expect(build.mock.calls[1][1].small).toBe(true);
    // (a body with no context, a fandom planet's or a hand-named look's: no orbit asked for)
    landing.dress('hoth', { r: 4, small: true }, build);
    expect(d.link.orbit).toHaveBeenCalledTimes(2);
    expect(build.mock.calls[2][1]).toEqual({ r: 4, small: true });
    // (a giant, which the link gives no map: built as it was)
    d.link.orbit.mockReturnValueOnce(null);
    landing.dress('yavin', { r: 60, of: { ...planetOf, id: 'E:1,0:3:1' } }, build);
    expect('orbit' in build.mock.calls[3][1]).toBe(false);
    // (and with no flight to lend one, none at all, the body still kept)
    const bare = createSceneLanding(deps({ link: null }));
    const b2 = fakeBuild();
    const body = bare.dress('moon-dust', { r: 30, of: planetOf }, b2);
    expect(b2.mock.calls[0][1]).toEqual({ r: 30, of: planetOf });
    expect(bare.bodies()).toEqual([{ id: planetOf.id, of: planetOf, body }]);
  });

  it('builds with the build it is handed', () => {
    const landing = createSceneLanding(deps());
    const one = fakeBuild();
    const two = fakeBuild();
    const a = landing.dress('moon-dust', { r: 30, of: planetOf }, one);
    const b = landing.dress('moon-grey', { r: 6, small: true, of: moonOf }, two);
    expect(one).toHaveBeenCalledTimes(1);
    expect(two).toHaveBeenCalledTimes(1);
    expect(a.opts.r).toBe(30);
    expect(b.opts.r).toBe(6);
    // (it wraps its caller's build, so the universe never imports the galaxy's bodies here)
    const source = readFileSync(new URL('./sceneLanding.js', import.meta.url), 'utf8');
    expect(source).not.toMatch(/from\s+['"][^'"]*galaxy\//);
  });

  it('keeps a registry of what it built, and lets go on dispose', () => {
    const landing = createSceneLanding(deps());
    const build = fakeBuild();
    const p = landing.dress('moon-dust', { r: 30, of: planetOf }, build);
    const m = landing.dress('moon-grey', { r: 6, small: true, of: moonOf }, build);
    landing.dress('hoth', { r: 4 }, build); // (no context: not kept)
    expect(landing.bodies()).toEqual([
      { id: planetOf.id, of: planetOf, body: p },
      { id: moonOf.id, of: moonOf, body: m },
    ]);
    p.dispose();
    expect(p.freed).toHaveBeenCalledTimes(1);
    expect(landing.bodies().map((e) => e.id)).toEqual([moonOf.id]);
    // (a body built again under the same id, the old one let go after: the new one stays)
    const again = landing.dress('moon-grey', { r: 6, small: true, of: moonOf }, build);
    m.dispose();
    expect(landing.bodies()).toEqual([{ id: moonOf.id, of: moonOf, body: again }]);
  });

  it('lets everything go when the scene does', () => {
    const d = deps();
    const landing = createSceneLanding(d);
    const build = fakeBuild();
    landing.dress('moon-dust', { r: 30, of: planetOf }, build);
    landing.dress('moon-grey', { r: 6, small: true, of: moonOf }, build);
    landing.dispose();
    expect(d.link.dispose).toHaveBeenCalledTimes(1);
    expect(landing.bodies()).toEqual([]);
    landing.dispose(); // (twice is harmless)
    expect(d.link.dispose).toHaveBeenCalledTimes(1);
    expect(() => createSceneLanding(deps({ link: null })).dispose()).not.toThrow();
  });

  it('says how many maps are still baking', async () => {
    const one = later();
    const two = later();
    const d = deps();
    d.link.orbit.mockReturnValueOnce({ map: one.promise, glow: false }).mockReturnValueOnce({ map: two.promise, glow: true });
    const landing = createSceneLanding(d);
    const build = fakeBuild();
    landing.dress('moon-dust', { r: 30, of: planetOf }, build);
    landing.dress('moon-grey', { r: 6, small: true, of: moonOf }, build);
    expect(landing.pending()).toBe(2);
    expect(landing.debug.pending()).toBe(2);
    one.resolve(MAP);
    await tick();
    expect(landing.pending()).toBe(1);
    two.reject(new Error('the worker went')); // (a bake that fails settles too)
    await tick();
    expect(landing.pending()).toBe(0);
    // (a map already in hand, or none, is never pending)
    d.link.orbit.mockReturnValueOnce({ map: MAP, glow: false }).mockReturnValueOnce({ map: null, glow: false });
    landing.dress('moon-dust', { r: 30, of: { ...planetOf, id: 'E:1,0:3:2' } }, build);
    landing.dress('moon-dust', { r: 30, of: { ...planetOf, id: 'E:1,0:3:3' } }, build);
    expect(landing.pending()).toBe(0);
  });

  it('says when every map in is worn whole, for a measure to wait on', async () => {
    const one = later();
    const d = deps();
    d.link.orbit.mockReturnValueOnce({ map: one.promise, glow: false }).mockReturnValueOnce({ map: Promise.resolve(null), glow: false });
    const landing = createSceneLanding(d);
    let k = 0; // (how far the map is in: the body's orbitIn, buildBody's)
    const build = vi.fn((look, opts) => ({ group: new THREE.Group(), dispose: vi.fn(), orbitIn: () => (opts.of.id === planetOf.id ? k : 0) }));
    const body = landing.dress('moon-dust', { r: 30, of: planetOf }, build);
    landing.dress('moon-grey', { r: 6, small: true, of: moonOf }, build); // (its map never comes: it stays procedural)
    expect(landing.debug.settled()).toBe(false); // (still baking)
    one.resolve(MAP);
    await tick();
    expect(landing.pending()).toBe(0);
    expect(landing.debug.settled()).toBe(false); // (in, but fading)
    k = 0.5;
    expect(landing.debug.settled()).toBe(false);
    k = 1;
    expect(landing.debug.settled()).toBe(true);
    body.dispose();
    k = 0;
    expect(landing.debug.settled()).toBe(true); // (a body gone is waited on no more)
    expect(createSceneLanding(deps({ link: null })).debug.settled()).toBe(true);
  });

  it('still puts the ship outside a fandom planet’s air for a script', () => {
    const p = LANDABLE.find((o) => o.id === 'marvel');
    expect(p).toBeTruthy();
    const d = deps();
    const landing = createSceneLanding(d);
    expect(landing.debug.diveAt('marvel')).toBe(true);
    const s = d.state.ship;
    expect(Math.hypot(s.x - p.at[0], s.z - p.at[2])).toBeCloseTo(airTop(p) + 0.6, 9);
    expect(s.y).toBe(p.at[1]);
    expect(s.heading).toBeCloseTo(headingTo(p.at[0] - s.x, p.at[2] - s.z), 9);
    expect(s.speed).toBe(SHIP.cruise);
    expect([s.pitch, s.bank, s.vy, s.lift]).toEqual([0, 0, 0, 0]);
    expect(d.dropAuto).toHaveBeenCalledTimes(1);
    expect(d.invalidate).toHaveBeenCalledTimes(1);
    // (from the way it's told, at the speed it's told)
    expect(landing.debug.diveAt('marvel', 2, [0, 0, -3])).toBe(true);
    expect(d.state.ship.z).toBeCloseTo(p.at[2] - (airTop(p) + 0.6), 9);
    expect(d.state.ship.speed).toBe(2);
    // (not while it's busy: on foot, or crashing; not a planet with no air; not with no ship)
    const held = d.state.ship;
    const busy = createSceneLanding({ ...d, busy: () => true });
    expect(busy.debug.diveAt('marvel')).toBe(false);
    expect(landing.debug.diveAt('nowhere')).toBe(false);
    expect(d.state.ship).toBe(held);
    d.state.ship = null;
    expect(landing.debug.diveAt('marvel')).toBe(false);
  });
});
