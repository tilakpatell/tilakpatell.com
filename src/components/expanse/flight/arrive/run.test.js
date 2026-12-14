import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { createArrivalRun } from './run.js';
import { forgetGivenUp } from './prepare.js';
import { clearingOf } from './plan.js';

const hills = (x, z) => 40 * Math.sin(x / 300) * Math.cos(z / 250) + 60;
const SPEC = { id: 'e:1,2:3:0', seed: 77, palette: { low: '#776655' }, water: null };
const LANDING = { start: [0, 0], yaw: 0, chart: null };

// the flight's ground as the run reads it: `fine` whether the finest leaves are in round the focus
function groundOf({ fine = true } = {}) {
  return { update: vi.fn(), depthUnder: () => (fine ? 9 : -1), stats: () => ({ under: fine, holes: fine ? 0 : 3, leaves: 40 }) };
}
const quick = (ms) => new Promise((done) => setTimeout(done, Math.min(ms, 40)));
const make = (o = {}) =>
  createArrivalRun({ want: 'crash', spec: SPEC, landing: LANDING, ground: groundOf(), groundAt: hills, flown: { ready: Promise.resolve(true) }, renderer: null, scene: new THREE.Group(), tier: 'mid', ...o });

describe('the arrival in the flight: readied, or the old start', () => {
  beforeEach(() => forgetGivenUp());

  it('is none unless the dive asked for one, with somewhere to start', () => {
    expect(make({ want: null })).toBeNull();
    expect(make({ want: 'film' })).toBeNull();
    expect(make({ landing: null })).toBeNull();
  });

  it('readies a crash on the ground drawn, its strike held, and draws its puffs in the scene', async () => {
    const scene = new THREE.Group();
    const ground = { ...groundOf(), clear: vi.fn() };
    const run = make({ scene, ground });
    const log = vi.spyOn(console, 'info').mockImplementation(() => {});
    const a = await run.ready({ wait: quick });
    log.mockRestore();
    expect(a?.kind).toBe('crash');
    expect(run.info()).toMatchObject({ want: 'crash', kind: 'crash', given: null });
    // (its plough and rest cleared of clutter: set as it was planned, and again as it was made again)
    expect(ground.clear).toHaveBeenCalledTimes(2);
    expect(ground.clear.mock.calls.at(-1)[0]).toEqual(clearingOf(a));
    expect(scene.getObjectByName('flight-arrival')).toBeTruthy();
    // (streamed round the strike while it falls, round the ship once it has handed over)
    const ship = { x: 0, y: 900, z: 0 };
    expect(run.focus(ship, 'arrive')).toMatchObject({ x: a.hit[0], z: a.hit[1] });
    expect(run.focus(ship, 'down')).toBe(ship);
    run.dispose();
    expect(scene.getObjectByName('flight-arrival')).toBeUndefined();
  });

  it('gives the arrival up when the strike’s finest ground never comes: the old start, said once, the asking stopped', async () => {
    const ground = groundOf({ fine: false });
    const run = make({ ground });
    const log = vi.spyOn(console, 'info').mockImplementation(() => {});
    const a = await run.ready({ wait: quick });
    expect(a).toBeNull();
    expect(run.arrival).toBeNull();
    expect(run.info().given).toMatch(/took over/);
    expect(log).toHaveBeenCalledTimes(1);
    log.mockRestore();
    // (given up, the strike is no longer asked for)
    const n = ground.update.mock.calls.length;
    await new Promise((done) => setTimeout(done, 80));
    expect(ground.update.mock.calls.length).toBeLessThanOrEqual(n + 1);
  });

  it('gives it up when the hull never comes, readies a calm dive set down on its site, and one flown on over the sea', async () => {
    const run = make({ want: 'smooth', flown: { ready: new Promise(() => {}) } });
    const log = vi.spyOn(console, 'info').mockImplementation(() => {});
    expect(await run.ready({ wait: quick })).toBeNull();
    expect(run.info().given).toBe('the arrival took over 4000 ms, at hull');
    log.mockRestore();
    // (a calm dive set down: its site's ground in and cleared, as a crash's strike, drawn with no furrow)
    const scene = new THREE.Group();
    const ground = { ...groundOf(), clear: vi.fn() };
    const set = make({ want: 'smooth', ground, scene });
    const s = await set.ready({ wait: quick });
    expect(s?.kind).toBe('land');
    expect(set.info().given).toBeNull();
    expect(ground.clear).toHaveBeenCalledTimes(2);
    expect(ground.clear.mock.calls.at(-1)[0]).toEqual(clearingOf(s));
    expect(scene.getObjectByName('landing:puffs')).toBeTruthy();
    expect(scene.getObjectByName('landing:furrow')).toBeUndefined();
    expect(set.focus({ x: 0, y: 900, z: 0 }, 'arrive')).toMatchObject({ x: s.hit[0], z: s.hit[1] });
    // (one flown on, over the sea: no site; it waits for no strike, only for its first pose's ground whole)
    const smooth = make({ want: 'smooth', ground: groundOf(), spec: { ...SPEC, water: { level: 0 } }, groundAt: () => -40 });
    const a = await smooth.ready({ wait: quick });
    expect(a?.kind).toBe('smooth');
    expect(smooth.info().given).toBeNull();
  });

  it('lets its drawing go a while after the hand-over, or once the ship is far from it', async () => {
    const scene = new THREE.Group();
    const run = make({ scene });
    await run.ready({ wait: quick });
    const at = [0, 0, 0];
    run.step(0.016, at, { t: 1, camera: null });
    expect(run.info().drawn).toBe(true);
    const near = { x: run.info().hit[0], z: run.info().hit[1] };
    for (let i = 0; i < 99; i++) run.step(1, at, null, near);
    expect(run.info().drawn).toBe(true);
    run.step(2, at, null, near);
    expect(run.info().drawn).toBe(false);
    expect(scene.getObjectByName('flight-arrival')).toBeUndefined();
    const far = make();
    await far.ready({ wait: quick });
    far.step(0.016, at, null, { x: far.info().hit[0] + 6000, z: far.info().hit[1] });
    expect(far.info().drawn).toBe(false);
  });

  it('throws a skim’s spray in the puffs alone, its last puffs played out after the hand-over, none calmed', async () => {
    const sea = () => -40;
    const WET = { ...SPEC, water: { level: 0, colour: '#204060' } };
    const scene = new THREE.Group();
    const compile = vi.fn();
    const run = make({ scene, spec: WET, groundAt: sea, tier: 'low', compile });
    const a = await run.ready({ wait: quick });
    expect(a?.kind).toBe('skim');
    expect(compile).toHaveBeenCalledTimes(1);
    const puffs = scene.getObjectByName('landing:puffs');
    expect(puffs).toBeTruthy();
    expect(scene.getObjectByName('landing:furrow')).toBeUndefined();
    let bottom = 0;
    while (a.at(bottom).beat !== 'skim') bottom += 0.05;
    const at = [0, 0, 0];
    run.step(0.016, at, { t: bottom + 1, camera: null });
    expect(puffs.count).toBeGreaterThan(10);
    expect(puffs.count).toBeLessThanOrEqual(60);
    expect(run.info().drawn).toBe(true);
    run.step(0.5, at, null);
    expect(run.info().drawn).toBe(true);
    for (let i = 0; i < 4; i++) run.step(0.5, at, null);
    expect(run.info().drawn).toBe(false);
    expect(scene.getObjectByName('flight-arrival')).toBeUndefined();
    const calm = make({ scene: new THREE.Group(), spec: WET, groundAt: sea, reduced: true });
    const log = vi.spyOn(console, 'info').mockImplementation(() => {});
    // (calmed, a skim is none: the flight starts level, as it always has, and throws nothing)
    expect(await calm.ready({ wait: quick })).toBeNull();
    log.mockRestore();
    expect(calm.info().drawn).toBe(false);
  });

  it('holds the camera while the arrival gives one, then lets it go once, snapped', async () => {
    const run = make();
    await run.ready({ wait: quick });
    const at = [100, 0, 100];
    const held = run.step(0.016, at, { t: 1, camera: { at: [110, 50, 120], look: [100, 40, 90], fov: 56 } });
    expect(held.look.pos).toEqual([10, 50, 20]);
    expect(held.look.near).toBe(1);
    expect(run.step(0.016, at, null)).toMatchObject({ look: null, snap: true, dt: 0.016 });
    expect(run.step(0.016, at, null)).toMatchObject({ look: null, snap: false });
    // (while it flies, the chase eases by the arrival's own seconds, however long the frame was capped to)
    run.step(0.05, at, { t: 2, camera: null });
    expect(run.step(0.05, at, { t: 2.4, camera: null }).dt).toBeCloseTo(0.4, 6);
  });
});
