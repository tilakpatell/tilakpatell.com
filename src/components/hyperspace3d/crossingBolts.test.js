import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { FOE_FILES, crossingBolts, warmFoes } from './crossingBolts';
import { BACK, TUMBLE, foesOf, shootersOf, shotsBy } from './crossingFire';
import { SHIP_NEAR } from './crossing';

const TARGET = { at: [0, -0.6, -SHIP_NEAR], half: [0.45, 0.19] };
// a Gromflomite as the map builds one: a group a unit long, its wings buzzing on update
const builder = () => {
  const made = [];
  const make = vi.fn(() => {
    const group = new THREE.Group();
    group.add(new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.3, 1), new THREE.MeshStandardMaterial()));
    const m = { group, update: vi.fn(), dispose: vi.fn() };
    made.push(m);
    return m;
  });
  return { make, made };
};
const half = () => 0.5;
const seeded = (seed) => () => {
  seed = (seed + 0x6d2b79f5) >>> 0;
  let t = seed;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const boltsShown = (f) => f.holder.children.filter((o) => !o.isMesh && !o.isPoints && o.children.length === 2 && o.visible && o.scale.y > 0.01);
// the shots this crossing fires, as crossingBolts.js rolls them (its own random numbers: `half`)
const shotsOf = (look, s = 9) => shotsBy(look, shootersOf(look, [], half), s);
const FIRE_AT = 4; // (the Star Destroyer’s shots a pass: crossingFire.js’s FIRE.gate.at)

describe('the fire through a crossing, drawn', () => {
  it('fires through the four great portals only, and through the Rift only with Gromflomites to fire', () => {
    expect(crossingBolts('hyper')).toBeNull();
    expect(crossingBolts('rift', { make: null })).toBeNull();
    const gate = crossingBolts('gate', { rand: half });
    expect(gate).not.toBeNull();
    const { make } = builder();
    expect(crossingBolts('rifthome', { make, rand: half })).not.toBeNull();
    expect(make).toHaveBeenCalledWith('gromflomite');
  });

  it('has every part in the scene from the start, unseen, so its shaders link before the first frame', () => {
    const f = crossingBolts('gate', { rand: half });
    let meshes = 0;
    f.holder.traverse((o) => {
      if (o.isMesh || o.isPoints) meshes += 1;
      if (o.isMesh || o.isPoints) expect(o.visible).toBe(true);
    });
    expect(meshes).toBeGreaterThan(3);
    for (const o of f.holder.children) if (!o.isPoints) expect(o.scale.x).toBeLessThan(0.01);
  });

  it('fires a bolt from the Star Destroyer at the ship, and lets one through to the shields unless raised', () => {
    const f = crossingBolts('gate', { rand: half });
    const [first] = shotsOf('gate');
    f.update(first.launch - 0.01, { target: TARGET });
    expect(boltsShown(f)).toHaveLength(0);
    f.update((first.launch + first.arrive) / 2, { target: TARGET });
    const [bolt] = boltsShown(f);
    expect(bolt).toBeTruthy();
    expect(bolt.position.z).toBeLessThan(-SHIP_NEAR); // (on its way, between them)
    f.update(first.arrive + 0.01, { target: TARGET });
    expect(f.state).toMatchObject({ hit: 1, turned: 0, last: 'hit' });
    expect(f.shake).toBeGreaterThan(0.9);
    f.update(first.arrive + 0.31, { target: TARGET }); // (before the next lands)
    expect(f.shake).toBeLessThan(1e-9);
  });

  it('turns a bolt back at the Star Destroyer with a timed press', () => {
    const f = crossingBolts('gate', { rand: half });
    const [first] = shotsOf('gate');
    f.update(first.arrive - 0.2, { target: TARGET });
    expect(f.state.prompt).toBe('ready');
    expect(f.press()).toBe(true);
    f.update(first.arrive + 0.01, { target: TARGET });
    expect(f.state).toMatchObject({ turned: 1, hit: 0, last: 'turned' });
    expect(f.shake).toBe(0);
    // back the way it came, away from the ship
    f.update(first.arrive + BACK / 2, { target: TARGET });
    const back = boltsShown(f).find((b) => b.position.z < -SHIP_NEAR - 5);
    expect(back).toBeTruthy();
  });

  it('presses nothing while nothing is fired, nor once the hold lets the ship go on', () => {
    const f = crossingBolts('gate', { rand: half });
    f.update(0.5, { target: TARGET });
    expect(f.state.prompt).toBeNull();
    expect(f.press()).toBe(false);
    const [first] = shotsOf('gate');
    f.update(first.launch - 0.3, { target: TARGET, firing: false });
    expect(f.state.prompt).toBeNull();
    f.update(first.arrive + 0.2, { target: TARGET, firing: false });
    expect(f.state.hit + f.state.turned).toBe(0);
  });

  it('flies the Gromflomites down their lanes, buzzing, and one struck by its own bolt tumbles away', () => {
    const { make, made } = builder();
    const f = crossingBolts('rift', { make, rand: seeded(5) });
    const foes = f.holder.children.filter((o) => o.children[0]?.children[0]?.isGroup);
    expect(foes.length).toBeGreaterThanOrEqual(3);
    expect(made).toHaveLength(1); // (one built, a copy for each)
    // (the same chance again: its first shot)
    const rand = seeded(5);
    const [first] = shotsBy('rift', shootersOf('rift', foesOf('rift', rand), rand), 9);
    for (let s = 0.5; s < first.arrive - 0.15; s += 0.02) f.update(s, { target: TARGET });
    expect(foes.some((h) => h.visible)).toBe(true);
    expect(f.press(first.arrive - 0.15)).toBe(true);
    for (let s = first.arrive - 0.15; s < first.arrive + BACK + 0.4; s += 0.02) f.update(s, { target: TARGET });
    expect(f.state.turned).toBeGreaterThanOrEqual(1);
    expect(made[0].update).toHaveBeenCalled();
    const tumbling = foes.filter((h) => h.visible && Math.abs(h.rotation.x) > 0.5);
    expect(tumbling).toHaveLength(1);
    for (let s = first.arrive + BACK + 0.4; s < first.arrive + BACK + TUMBLE + 0.2; s += 0.05) f.update(s, { target: TARGET });
    expect(foes.filter((h) => h.visible && Math.abs(h.rotation.x) > 0.5)).toHaveLength(0); // (gone, tumbled away)
    f.dispose();
    expect(made[0].dispose).toHaveBeenCalled();
  });

  it.each(['rift', 'rifthome'])('finishes the rendered volley in %s and leaves a quiet exit between repeats', (look) => {
    const { make } = builder();
    const f = crossingBolts(look, { make, rand: seeded(3) });
    const foes = foesOf(look, seeded(3));
    const shooters = shootersOf(look, foes);
    const every = shooters[0].every;
    const firstVolley = shotsBy(look, shooters, every).filter((shot) => shot.round === 0);
    const shots = firstVolley.length;
    const last = firstVolley[shots - 1];

    f.update(1, { target: null });
    expect(f.holding).toBe(false);
    for (let s = 1; s < last.arrive - 0.1; s += 0.05) {
      f.update(s, { target: TARGET });
      expect(f.holding).toBe(true);
    }
    f.update(last.arrive - 0.1, { target: TARGET });
    expect(f.press()).toBe(true);
    f.update(last.arrive + BACK, { target: TARGET });
    expect(f.state.hit + f.state.turned).toBe(shots);
    expect(f.state.last).toBe('turned');
    expect(f.holding).toBe(true);
    f.update(every, { target: TARGET });
    expect(f.holding).toBe(false);

    // If the next page was still loading, an attacker already visible gets its whole pass too.
    f.update(every + foes[0].at + 0.05, { target: TARGET });
    expect(f.holding).toBe(true);
    f.update(2 * every, { target: TARGET });
    expect(f.holding).toBe(false);
    f.update(2 * every + 0.01, { target: null, firing: false });
    f.update(2 * every + foes[0].at + 0.05, { target: null, firing: false });
    expect(f.holding).toBe(false);
    expect(f.holder.children.filter((o) => o.visible && o.children[0]?.children[0]?.isGroup)).toHaveLength(0);
    f.dispose();
  });

  it('takes the foes’ builder as a page warms a crossing, once, and none for a jump', async () => {
    const load = vi.fn(async () => ({ buildTraffic: () => null }));
    await warmFoes('hyper', load);
    expect(load).not.toHaveBeenCalled();
    await warmFoes('gate', load);
    expect(load).toHaveBeenCalledTimes(1);
    await warmFoes('rift', load);
    await warmFoes('rifthome', load);
    expect(load).toHaveBeenCalledTimes(1); // (kept)
  });

  it('flies the Meshy Gromflomite through the Rift once its file is here, not the one built in code', async () => {
    // (an upright figure in its file, taller than it is deep)
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.4, 1.8, 0.3), new THREE.MeshStandardMaterial({ color: '#6a7436' }));
    const scene = new THREE.Group();
    scene.add(body);
    const loadModel = vi.fn(async () => ({ scene }));
    await warmFoes('rift', async () => ({ buildTraffic: () => null }), loadModel);
    expect(loadModel).toHaveBeenCalledWith(FOE_FILES.gromflomite);
    const f = crossingBolts('rift', { rand: seeded(3) });
    const shared = [];
    f.holder.traverse((o) => o.isMesh && o.geometry.attributes.position === body.geometry.attributes.position && shared.push(o));
    // (one a Gromflomite of the wave, each its own copy, sharing the file's data)
    expect(shared.length).toBeGreaterThan(0);
    const copies = new Set(shared.map((o) => o.material));
    expect(copies.size).toBeGreaterThanOrEqual(1);
    for (const m of copies) expect(m).not.toBe(body.material);
    f.dispose();
  });

  it('flies TIEs at the ship through the gates, the Star Destroyer firing too, and holds the tunnel for their wave', () => {
    const { make } = builder();
    const f = crossingBolts('gate', { make, rand: seeded(4) });
    expect(make).toHaveBeenCalledWith('tie');
    const rand = seeded(4);
    const foes = foesOf('gate', rand);
    const shooters = shootersOf('gate', foes, rand);
    const ties = shooters.filter((sh) => sh.foe);
    expect(ties.length).toBe(foes.length);
    const { waveEnd } = ties[0];
    expect(waveEnd).toBeGreaterThan(6); // (a tunnel of a length, as the Rift’s)
    for (let s = 1; s < waveEnd - 0.1; s += 0.1) {
      f.update(s, { target: TARGET });
      expect(f.holding).toBe(true);
    }
    f.update(waveEnd + 0.05, { target: TARGET });
    expect(f.holding).toBe(false);
    // the destroyer’s fire and the TIEs’ both met the ship, and each told
    const events = f.takeEvents();
    expect(events.length).toBe(f.state.hit + f.state.turned);
    expect(events.length).toBeGreaterThanOrEqual(FIRE_AT + 2 * ties.length);
    expect(f.takeEvents()).toEqual([]);
    f.dispose();
  });

  it('shows the ring closing on the ship as a bolt comes in, and a muzzle flash as it’s fired', () => {
    const f = crossingBolts('gate', { rand: half });
    const [first] = shotsOf('gate');
    const ring = f.holder.children.find((o) => o.geometry?.type === 'RingGeometry');
    const sprites = () => f.holder.children.filter((o) => o.isSprite && o.visible);
    f.update(first.launch + 0.02, { target: TARGET });
    expect(sprites().length).toBeGreaterThan(0); // (the muzzle’s flash)
    const wide = ring.scale.x;
    expect(ring.visible).toBe(true);
    f.update(first.arrive - 0.05, { target: TARGET });
    expect(ring.scale.x).toBeLessThan(wide); // (closing)
    expect(ring.material.color.r).toBeGreaterThan(1); // (white: a press now would turn it)
    expect(f.incoming()).not.toBeNull();
  });
});
