import * as THREE from 'three';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SECTOR } from '../../lib/space/address';

const stub = vi.hoisted(() => ({ setSystem: vi.fn(), setRatio: vi.fn(), setDeep: vi.fn(), prepare: vi.fn(() => Promise.resolve()), bake: vi.fn(), dispose: vi.fn(), seed: 17.5, noise: 'NOISE' }));
const band = vi.hoisted(() => ({ parts: 2, prepare: vi.fn(() => Promise.resolve()), bake: vi.fn(), bakeFace: vi.fn(), setVantage: vi.fn(), setGas: vi.fn(), setDeep: vi.fn(), dispose: vi.fn() }));
const stars = vi.hoisted(() => ({ setRatio: vi.fn(), setVantage: vi.fn(), setPlace: vi.fn(), dispose: vi.fn() }));
const gas = vi.hoisted(() => ({ key: null, drew: vi.fn(() => false), setSlow: vi.fn(), prepare: vi.fn(() => Promise.resolve()), want: vi.fn(), step: vi.fn(), finish: vi.fn(), shown: vi.fn(), textures: vi.fn(() => ({ a: 'A', b: 'B', mix: 0.5 })), dispose: vi.fn() }));
vi.mock('../galaxy/sky', () => ({ createSky: vi.fn(() => stub) }));
vi.mock('./sky', () => ({ createBand: vi.fn(() => band) }));
vi.mock('./sky/gasPass', () => ({ createGasPass: vi.fn(() => gas) }));
vi.mock('./sky/starField', () => ({ createStarField: vi.fn(() => stars) }));
const { createSky } = await import('../galaxy/sky');
const { RIM, coreBearing, systemById } = await import('../galaxy/systems');
const { createBand } = await import('./sky');
const { createGasPass } = await import('./sky/gasPass');
const { gasFor } = await import('./sky/gas');
const { HOME_BEARING, HOME_OVER, vantageAt } = await import('./sky/place');
const { createStarField } = await import('./sky/starField');
const { CRUISE, createMapSky } = await import('./mapSky');

const settle = () => new Promise((r) => setTimeout(r, 0));
const cam = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const FAR = [3 * SECTOR, 0, -2 * SECTOR];
const made = async (over = {}) => {
  const sky = createMapSky(new THREE.Group(), { renderer: null, small: true, level: 'low', post: { ratio: 1 }, ...over });
  await settle();
  return sky;
};

beforeEach(() => {
  vi.clearAllMocks();
  stub.group = new THREE.Group();
  band.mesh = new THREE.Mesh();
  stars.points = new THREE.Points();
  gas.drew.mockImplementation(() => false);
  // (a gas pass that makes a sky in three steps)
  let wanted = null;
  let left = 0;
  let shown = null;
  gas.want.mockImplementation((g) => {
    if (g.key !== wanted?.key && g.key !== shown) left = 3;
    wanted = g;
  });
  gas.step.mockImplementation(() => {
    if (wanted && wanted.key !== shown && --left <= 0) shown = wanted.key;
  });
  gas.finish.mockImplementation(() => {
    if (wanted) shown = wanted.key;
  });
  gas.shown.mockImplementation(() => shown);
});

describe('the map’s sky', () => {
  it('borrows the galaxy’s sky with nothing of its own drawn, and has a band, gas and stars of the map’s own', async () => {
    const parent = new THREE.Group();
    const prepFrame = vi.fn(() => Promise.resolve());
    createMapSky(parent, { renderer: null, small: true, level: 'low', post: { ratio: 1 }, prepFrame });
    expect(createSky).toHaveBeenCalledWith({ small: true, level: 'low', renderer: null, beacons: false, clouds: false, band: false, stars: false });
    expect(stub.setSystem).toHaveBeenCalledWith(expect.objectContaining({ id: 'kashyyyk', suns: [] }));
    expect(createBand).toHaveBeenCalledWith({ renderer: null, small: true, level: 'low', seed: 17.5, noise: 'NOISE' });
    expect(createGasPass).toHaveBeenCalledWith({ renderer: null, small: true, level: 'low' });
    expect(createStarField).toHaveBeenCalledWith({ small: true, level: 'low' });
    expect(stub.group.children).toContain(stars.points);
    expect(stars.setPlace).toHaveBeenCalledWith([0, 0, 0]);
    expect(stars.setVantage).toHaveBeenCalledWith(vantageAt([0, 0, 0]));
    expect(band.setDeep).toHaveBeenCalledWith(2); // (the map's deep sky, PR #1311, and dark: the owner's ask)
    expect(parent.children).toContain(stub.group);
    expect(stub.group.children).toContain(band.mesh);
    expect(band.bake).not.toHaveBeenCalled();
    await settle();
    expect(prepFrame).toHaveBeenCalled();
    // (home: no drift, so the band is the one the galaxy bakes for Kashyyyk)
    expect(band.bake).toHaveBeenCalledWith([0, 0, 0]);
    expect(gas.want).toHaveBeenCalledWith(gasFor([0, 0, 0]));
    expect(gas.finish).toHaveBeenCalledTimes(1);
    expect(band.setGas).toHaveBeenLastCalledWith('A', 'B', 0.5);
  });

  it('holds home to where Kashyyyk is in the galaxy', () => {
    const { dir, d } = coreBearing(systemById('kashyyyk'));
    dir.forEach((v, i) => expect(HOME_BEARING[i]).toBeCloseTo(v, 12));
    expect(HOME_OVER).toBeCloseTo(d / RIM, 12);
  });

  it('tells the sky the post’s ratio once a change', () => {
    const post = { ratio: 1 };
    const { followDrawn } = createMapSky(new THREE.Group(), { renderer: null, post });
    followDrawn();
    post.ratio = 0.75;
    expect(followDrawn()).toBe(0.75);
    followDrawn();
    expect(stub.setRatio.mock.calls).toEqual([[1], [0.75]]);
    expect(stars.setRatio.mock.calls).toEqual([[1], [0.75]]);
  });

  it('makes its first sky for where the pilot is, not for home', async () => {
    await made({ at: FAR });
    expect(band.bake).toHaveBeenCalledWith(vantageAt(FAR).drift);
    expect(band.setVantage).toHaveBeenLastCalledWith(vantageAt(FAR));
    expect(gas.want).toHaveBeenCalledWith(gasFor(FAR));
    // (or for where the first frames found the ship, when they come before the making)
    vi.clearAllMocks();
    const sky = createMapSky(new THREE.Group(), { renderer: null, post: { ratio: 1 } });
    sky.update(cam(...FAR), 0.016);
    expect(band.setVantage).toHaveBeenCalledTimes(1); // (home's, until it is made)
    await settle();
    expect(band.bake).toHaveBeenCalledWith(vantageAt(FAR).drift);
  });

  it('follows the ship: the vantage eased, the gas looked up as the place changes and stepped every frame', async () => {
    const sky = await made();
    vi.clearAllMocks();
    const to = [20000, 0, 0];
    sky.update(cam(...to), 0.1);
    const v = band.setVantage.mock.lastCall[0];
    const home = vantageAt([0, 0, 0]);
    const want = vantageAt(to);
    expect(v.near).toBeGreaterThan(Math.min(home.near, want.near));
    expect(v.near).toBeLessThan(Math.max(home.near, want.near));
    expect(Math.hypot(...v.core)).toBeCloseTo(1, 10);
    expect(gas.want).toHaveBeenCalledWith(gasFor(to));
    expect(gas.step).toHaveBeenCalledWith(0.1);
    expect(band.setGas).toHaveBeenLastCalledWith('A', 'B', 0.5);
    // (the stars are the place's own, every frame, with the vantage the band has)
    expect(stars.setPlace).toHaveBeenLastCalledWith(to);
    expect(stars.setVantage).toHaveBeenLastCalledWith(v);
    // (a little way on, the gas is not looked up again)
    sky.update(cam(20100, 0, 0), 0.1);
    expect(gas.want).toHaveBeenCalledTimes(1);
    expect(gas.step).toHaveBeenCalledTimes(2);
    for (let i = 0; i < 100; i++) sky.update(cam(20100, 0, 0), 0.1);
    expect(band.setVantage.mock.lastCall[0].near).toBeCloseTo(vantageAt([20100, 0, 0]).near, 6);
  });

  it('makes the band again on a cruise: a strip a frame, a whole making read at one place, none in a frame the gas drew in', async () => {
    const sky = await made();
    vi.clearAllMocks();
    // (short of the step, the shapes stay)
    sky.update(cam(CRUISE - 10, 0, 0), 0.016);
    expect(band.bakeFace).not.toHaveBeenCalled();
    // (past it, the first strip; the ship flies on while the rest are made)
    const from = [CRUISE + 10, 0, 0];
    const drift = vantageAt(from).drift;
    sky.update(cam(...from), 0.016);
    expect(band.bakeFace.mock.calls).toEqual([[0, drift, undefined, [0, 2]]]);
    // (a frame the gas draws a face in is left to the gas)
    gas.drew.mockImplementation(() => true);
    sky.update(cam(CRUISE + 20, 0, 0), 0.016);
    expect(band.bakeFace).toHaveBeenCalledTimes(1);
    gas.drew.mockImplementation(() => false);
    for (let i = 1; i < 24; i++) sky.update(cam(CRUISE + 20 + i, 0, 0), 0.016);
    expect(band.bakeFace).toHaveBeenCalledTimes(24);
    band.bakeFace.mock.calls.forEach((c, i) => expect(c).toEqual([Math.floor(i / 2), drift, undefined, [i % 2, 2]]));
    // (whole: nothing more until the ship has flown the step again, from where that making was read)
    for (let i = 0; i < 5; i++) sky.update(cam(CRUISE + 60, 0, 0), 0.016);
    expect(band.bakeFace).toHaveBeenCalledTimes(24);
    sky.update(cam(2 * CRUISE + 20, 0, 0), 0.016);
    expect(band.bakeFace).toHaveBeenCalledTimes(25);
    expect(band.bakeFace).toHaveBeenLastCalledWith(0, vantageAt([2 * CRUISE + 20, 0, 0]).drift, undefined, [0, 2]);
    // (a jump drops a making part done, and makes the shapes whole in its dark)
    const done = vi.fn();
    sky.jumpTo(FAR, { done });
    vi.clearAllMocks();
    for (let i = 0; i < 12; i++) sky.update(cam(...FAR), 0.016);
    band.bakeFace.mock.calls.forEach((c, i) => expect(c).toEqual([i, vantageAt(FAR).drift]));
    expect(done).toHaveBeenCalledTimes(1);
  });

  it('makes in finer strips when the pace has stepped the quality down', async () => {
    const sky = await made();
    vi.clearAllMocks();
    sky.setStep(2);
    expect(gas.setSlow).toHaveBeenLastCalledWith(3);
    sky.update(cam(CRUISE + 10, 0, 0), 0.016);
    expect(band.bakeFace).toHaveBeenLastCalledWith(0, vantageAt([CRUISE + 10, 0, 0]).drift, undefined, [0, 6]);
    // (a making under way keeps the strips it began with)
    sky.setStep(0);
    sky.update(cam(CRUISE + 10, 0, 0), 0.016);
    expect(band.bakeFace).toHaveBeenLastCalledWith(0, expect.anything(), undefined, [1, 6]);
    expect(gas.setSlow).toHaveBeenLastCalledWith(1);
    // (and never past four times, whatever the step)
    sky.setStep(9);
    expect(gas.setSlow).toHaveBeenLastCalledWith(4);
    sky.setStep(NaN);
    expect(gas.setSlow).toHaveBeenLastCalledWith(1);
  });

  it('sets the vantage at once under reduced motion', async () => {
    const sky = await made();
    sky.update(cam(30000, 0, 0), 0.016, { reduced: true });
    expect(band.setVantage).toHaveBeenLastCalledWith(vantageAt([30000, 0, 0]));
  });

  it('loads a jump’s sky a face a frame, then says so once', async () => {
    const sky = await made();
    vi.clearAllMocks();
    const done = vi.fn();
    sky.jumpTo(FAR, { done });
    expect(band.bakeFace).not.toHaveBeenCalled();
    for (let i = 0; i < 11; i++) sky.update(cam(...FAR), 0.016);
    expect(band.bakeFace).toHaveBeenCalledTimes(11);
    expect(band.bakeFace.mock.calls.map((c) => c[0])).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(band.bakeFace).toHaveBeenLastCalledWith(10, vantageAt(FAR).drift);
    expect(band.setVantage).toHaveBeenLastCalledWith(vantageAt(FAR)); // (at once: nobody sees it turn)
    expect(gas.want).toHaveBeenLastCalledWith(gasFor(FAR));
    expect(gas.step).toHaveBeenLastCalledWith(0.016, undefined, true); // (whole faces: it is dark)
    expect(done).not.toHaveBeenCalled();
    sky.update(cam(...FAR), 0.016);
    expect(band.bakeFace).toHaveBeenCalledTimes(12);
    expect(gas.finish).toHaveBeenCalledTimes(1);
    expect(done).toHaveBeenCalledTimes(1);
    for (let i = 0; i < 5; i++) sky.update(cam(...FAR), 0.016);
    expect(band.bakeFace).toHaveBeenCalledTimes(12);
    expect(done).toHaveBeenCalledTimes(1);
  });

  it('makes no shapes for a short hop, only its gas', async () => {
    const sky = await made();
    vi.clearAllMocks();
    const done = vi.fn();
    const near = [SECTOR / 4, 0, 0];
    sky.jumpTo(near, { done });
    for (let i = 0; i < 3; i++) sky.update(cam(...near), 0.016);
    expect(band.bakeFace).not.toHaveBeenCalled();
    expect(done).toHaveBeenCalledTimes(1);
    // (its shapes follow in the open, a strip a frame, as a cruise's do)
    sky.update(cam(...near), 0.016);
    expect(band.bakeFace).toHaveBeenLastCalledWith(0, vantageAt(near).drift, undefined, [0, 2]);
    // (and from there, half a sector is measured from where the shapes were last whole: home)
    vi.clearAllMocks();
    sky.jumpTo([SECTOR * 0.6, 0, 0], {});
    sky.update(cam(SECTOR * 0.6, 0, 0), 0.016);
    expect(band.bakeFace.mock.calls).toEqual([[0, vantageAt([SECTOR * 0.6, 0, 0]).drift]]);
  });

  it('does not wait for ever on gas that never comes', async () => {
    const sky = await made();
    gas.step.mockImplementation(() => {});
    gas.shown.mockImplementation(() => null);
    const done = vi.fn();
    sky.jumpTo([SECTOR / 4, 0, 0], { done });
    for (let i = 0; i < 20; i++) sky.update(cam(SECTOR / 4, 0, 0), 0.016);
    expect(done).toHaveBeenCalledTimes(1);
    expect(gas.finish).toHaveBeenCalledTimes(2);
  });

  it('takes any leap for a jump, lets a jump go when another takes its place, and goes on after', async () => {
    const sky = await made();
    vi.clearAllMocks();
    sky.update(cam(...FAR), 0.016); // (a portal: no one said)
    expect(band.bakeFace).toHaveBeenCalledTimes(1);
    const first = vi.fn();
    const second = vi.fn();
    sky.jumpTo([0, 0, 9 * SECTOR], { done: first });
    sky.jumpTo([0, 0, -9 * SECTOR], { done: second });
    expect(first).toHaveBeenCalledTimes(1);
    expect(second).not.toHaveBeenCalled();
    // (the ship there the frame after it was said, and a jump never arrived at: update still works)
    for (let i = 0; i < 13; i++) sky.update(cam(0, 0, -9 * SECTOR), 0.016);
    expect(second).toHaveBeenCalledTimes(1);
    sky.update(cam(100, 0, -9 * SECTOR), 0.016);
    expect(gas.step).toHaveBeenCalled();
    for (const bad of [cam(NaN, 0, 0), cam(Infinity, 0, 0)]) expect(() => sky.update(bad, 0.016)).not.toThrow();
    expect(() => sky.jumpTo([NaN, 0, 0], {})).not.toThrow();
  });

  it('answers a jump before its first sky is made, and frees everything once', async () => {
    const sky = createMapSky(new THREE.Group(), { renderer: null, post: { ratio: 1 } });
    const early = vi.fn();
    sky.jumpTo(FAR, { done: early });
    expect(early).toHaveBeenCalledTimes(1);
    await settle();
    expect(band.bake).toHaveBeenCalledWith(vantageAt(FAR).drift);
    const held = vi.fn();
    sky.jumpTo([0, 0, 0], { done: held });
    sky.dispose();
    sky.dispose();
    expect(held).toHaveBeenCalledTimes(1); // (the page is not left holding its tunnel)
    expect([band.dispose, gas.dispose, stars.dispose, stub.dispose].map((f) => f.mock.calls.length)).toEqual([1, 1, 1, 1]);
    vi.clearAllMocks();
    sky.update(cam(1, 2, 3), 0.016);
    sky.jumpTo(FAR, {});
    expect(band.setVantage).not.toHaveBeenCalled();
    // (disposed before its making came round: nothing is made)
    const gone = createMapSky(new THREE.Group(), { renderer: null, post: { ratio: 1 } });
    gone.dispose();
    await settle();
    expect(band.bake).not.toHaveBeenCalled();
  });
});
