import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { FROM, SIDE_EFFECT, resolve, uncomment } from '../../../../scripts/health/graph.mjs';
import { GROUND_CLEAR, createWalker, noWalker } from './walker';
import { createFooting } from './footing';
import { METRE, chaseView } from '../../universe/shared/foot';

const SPEC = { id: 'e:1,0:0:1', name: 'Selimo', water: null };
const flat = (h = 0) => ({ heightAt: () => h });

// the crew face, faked: the Falcon's lead, a figure that records what it's asked
function fakeFace() {
  const fig = { model: new THREE.Group(), update: vi.fn(), after: vi.fn(), loco: { drop: 0 }, dispose: vi.fn() };
  const stood = { model: new THREE.Group(), update: vi.fn(), dispose: vi.fn() };
  const face = {
    PARTY: { falcon: [{ id: 'chewie', name: 'Chewie', tall: 2.28, src: { url: '/chewie.glb' } }], rv: [{ id: 'walt', name: 'Walt', tall: 1.79, src: { url: '/walt.glb' } }] },
    SHIP_KEY: 'tp-universe-ship',
    parseShip: (id) => (id === 'rv' || id === 'falcon' ? id : null),
    loadCrewFigure: vi.fn(async () => fig),
    builtFigure: vi.fn(() => stood),
  };
  return { fig, stood, face, load: vi.fn(async () => face) };
}
const settle = () => new Promise((r) => setTimeout(r, 0));

describe('the flight’s walker, drawn', () => {
  it('stands a stand-in at once, then the crew’s figure', async () => {
    const root = new THREE.Group();
    const footing = createFooting(SPEC, flat());
    const { fig, face, load } = fakeFace();
    const walker = createWalker(root, { footing, load });
    expect(walker.kind).toBeNull();
    expect(load).not.toHaveBeenCalled();
    walker.begin();
    // (a capsule 1.8 m tall, on show before anything has loaded)
    const holder = root.children.find((o) => o.name === 'flight-walker');
    expect(holder.visible).toBe(true);
    const stand = holder.getObjectByName('flight-walker-stand-in');
    const box = new THREE.Box3().setFromObject(stand);
    expect(box.max.y - box.min.y).toBeCloseTo(1.8, 6);
    expect(box.min.y).toBeCloseTo(0, 6);
    await settle();
    expect(walker.kind).toBe('falcon');
    expect(face.loadCrewFigure).toHaveBeenCalledWith(face.PARTY.falcon[0]);
    expect(face.builtFigure).not.toHaveBeenCalled();
    expect(stand.visible).toBe(false);
    // (the figure, in the map's units, scaled back to metres)
    let p = fig.model;
    while (p && p.parent !== holder) p = p.parent;
    expect(p.scale.x).toBeCloseTo(1 / METRE, 9);
    // (loaded once, whatever the times out)
    walker.end();
    expect(holder.visible).toBe(false);
    walker.begin();
    await settle();
    expect(load).toHaveBeenCalledTimes(1);
    walker.dispose();
  });

  it('readies the stand-in as it’s made, and the figure before it shows', async () => {
    const root = new THREE.Group();
    const footing = createFooting(SPEC, flat());
    const { fig, load } = fakeFace();
    let readied = null;
    const warm = vi.fn((o) => (o.name === 'flight-walker' ? undefined : new Promise((r) => (readied = r))));
    const walker = createWalker(root, { footing, load, warm });
    const holder = root.getObjectByName('flight-walker');
    const stand = holder.getObjectByName('flight-walker-stand-in');
    // (hidden, and readied at once: the first frame out draws the stand-in, never waits on its shader)
    expect(warm).toHaveBeenCalledTimes(1);
    expect(warm.mock.calls[0][0]).toBe(holder);
    expect(holder.visible).toBe(false);
    walker.begin();
    await settle();
    // (the figure in, readied behind the frames: the stand-in walks on till it's done)
    expect(warm).toHaveBeenCalledTimes(2);
    const body = warm.mock.calls[1][0];
    expect(fig.model.parent).toBe(body);
    expect(body.visible).toBe(false);
    expect(stand.visible).toBe(true);
    readied();
    await settle();
    expect(body.visible).toBe(true);
    expect(stand.visible).toBe(false);
    walker.dispose();
  });

  it('sits the figure on the ground, minus the origin, facing the way it walks', async () => {
    const root = new THREE.Group();
    const footing = createFooting(SPEC, flat(12));
    const { fig, load } = fakeFace();
    const walker = createWalker(root, { footing, load });
    const w = footing.stand(140, -60, 0.7);
    walker.begin();
    await settle();
    const at = [100, 5, -100];
    walker.update(1 / 30, w, at);
    const holder = root.getObjectByName('flight-walker');
    const there = footing.at(w);
    expect(holder.position.x).toBeCloseTo(there[0] - at[0], 6);
    expect(holder.position.y).toBeCloseTo(there[1] - at[1], 6);
    expect(holder.position.z).toBeCloseTo(there[2] - at[2], 6);
    // (a figure faces +z: turned so it faces the flight's −sin yaw, −cos yaw)
    const ahead = new THREE.Vector3(0, 0, 1).applyQuaternion(holder.quaternion);
    expect(ahead.x).toBeCloseTo(-Math.sin(0.7), 3);
    expect(ahead.z).toBeCloseTo(-Math.cos(0.7), 3);
    // (moved as the universe moves its party: motionOf's, then posed after)
    expect(fig.update).toHaveBeenCalledTimes(1);
    expect(fig.update.mock.calls[0][1]).toBe(0);
    expect(fig.after).toHaveBeenCalledTimes(1);
    walker.dispose();
  });

  it('draws and views from the place it’s handed, working out its facing once a step', async () => {
    // (two walkers on one footing, the figure in for each: one handed the place, one not)
    const footing = createFooting(SPEC, flat(12));
    const twins = [0, 1].map(() => {
      const root = new THREE.Group();
      const face = fakeFace();
      const walker = createWalker(root, { footing, load: face.load });
      walker.begin();
      return { root, walker, fig: face.fig };
    });
    await settle();
    const [handed, own] = twins;
    const w = footing.stand(140, -60, 0.7);
    const p = footing.at(w);
    const at = [100, 5, -100];
    // (each place on the chart read: a place is one, a facing two, a metre either side)
    const toChart = footing.chart.toChart;
    let read = 0;
    footing.chart.toChart = (n) => (read++, toChart(n));
    handed.walker.update(1 / 30, w, at, p);
    const v = handed.walker.view(1 / 30, w, at, p);
    footing.chart.toChart = toChart;
    expect(read).toBe(2);
    expect(handed.fig.after).toHaveBeenCalledTimes(1);
    // (drawn and viewed just as by the walker that works its place out itself)
    own.walker.update(1 / 30, w, at);
    expect(v).toEqual(own.walker.view(1 / 30, w, at));
    const holder = (t) => t.root.getObjectByName('flight-walker');
    expect(holder(handed).position.toArray()).toEqual([p[0] - at[0], p[1] - at[1], p[2] - at[2]]);
    expect(holder(handed).position.toArray()).toEqual(holder(own).position.toArray());
    expect(holder(handed).rotation.y).toBe(holder(own).rotation.y);
    expect(handed.fig.after.mock.calls[0][2].forward.toArray()).toEqual(own.fig.after.mock.calls[0][2].forward.toArray());
    for (const t of twins) t.walker.dispose();
  });

  it('views from over the shoulder, eased', () => {
    const footing = createFooting(SPEC, flat(30));
    const walker = createWalker(new THREE.Group(), { footing, load: fakeFace().load });
    const w = footing.stand(0, 0, 0.3);
    walker.begin();
    const at = [10, 20, 30];
    const v = walker.view(1 / 30, w, at);
    const want = chaseView({ ...footing.frame(w, 1.8), pitch: 0.22, metre: 1 });
    for (const k of ['pos', 'look']) for (let i = 0; i < 3; i++) expect(v[k][i]).toBeCloseTo(want[k][i] - at[i], 9);
    expect(v.up).toEqual([0, 1, 0]);
    // (then eased: turned on the spot, the camera follows over frames)
    const turned = footing.step(w, { turn: 1 }, 0.05);
    const next = walker.view(1 / 60, turned, at);
    const wantNext = chaseView({ ...footing.frame(turned, 1.8), pitch: 0.22, metre: 1 });
    const gap = Math.hypot(...next.pos.map((x, i) => x + at[i] - wantNext.pos[i]));
    expect(gap).toBeGreaterThan(1e-3);
    walker.dispose();
  });

  it('looks out of their eyes when asked, the figure not drawn, and comes back over the shoulder', () => {
    const root = new THREE.Group();
    const footing = createFooting(SPEC, flat(12));
    const walker = createWalker(root, { footing, load: () => new Promise(() => {}) });
    const holder = root.getObjectByName('flight-walker');
    const w = footing.stand(0, 0, 0);
    const at = [0, 0, 0];
    walker.begin();
    const behind = walker.view(1 / 30, w, at);
    expect(holder.visible).toBe(true);
    // (a second on: at the eyes, the stand-in's own, a little ahead of the head, looking on the way it faces)
    let v = null;
    for (let i = 0; i < 30; i++) v = walker.view(1 / 30, w, at, undefined, true);
    expect(holder.visible).toBe(false);
    const { head, f } = footing.frame(w, 1.8);
    expect(Math.hypot(v.pos[0] - head[0], v.pos[1] - head[1], v.pos[2] - head[2])).toBeLessThan(0.3);
    expect((v.look[0] - v.pos[0]) * f[0] + (v.look[2] - v.pos[2]) * f[2]).toBeGreaterThan(5);
    expect(Math.abs(v.look[1] - v.pos[1])).toBeLessThan(0.5);
    // getting out in first person: at the eyes at once, and never a frame of the figure's back
    walker.end();
    expect(holder.visible).toBe(false);
    walker.begin();
    v = walker.view(1 / 30, w, at, undefined, true);
    expect(holder.visible).toBe(false);
    expect(Math.hypot(v.pos[0] - head[0], v.pos[2] - head[2])).toBeLessThan(0.3);
    // and back
    for (let i = 0; i < 60; i++) v = walker.view(1 / 30, w, at);
    expect(holder.visible).toBe(true);
    for (let i = 0; i < 3; i++) expect(v.pos[i]).toBeCloseTo(behind.pos[i], 2);
    walker.dispose();
  });

  it('keeps the camera over the ground behind', () => {
    // flat at 0, with a step 3 m high from 1 m behind the walker (who faces −z, so behind is +z):
    // the chase camera stands about 2.95 m over the walker's feet, so a 2 m step never reaches it
    const ground = { heightAt: (x, z) => (z > 1 ? 3 : 0) };
    const footing = createFooting(SPEC, ground);
    const walker = createWalker(new THREE.Group(), { footing, load: fakeFace().load });
    let w = footing.stand(0, 0, 0);
    walker.begin();
    const at = [3, -1, 7];
    let worst = Infinity;
    for (let i = 0; i < 60; i++) {
      // walking on, turning, then standing
      const input = i < 20 ? { move: 1 } : i < 40 ? { turn: 0.5 } : {};
      w = footing.step(w, input, 1 / 30);
      const v = walker.view(1 / 30, w, at);
      const p = v.pos.map((x, k) => x + at[k]);
      worst = Math.min(worst, p[1] - (footing.floor(p[0], p[2]) + GROUND_CLEAR));
    }
    expect(GROUND_CLEAR).toBe(0.35);
    expect(worst).toBeGreaterThanOrEqual(-1e-9);
    walker.dispose();
  });

  it('answers as a walker where nobody gets out', () => {
    // (handed no root, it has nowhere to put anything: the module's scene stays as it was)
    const none = noWalker();
    expect(none.kind).toBeNull();
    none.begin();
    none.update(1 / 30, null, [0, 0, 0]);
    expect(none.view(1 / 30, null, [0, 0, 0])).toBeNull();
    none.end();
    none.dispose();
  });

  it('frees the figure on dispose, and one that comes after', async () => {
    const root = new THREE.Group();
    const footing = createFooting(SPEC, flat());
    const a = fakeFace();
    const walker = createWalker(root, { footing, load: a.load });
    walker.begin();
    await settle();
    walker.dispose();
    expect(a.fig.dispose).toHaveBeenCalledTimes(1);
    expect(root.getObjectByName('flight-walker')).toBeUndefined();
    // (gone before its figure came: the figure is freed as it comes)
    const b = fakeFace();
    let give;
    b.face.loadCrewFigure = vi.fn(() => new Promise((r) => (give = r)));
    const late = createWalker(root, { footing, load: b.load });
    late.begin();
    await settle();
    late.dispose();
    give(b.fig);
    await settle();
    expect(b.fig.dispose).toHaveBeenCalledTimes(1);
    expect(root.children).toHaveLength(0);
  });

  // (a model that won't load, or none to be had: null, so a figure built in code)
  it('stands a figure built in code where the crew’s own can’t be had, as the universe’s landing does', async () => {
    for (const fails of [async () => null, async () => Promise.reject(new Error('no model')), async () => ({ model: null })]) {
      const root = new THREE.Group();
      const { face, stood, load } = fakeFace();
      face.loadCrewFigure = vi.fn(fails);
      const walker = createWalker(root, { footing: createFooting(SPEC, flat()), load });
      walker.begin();
      await settle();
      await settle();
      // (dressed as the lead: the builder knows a Wookiee, and Han's look stands for anyone it doesn't)
      expect(face.builtFigure).toHaveBeenCalledWith({ ...face.PARTY.falcon[0], src: { built: 'chewie' } });
      expect(stood.model.parent?.name).toBe('flight-walker-figure');
      expect(root.getObjectByName('flight-walker-stand-in').visible).toBe(false);
      walker.dispose();
      expect(stood.dispose).toHaveBeenCalledTimes(1);
    }
  });

  it('walks whoever else of the crew has a model before it builds one: the Falcon’s Han for its Chewie', async () => {
    const root = new THREE.Group();
    const { face, fig, load } = fakeFace();
    const han = { id: 'han', name: 'Han', tall: 1.85, src: { url: '/han.glb' } };
    const droid = { id: 'artoo', name: 'Artoo', tall: 1.09, src: { built: 'artoo' } };
    face.PARTY.falcon.push(droid, han);
    face.loadCrewFigure = vi.fn(async (who) => (who === han ? fig : null));
    const walker = createWalker(root, { footing: createFooting(SPEC, flat()), load });
    walker.begin();
    await settle();
    await settle();
    // (the lead first, then the others with a model of their own: never one that is built anyway)
    expect(face.loadCrewFigure.mock.calls.map(([who]) => who.id)).toEqual(['chewie', 'han']);
    expect(face.builtFigure).not.toHaveBeenCalled();
    expect(fig.model.parent?.name).toBe('flight-walker-figure');
    expect(walker.kind).toBe('falcon');
    walker.dispose();
  });

  it('stands in for good when the figure can’t be had', async () => {
    const root = new THREE.Group();
    const footing = createFooting(SPEC, flat());
    const walker = createWalker(root, { footing, load: () => Promise.reject(new Error('offline')) });
    walker.begin();
    await settle();
    await settle();
    expect(root.getObjectByName('flight-walker-stand-in').visible).toBe(true);
    expect(walker.kind).toBeNull();
    walker.dispose();
  });
});

// the cruiser's crew face, faked: Rick and Morty, each a figure of their own, and a gun that records what it's asked
function cruiserFace() {
  const figure = () => ({ model: new THREE.Group(), update: vi.fn(), after: vi.fn(), loco: { drop: 0 }, dispose: vi.fn() });
  const figs = { rick: figure(), morty: figure() };
  const guns = [];
  const gunOf = () => {
    const gun = new THREE.Group();
    const muzzle = new THREE.Object3D();
    muzzle.name = 'muzzle';
    muzzle.position.set(0, 0.045, 0.172);
    gun.add(muzzle);
    gun.userData.portalGun = { fire: vi.fn(), harvest: vi.fn() };
    return gun;
  };
  const face = {
    PARTY: { cruiser: [{ id: 'rick', name: 'Rick', tall: 1.88, src: { meshy: 'rick' } }, { id: 'morty', name: 'Morty', tall: 1.6, src: { meshy: 'morty' } }], rv: [{ id: 'walt', name: 'Walt', tall: 1.79, src: { url: '/walt.glb' } }] },
    SHIP_KEY: 'tp-universe-ship',
    parseShip: () => 'cruiser',
    loadCrewFigure: vi.fn(async (spec) => figs[spec.id]),
    builtFigure: vi.fn(() => null),
    createGunplay: vi.fn((fig, kind, opts) => {
      const gp = { gun: gunOf(), kind, opts, set: vi.fn(), fire: vi.fn(), dispose: vi.fn() };
      gp.gun.scale.setScalar(METRE); // (a metre in the hand of a figure in the map's units, as gunplay sizes it)
      fig.model.add(gp.gun);
      guns.push(gp);
      return gp;
    }),
    buildGun: vi.fn(() => gunOf()),
  };
  return { figs, guns, face, load: vi.fn(async () => face) };
}

describe('the walker’s crew: either one played, the portal gun in their hand', () => {
  it('plays the other one on a swap, theirs loaded the first time', async () => {
    const root = new THREE.Group();
    const footing = createFooting(SPEC, flat());
    const { figs, face, load } = cruiserFace();
    const walker = createWalker(root, { footing, load });
    expect(walker.crew()).toEqual({ who: null, mate: null, armed: false, weapon: null });
    expect(walker.swap()).toBeNull(); // (nobody's out)
    walker.begin();
    await settle();
    expect(walker.crew()).toEqual({ who: 'Rick', mate: 'Morty', armed: true, weapon: 'portal' });
    expect(face.loadCrewFigure).toHaveBeenCalledTimes(1);
    const bodyOf = (id) => figs[id].model.parent;
    expect(bodyOf('rick').visible).toBe(true);
    expect(walker.swap()).toBe('Morty');
    // (Morty's not in yet: the stand-in walks; Rick is the one left, carrying on beside you: lib/pair.js)
    const stand = root.getObjectByName('flight-walker-stand-in');
    expect(stand.visible).toBe(true);
    expect(bodyOf('rick').parent.name).toBe('flight-walker-mate');
    await settle();
    await settle();
    expect(face.loadCrewFigure).toHaveBeenCalledTimes(2);
    expect(walker.crew()).toEqual({ who: 'Morty', mate: 'Rick', armed: true, weapon: 'laser' });
    expect(bodyOf('morty').visible).toBe(true);
    expect(stand.visible).toBe(false);
    // (and back: nothing loaded again, Rick at once)
    expect(walker.swap()).toBe('Rick');
    expect(face.loadCrewFigure).toHaveBeenCalledTimes(2);
    expect(bodyOf('rick').visible).toBe(true);
    expect(bodyOf('rick').parent.name).toBe('flight-walker');
    expect(bodyOf('morty').parent.name).toBe('flight-walker-mate');
    // (the one played is the one moved)
    const w = footing.stand(0, 0, 0);
    walker.update(1 / 30, w, [0, 0, 0]);
    expect(figs.rick.update).toHaveBeenCalledTimes(1);
    expect(figs.morty.update).not.toHaveBeenCalled();
    walker.dispose();
    expect(figs.rick.dispose).toHaveBeenCalled();
    expect(figs.morty.dispose).toHaveBeenCalled();
  });

  // (every character armed since 2026-12-15, lib/arms/carry.js: Chewie is handed his bowcaster; with no gun made
  // of it here, as with none in a hand, nothing fires)
  it('has nobody to swap to in a crew of one, and hands each their own weapon', async () => {
    const root = new THREE.Group();
    const { face, load } = fakeFace();
    face.createGunplay = vi.fn();
    const walker = createWalker(root, { footing: createFooting(SPEC, flat()), load });
    walker.begin();
    await settle();
    expect(walker.crew()).toEqual({ who: 'Chewie', mate: null, armed: false, weapon: 'bowcaster' });
    expect(walker.swap()).toBeNull();
    expect(walker.fire(vi.fn())).toBe(false);
    expect(face.createGunplay).toHaveBeenCalledWith(expect.anything(), 'bowcaster', expect.anything());
    walker.dispose();
  });

  it('brings the gun up for a shot, and tells where it leaves from once it’s level', async () => {
    const root = new THREE.Group();
    const footing = createFooting(SPEC, flat(3));
    const { guns, face, load } = cruiserFace();
    const walker = createWalker(root, { footing, load });
    walker.begin();
    await settle();
    expect(face.createGunplay).toHaveBeenCalledWith(expect.anything(), 'portal', { unit: 1, who: 'rick' });
    const w = footing.stand(20, -8, 0);
    const at = [10, 0, 0];
    walker.update(1 / 30, w, at);
    expect(guns[0].set.mock.calls.at(-1)[1].aim).toBe(0); // (lowered as they walk)
    const shot = vi.fn();
    expect(walker.fire(shot)).toBe(true);
    expect(walker.fire(shot)).toBe(false); // (one on its way)
    walker.update(1 / 30, w, at);
    expect(guns[0].set.mock.calls.at(-1)[1].aim).toBe(1);
    expect(shot).not.toHaveBeenCalled();
    for (let i = 0; i < 12; i++) walker.update(1 / 30, w, at);
    expect(shot).toHaveBeenCalledTimes(1);
    expect(guns[0].fire).toHaveBeenCalledTimes(1);
    expect(guns[0].gun.userData.portalGun.fire).toHaveBeenCalledTimes(1);
    // (from the muzzle, in the flight's own metres: by the walker, along the way they face)
    const { from, dir, flat: f } = shot.mock.calls[0][0];
    const there = footing.at(w);
    expect(Math.hypot(from[0] - there[0], from[2] - there[2])).toBeLessThan(2);
    expect(dir[0] * f[0] + dir[2] * f[1]).toBeGreaterThan(0.9);
    expect(f[0]).toBeCloseTo(-Math.sin(0), 6);
    expect(f[1]).toBeCloseTo(-Math.cos(0), 6);
    // (and let down again after)
    for (let i = 0; i < 60; i++) walker.update(1 / 30, w, at);
    expect(guns[0].set.mock.calls.at(-1)[1].aim).toBe(0);
    walker.dispose();
    expect(guns[0].dispose).toHaveBeenCalled();
  });

  it('holds the gun on the ground while it harvests, and shows one out of their own eyes', async () => {
    const root = new THREE.Group();
    const footing = createFooting(SPEC, flat());
    const { guns, face, load } = cruiserFace();
    const walker = createWalker(root, { footing, load });
    walker.begin();
    await settle();
    const w = footing.stand(0, 0, 0);
    expect(walker.harvest()).toBe(true);
    expect(guns[0].gun.userData.portalGun.harvest).toHaveBeenLastCalledWith(true);
    walker.update(1 / 30, w, [0, 0, 0]);
    expect(guns[0].set.mock.calls.at(-1)[1].aim).toBe(1);
    expect(walker.muzzle(w, [0, 0, 0])).toMatchObject({ from: expect.any(Array), flat: expect.any(Array) });
    for (let i = 0; i < 60; i++) walker.update(1 / 30, w, [0, 0, 0]);
    expect(guns[0].gun.userData.portalGun.harvest).toHaveBeenLastCalledWith(false);
    // (behind them, no second gun; out of their eyes, one made and shown, ahead of the camera)
    walker.view(1 / 30, w, [0, 0, 0], undefined, false);
    expect(face.buildGun).not.toHaveBeenCalled();
    let v = null;
    for (let i = 0; i < 90; i++) v = walker.view(1 / 30, w, [0, 0, 0], undefined, true);
    expect(face.buildGun).toHaveBeenCalledTimes(1);
    expect(face.buildGun).toHaveBeenCalledWith('portal', expect.any(Array));
    const hand = root.getObjectByName('flight-walker-hand-gun');
    expect(hand.visible).toBe(true);
    const ahead = new THREE.Vector3(v.look[0] - v.pos[0], v.look[1] - v.pos[1], v.look[2] - v.pos[2]).normalize();
    const to = hand.position.clone().sub(new THREE.Vector3(...v.pos));
    expect(to.dot(ahead)).toBeGreaterThan(0.2);
    expect(to.length()).toBeLessThan(0.6);
    // (its muzzle down the look's line)
    expect(new THREE.Vector3(0, 0, 1).applyQuaternion(hand.quaternion).dot(ahead)).toBeGreaterThan(0.99);
    walker.end();
    expect(hand.visible).toBe(false);
    walker.dispose();
    expect(hand.parent).toBeNull();
  });
});

// every file the sources reach by static imports (an import() is a chunk of its own, later)
const ROOT = fileURLToPath(new URL('../../../../', import.meta.url));
async function reach(...entries) {
  const seen = new Set(entries.map((e) => ROOT + e));
  for (const f of seen) {
    const text = uncomment(readFileSync(f, 'utf8'));
    for (const m of [...text.matchAll(FROM), ...text.matchAll(SIDE_EFFECT)]) for (const to of await resolve(m[2], f)) if (/\.jsx?$/.test(to)) seen.add(to);
  }
  return [...seen].map((f) => f.slice(ROOT.length).replaceAll('\\', '/'));
}

describe('the walker’s figures', () => {
  it('reaches the crew only lazily', async () => {
    const dir = 'src/components/expanse/flight';
    const files = readdirSync(ROOT + dir).filter((f) => /\.jsx?$/.test(f) && !/\.test\.jsx?$/.test(f));
    expect(files).toContain('walker.js');
    // (walked together, once: what any of them reaches statically)
    const got = await reach(...files.map((f) => `${dir}/${f}`));
    expect(got).toContain('src/components/universe/shared/foot.js');
    expect(got.filter((g) => /universe\/(shared\/crew|footScene|crewFigures|footFigures)\.js$/.test(g))).toEqual([]);
    // (walker.js names the crew face once, in an import())
    const text = uncomment(readFileSync(`${ROOT}${dir}/walker.js`, 'utf8'));
    expect(text.match(/universe\/shared\/crew/g)).toHaveLength(1);
    expect(text).toMatch(/import\(\s*'\.\.\/\.\.\/universe\/shared\/crew'\s*\)/);
  });
});
