import * as THREE from 'three';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SECTOR } from '../../lib/space/address';

const stub = vi.hoisted(() => ({ setSystem: vi.fn(), setRatio: vi.fn(), setDeep: vi.fn(), prepare: vi.fn(() => Promise.resolve()), bake: vi.fn(), dispose: vi.fn(), seed: 17.5, noise: 'NOISE' }));
const band = vi.hoisted(() => ({ ahead: vi.fn(), parts: 2, prepare: vi.fn(() => Promise.resolve()), bake: vi.fn(), bakeFace: vi.fn(), setVantage: vi.fn(), setGas: vi.fn(), setDeep: vi.fn(), dispose: vi.fn() }));
const stars = vi.hoisted(() => ({ setVantage: vi.fn(), setRatio: vi.fn(), setPlace: vi.fn(), setTime: vi.fn(), setOut: vi.fn(), stepOut: vi.fn(), settled: vi.fn(), version: vi.fn(), targets: vi.fn(), tintOf: vi.fn(), focus: vi.fn(), dispose: vi.fn() }));
const galaxies = vi.hoisted(() => ({ ahead: vi.fn(), setPlace: vi.fn(), setTime: vi.fn(), setBand: vi.fn(), rows: vi.fn(), targets: vi.fn(), nameOf: vi.fn(), focus: vi.fn(), dispose: vi.fn() }));
const deep = vi.hoisted(() => ({ setPlace: vi.fn(), setBand: vi.fn(), hide: vi.fn(), settled: vi.fn(() => true), dispose: vi.fn() }));
const gas = vi.hoisted(() => ({ key: null, drew: vi.fn(() => false), setSlow: vi.fn(), prepare: vi.fn(() => Promise.resolve()), want: vi.fn(), step: vi.fn(), finish: vi.fn(), shown: vi.fn(), textures: vi.fn(() => ({ a: 'A', b: 'B', mix: 0.5 })), dispose: vi.fn() }));
vi.mock('../galaxy/sky', () => ({ createSky: vi.fn(() => stub) }));
vi.mock('./sky', () => ({ createBand: vi.fn(() => band) }));
vi.mock('./sky/gasPass', () => ({ createGasPass: vi.fn(() => gas) }));
vi.mock('./sky/starField', () => ({ createStarField: vi.fn(() => stars) }));
vi.mock('./sky/galaxyField', () => ({ createGalaxyField: vi.fn(() => galaxies) }));
vi.mock('./sky/deepField', () => ({ createDeepField: vi.fn(() => deep) }));
const { createSky } = await import('../galaxy/sky');
const { RIM, coreBearing, systemById } = await import('../galaxy/systems');
const { createBand } = await import('./sky');
const { createGasPass } = await import('./sky/gasPass');
const { gasFor } = await import('./sky/gas');
const { galaxiesNear } = await import('../../lib/space/galaxies');
const { BAND_OUT, HEART, HOME_BEARING, HOME_GALAXY, HOME_OVER, REACH, vantageAt } = await import('./sky/place');
const { createStarField } = await import('./sky/starField');
const { createGalaxyField } = await import('./sky/galaxyField');
const { createDeepField } = await import('./sky/deepField');
const { CRUISE, SKY_DEEP, createMapSky } = await import('./mapSky');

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
  galaxies.mesh = new THREE.Mesh();
  deep.mesh = new THREE.Mesh();
  // (the near field's rows: one list until it is made again)
  const nearRows = [{ id: 'G:1,0,0' }, { id: 'G:home' }];
  galaxies.rows.mockImplementation(() => nearRows);
  // (stars all in, none arriving, and nothing yet to put the nose on)
  stars.settled.mockImplementation(() => true);
  stars.version.mockImplementation(() => 0);
  stars.targets.mockImplementation(() => []);
  galaxies.targets.mockImplementation(() => []);
  galaxies.nameOf.mockImplementation(() => null);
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
  it('holds the sky step for the volume texture and the survey plates together', async () => {
    const sky = await made();
    const plates = Promise.withResolvers();
    const turbulence = Promise.withResolvers();
    band.ahead.mockReturnValueOnce(plates.promise);
    galaxies.ahead.mockReturnValueOnce(turbulence.promise);
    const ready = vi.fn();
    const ahead = sky.ahead().then(ready);
    expect(band.ahead).toHaveBeenCalledOnce();
    expect(galaxies.ahead).toHaveBeenCalledOnce();
    plates.resolve();
    await settle();
    expect(ready).not.toHaveBeenCalled();
    turbulence.resolve();
    await ahead;
    expect(ready).toHaveBeenCalledOnce();
    sky.dispose();
  });

  it('borrows the galaxy’s sky with nothing of its own drawn, and has a band, gas, galaxies and stars of the map’s own', async () => {
    const parent = new THREE.Group();
    const prepFrame = vi.fn(() => Promise.resolve());
    createMapSky(parent, { renderer: null, small: true, level: 'low', post: { ratio: 1 }, prepFrame });
    expect(createSky).toHaveBeenCalledWith({ small: true, level: 'low', renderer: null, beacons: false, clouds: false, band: false, stars: false });
    expect(stub.setSystem).toHaveBeenCalledWith(expect.objectContaining({ id: 'kashyyyk', suns: [] }));
    expect(createBand).toHaveBeenCalledWith({ renderer: null, small: true, level: 'low', seed: 17.5, noise: 'NOISE' });
    expect(createGasPass).toHaveBeenCalledWith({ renderer: null, small: true, level: 'low' });
    expect(createStarField).toHaveBeenCalledWith({ small: true, level: 'low', ask: null }); // (no asker yet: the Expanse's pool is not up)
    expect(createGalaxyField).toHaveBeenCalledWith({ small: true, level: 'low' });
    expect(stub.group.children).toContain(stars.points);
    expect(stars.setPlace).toHaveBeenCalledWith([0, 0, 0]);
    expect(stars.setVantage).toHaveBeenCalledWith(vantageAt([0, 0, 0]), 0);
    expect(galaxies.setPlace).toHaveBeenCalledWith([0, 0, 0]);
    expect(band.setVantage).toHaveBeenCalledWith(vantageAt([0, 0, 0]));
    expect(band.setDeep).toHaveBeenCalledWith(0); // (the galaxy's own look, its glow and warmth kept: the owner's ask, 2026-12-06)
    expect(SKY_DEEP).toBe(0);
    expect(parent.children).toContain(stub.group);
    expect(stub.group.children).toContain(band.mesh);
    // (the far galaxies over the band and the stars over them, and nothing else: the highlight is drawn on the page,
    // over the picture, by the scene, sky/twinkle.js, since 2026-12-07)
    expect(stub.group.children.filter((c) => c.name !== 'Astra catalogues')).toEqual([band.mesh, deep.mesh, galaxies.mesh, stars.points]);
    expect(stub.group.getObjectByName('sky-twinkle')).toBeUndefined();
    expect(band.bake).not.toHaveBeenCalled();
    await settle();
    expect(prepFrame).toHaveBeenCalled();
    // (home: no drift, so the band is the one the galaxy bakes for Kashyyyk)
    expect(band.bake).toHaveBeenCalledWith([0, 0, 0]);
    expect(gas.want).toHaveBeenCalledWith(gasFor([0, 0, 0]));
    expect(gas.finish).toHaveBeenCalledTimes(1);
    expect(band.setGas).toHaveBeenLastCalledWith('A', 'B', 0.5);
    // (and given the Expanse's asker for the far stars, its stars have it)
    const lead = vi.fn();
    createMapSky(new THREE.Group(), { renderer: null, post: { ratio: 1 }, lead });
    expect(createStarField).toHaveBeenLastCalledWith({ small: false, level: null, ask: lead });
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
    expect(stars.setPlace).toHaveBeenCalledWith(FAR);
    expect(galaxies.setPlace).toHaveBeenCalledWith(FAR);
    // (or for where the first frames found the ship, when they come before the making)
    vi.clearAllMocks();
    const sky = createMapSky(new THREE.Group(), { renderer: null, post: { ratio: 1 } });
    sky.update(cam(...FAR), 0.016);
    expect(band.setVantage).toHaveBeenCalledTimes(1); // (home's, until it is made)
    // (the stars and the galaxies need no making: from where the ship is at once)
    expect(stars.setPlace).toHaveBeenLastCalledWith(FAR, FAR);
    expect(galaxies.setPlace).toHaveBeenLastCalledWith(FAR);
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
    // (all of a vantage carried: the galaxy it is in and its disc's axis as they are here, its band and its
    // lights the home galaxy's all the way)
    expect(Object.keys(v).sort()).toEqual(Object.keys(want).sort());
    expect([v.galaxy, v.axis, v.drift]).toEqual([want.galaxy, want.axis, want.drift]);
    expect([v.band, v.old, v.young]).toEqual([want.band, want.old, want.young]);
    // (the stars and the far galaxies are the place's own, every frame: from where the ship is, asked for
    // there too, on the sky's own clock)
    expect(stars.setPlace).toHaveBeenLastCalledWith(to, to);
    expect(galaxies.setPlace).toHaveBeenLastCalledWith(to);
    expect(stars.setTime.mock.calls).toEqual([[0.1, true]]);
    expect(stars.stepOut).toHaveBeenLastCalledWith(0.1); // (a gone star's light looked at on the frame's time: starField.js)
    expect(galaxies.setTime.mock.calls.map((c) => c[0])).toEqual([0.1]);
    // (a little way on, the gas is not looked up again)
    sky.update(cam(20100, 0, 0), 0.1);
    expect(gas.want).toHaveBeenCalledTimes(1);
    expect(gas.step).toHaveBeenCalledTimes(2);
    expect(stars.setPlace).toHaveBeenLastCalledWith([20100, 0, 0], [20100, 0, 0]);
    expect(stars.setTime).toHaveBeenLastCalledWith(0.2, true);
    // (a frame that says time went backwards does not turn the clock back)
    sky.update(cam(20100, 0, 0), -5);
    expect(stars.setTime).toHaveBeenLastCalledWith(0.2, true);
    for (let i = 0; i < 100; i++) sky.update(cam(20100, 0, 0), 0.1);
    expect(band.setVantage.mock.lastCall[0].near).toBeCloseTo(vantageAt([20100, 0, 0]).near, 6);
  });

  it('eases the band away as the ship flies out of its galaxy', async () => {
    // (out past the disc, half way through where its band thins: ./sky/place.js's BAND_OUT)
    const out = (over) => HEART.map((v, i) => v - HOME_BEARING[i] * REACH * over);
    const from = out((BAND_OUT[0] + BAND_OUT[1]) / 2);
    const to = out((BAND_OUT[0] + BAND_OUT[1]) / 2 + 0.03);
    const [was, want] = [vantageAt(from), vantageAt(to)];
    expect(want.band).toBeLessThan(was.band);
    expect(want.galaxy).toBe(was.galaxy);
    const sky = await made({ at: from });
    expect(band.setVantage).toHaveBeenLastCalledWith(was);
    vi.clearAllMocks();
    sky.update(cam(...to), 0.1);
    expect(band.bakeFace).toHaveBeenCalledTimes(1); // (flown, not leapt: a cruise's strip)
    const v = band.setVantage.mock.lastCall[0];
    expect(v.band).toBeLessThan(was.band);
    expect(v.band).toBeGreaterThan(want.band);
    for (const key of ['old', 'young']) expect(v[key]).toEqual(want[key]);
    for (let i = 0; i < 100; i++) sky.update(cam(...to), 0.1);
    expect(band.setVantage.mock.lastCall[0].band).toBeCloseTo(want.band, 6);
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
    // (and the stars' waver held still: the time goes on, for the one the nose is on)
    expect(stars.setTime).toHaveBeenLastCalledWith(0.016, false);
    expect(galaxies.setTime.mock.lastCall[0]).toBe(0.016);
    sky.update(cam(30000, 0, 0), 0.016);
    expect(stars.setTime).toHaveBeenLastCalledWith(0.032, true);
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

  it('uses the selected universe and light on a live sky without waiting for obsolete cube bakes', async () => {
    const live = { ...band, live: true, setSun: vi.fn() };
    createBand.mockReturnValueOnce(live);
    const sky = await made({ small: true, compact: false, level: 'mid', universe: 47n });
    expect(createBand).toHaveBeenCalledWith(expect.objectContaining({ small: false, level: 'mid', universe: 47n }));
    expect(createStarField).toHaveBeenCalledWith(expect.objectContaining({ universe: 47n }));
    const star = { id: 'sun', at: [0, 0, 0], full: 1000 };
    const key = { id: star.id, dir: [0, 0, 1], colour: [1, .7, .3] };
    sky.setSun(key, star, FAR);
    expect(live.setSun).toHaveBeenCalledWith(key, star, FAR);
    const done = vi.fn();
    sky.jumpTo(FAR, { done });
    // Only the gas pass (three steps in this fixture) holds the jump.
    for (let i = 0; i < 3; i++) sky.update(cam(...FAR), .016);
    expect(done).toHaveBeenCalledOnce();
    expect(stars.setVantage).toHaveBeenLastCalledWith(vantageAt(FAR), 0);
    sky.update(cam(FAR[0] + CRUISE, FAR[1], FAR[2]), .016);
    expect(live.bakeFace).not.toHaveBeenCalled();
    sky.dispose();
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

  it('asks for the stars of where a jump comes out while its tunnel plays, drawn from where the ship is', async () => {
    const sky = await made();
    vi.clearAllMocks();
    stars.settled.mockImplementation(() => false);
    const done = vi.fn();
    sky.jumpTo(FAR, { done });
    // (the ship still at home, in the tunnel)
    sky.update(cam(10, 0, 0), 0.016);
    expect(stars.setPlace).toHaveBeenLastCalledWith([10, 0, 0], FAR);
    expect(galaxies.setPlace).toHaveBeenLastCalledWith([10, 0, 0]);
    expect(band.bakeFace).toHaveBeenLastCalledWith(0, vantageAt(FAR).drift); // (one jump, the same one)
    // (and there)
    sky.update(cam(...FAR), 0.016);
    expect(stars.setPlace).toHaveBeenLastCalledWith(FAR, FAR);
    expect(band.bakeFace).toHaveBeenLastCalledWith(1, vantageAt(FAR).drift);
    // (the jump over, they are asked for where the ship is again)
    stars.settled.mockImplementation(() => true);
    for (let i = 0; i < 12; i++) sky.update(cam(...FAR), 0.016);
    expect(done).toHaveBeenCalledTimes(1);
    const on = [FAR[0] + 40, FAR[1], FAR[2]];
    sky.update(cam(...on), 0.016);
    expect(stars.setPlace).toHaveBeenLastCalledWith(on, on);
  });

  it('has the deep field behind the near galaxies: made at once where the ship is, a jump’s far end at once, the near field’s left out', async () => {
    const parent = new THREE.Group();
    createMapSky(parent, { renderer: null, small: true, level: 'low', post: { ratio: 1 } });
    expect(createDeepField).toHaveBeenCalledWith({ small: true, level: 'low' });
    const kids = stub.group.children;
    expect(kids).toContain(deep.mesh);
    expect(kids.indexOf(band.mesh) < kids.indexOf(deep.mesh) && kids.indexOf(deep.mesh) < kids.indexOf(galaxies.mesh)).toBe(true);
    expect(deep.setPlace).toHaveBeenCalledWith([0, 0, 0], [0, 0, 0], { quick: true });
    expect(deep.hide).toHaveBeenCalledWith(['G:1,0,0', 'G:home']);
    // (both fields dimmed behind the band's plane, as it lies from here)
    for (const f of [galaxies.setBand, deep.setBand]) expect(f).toHaveBeenCalledWith(vantageAt([0, 0, 0]));

    const sky = await made();
    vi.clearAllMocks();
    sky.update(cam(10, 0, 0), 0.016);
    expect(deep.setPlace).toHaveBeenLastCalledWith([10, 0, 0], [10, 0, 0], { quick: false });
    // (told again only when the near field's rows are made again)
    expect(deep.hide).not.toHaveBeenCalled();
    const next = [{ id: 'G:2,0,0' }];
    galaxies.rows.mockImplementation(() => next);
    sky.update(cam(20, 0, 0), 0.016);
    expect(deep.hide).toHaveBeenCalledWith(['G:2,0,0']);
    expect(deep.setBand).toHaveBeenLastCalledWith(expect.objectContaining({ axis: vantageAt([20, 0, 0]).axis, band: expect.any(Number), near: expect.any(Number) }));
    sky.jumpTo(FAR, { done: vi.fn() });
    sky.update(cam(30, 0, 0), 0.016);
    expect(deep.setPlace).toHaveBeenLastCalledWith([30, 0, 0], FAR, { quick: true });
    sky.dispose();
  });

  it('holds a jump for the stars of where it comes out, but not for ever', async () => {
    const sky = await made();
    vi.clearAllMocks();
    stars.settled.mockImplementation(() => false);
    const done = vi.fn();
    sky.jumpTo(FAR, { done });
    // (the band's faces and the gas are in after twelve frames; the stars are still coming)
    for (let i = 0; i < 40; i++) sky.update(cam(...FAR), 0.016);
    expect(band.bakeFace).toHaveBeenCalledTimes(12);
    expect(gas.shown()).toBe(gasFor(FAR).key);
    expect(done).not.toHaveBeenCalled();
    expect(gas.finish).not.toHaveBeenCalled();
    stars.settled.mockImplementation(() => true);
    sky.update(cam(...FAR), 0.016);
    expect(done).toHaveBeenCalledTimes(1);
    expect(gas.finish).toHaveBeenCalledTimes(1);
    // (stars that never come: let go after ninety frames more, well inside the two and a half seconds the page
    // holds its tunnel)
    stars.settled.mockImplementation(() => false);
    const late = vi.fn();
    sky.jumpTo([0, 0, 0], { done: late });
    for (let i = 0; i < 12 + 80; i++) sky.update(cam(0, 0, 0), 0.016);
    expect(late).not.toHaveBeenCalled();
    for (let i = 0; i < 20; i++) sky.update(cam(0, 0, 0), 0.016);
    expect(late).toHaveBeenCalledTimes(1);
    // (nor with the gas never coming either: the one wait, then the other)
    gas.step.mockImplementation(() => {});
    gas.shown.mockImplementation(() => null);
    const last = vi.fn();
    sky.jumpTo(FAR, { done: last });
    for (let i = 0; i < 12 + 12 + 80; i++) sky.update(cam(...FAR), 0.016);
    expect(last).not.toHaveBeenCalled();
    for (let i = 0; i < 30; i++) sky.update(cam(...FAR), 0.016);
    expect(last).toHaveBeenCalledTimes(1);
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

  it('lists what the nose can be put on, the galaxies first, looked up again as the ship flies or more stars arrive', async () => {
    const sky = await made();
    const far = [{ id: 'G:1,0,0' }];
    const near = [{ id: 'S:1' }, { id: 'S:2' }];
    galaxies.targets.mockImplementation(() => far);
    stars.targets.mockImplementation(() => near);
    const first = sky.targets();
    expect(first).toEqual([...far, ...near]);
    expect(stars.targets.mock.calls).toEqual([[[0, 0, 0]]]);
    // (asked again, and a little way on: the list it had, nothing looked up)
    expect(sky.targets()).toBe(first);
    sky.update(cam(400, 0, 0), 0.016);
    expect(sky.targets()).toBe(first);
    expect([galaxies.targets, stars.targets].map((f) => f.mock.calls.length)).toEqual([1, 1]);
    // (five hundred on: looked up again, from here)
    sky.update(cam(520, 0, 0), 0.016);
    const second = sky.targets();
    expect(second).not.toBe(first);
    expect(second).toEqual(first);
    expect(stars.targets).toHaveBeenLastCalledWith([520, 0, 0]);
    // (measured from where they were last looked up, not from the first place)
    sky.update(cam(900, 0, 0), 0.016);
    expect(sky.targets()).toBe(second);
    expect([galaxies.targets, stars.targets].map((f) => f.mock.calls.length)).toEqual([2, 2]);
    // (more stars in: again, though the ship has not moved)
    stars.version.mockImplementation(() => 1);
    stars.targets.mockImplementation(() => [...near, { id: 'S:3' }]);
    const third = sky.targets();
    expect(third.map((t) => t.id)).toEqual(['G:1,0,0', 'S:1', 'S:2', 'S:3']);
    expect(stars.targets).toHaveBeenLastCalledWith([900, 0, 0]);
    expect(sky.targets()).toBe(third);
    expect(stars.targets).toHaveBeenCalledTimes(3);
    // (and none once it is gone)
    sky.dispose();
    expect(sky.targets()).toEqual([]);
    expect(stars.targets).toHaveBeenCalledTimes(3);
    // (before its first frame, from where the pilot is)
    const there = await made({ at: FAR });
    there.targets();
    expect(stars.targets).toHaveBeenLastCalledWith(FAR);
  });

  it('marks the one aimed at on the stars and on the galaxies, and lets it go', async () => {
    const sky = await made();
    sky.focus('S:1');
    sky.focus(null);
    expect(stars.focus.mock.calls).toEqual([['S:1'], [null]]);
    expect(galaxies.focus.mock.calls).toEqual([['S:1'], [null]]);
    sky.dispose();
    sky.focus('S:2');
    expect([stars.focus, galaxies.focus].map((f) => f.mock.calls.length)).toEqual([2, 2]);
  });

  it('leaves the light highlighted to the page, and tells a star of the sky’s colour by its book', async () => {
    const sky = await made();
    const light = { id: 'E:1,0:0', at: [0, 0, -SECTOR], color: '#ffd9a0', tint: null, reach: 200, seen: null };
    // (handed one as it was before 2026-12-07, it draws none: the scene draws it, sky/twinkle.js)
    sky.update(cam(), 0.5, { twinkle: light, reduced: true });
    expect(stub.group.children.filter((c) => c.name !== 'Astra catalogues')).toEqual([band.mesh, deep.mesh, galaxies.mesh, stars.points]);
    expect(stars.setTime.mock.calls.at(-1)).toEqual([0.5, false]);
    stars.tintOf.mockImplementation((id) => (id === 'S:1' ? [1, 0.5, 0.25] : null));
    expect(sky.tintOf('S:1')).toEqual([1, 0.5, 0.25]);
    expect(sky.tintOf('S:2')).toBe(null);
    sky.dispose();
    expect(sky.tintOf('S:1')).toBe(null);
  });

  it('names a galaxy by the way into it, and says which galaxy the ship is in', async () => {
    const sky = await made();
    galaxies.nameOf.mockImplementation((id) => (id === 'way-in' ? 'The Far Wheel' : null));
    expect(sky.nameOf('way-in')).toBe('The Far Wheel');
    expect(sky.nameOf('S:1')).toBe(null);
    expect(sky.galaxy()).toBe(HOME_GALAXY.id);
    // (flown about at home, still home's; leapt into another, that one's)
    sky.update(cam(20000, 0, 0), 0.1);
    expect(sky.galaxy()).toBe(HOME_GALAXY.id);
    const other = galaxiesNear([0, 0, 0], { home: HOME_GALAXY }).find((g) => g.id !== HOME_GALAXY.id);
    sky.update(cam(...other.at), 0.016);
    expect(sky.galaxy()).toBe(other.id);
    expect(band.setVantage.mock.lastCall[0].galaxy).toBe(other.id);
    sky.dispose();
    expect(sky.nameOf('way-in')).toBe(null);
    // (and a pilot who comes back in another galaxy is in it from the first)
    const there = await made({ at: other.at });
    expect(there.galaxy()).toBe(other.id);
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
    expect([band.dispose, gas.dispose, stars.dispose, galaxies.dispose, deep.dispose, stub.dispose].map((f) => f.mock.calls.length)).toEqual([1, 1, 1, 1, 1, 1]);
    vi.clearAllMocks();
    sky.update(cam(1, 2, 3), 0.016);
    sky.jumpTo(FAR, {});
    expect(band.setVantage).not.toHaveBeenCalled();
    expect([stars.setPlace, stars.setTime, galaxies.setPlace, galaxies.setTime, deep.setPlace].map((f) => f.mock.calls.length)).toEqual([0, 0, 0, 0, 0]);
    // (disposed before its making came round: nothing is made)
    const gone = createMapSky(new THREE.Group(), { renderer: null, post: { ratio: 1 } });
    gone.dispose();
    await settle();
    expect(band.bake).not.toHaveBeenCalled();
  });
});

describe('the catalogue, on every level', () => {
  const held = (sky) => sky.sky.group.children.some((c) => c.name === 'Astra catalogues');
  it('is drawn on every level and on a small screen, the same sky made to run; a caller with no level has none', async () => {
    for (const level of ['low', 'mid', 'high', 'ultra']) {
      for (const compact of [false, true]) {
        stub.group = new THREE.Group();
        const sky = await made({ small: true, compact, level });
        expect(held(sky), level).toBe(true);
        sky.dispose();
      }
    }
    stub.group = new THREE.Group();
    const bare = await made({ small: false, level: null });
    expect(held(bare)).toBe(false);
    bare.dispose();
  });
});
