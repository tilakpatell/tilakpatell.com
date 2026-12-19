import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { createNpcs } from './npcs';
import { drawnHull } from '../../lib/three/drawnHull';
import { NPCS } from './npcs/index';

// a fleet as glbFleet.js is one, its models only groups
const fakeFleet = () => ({
  want: vi.fn(),
  loaded: () => false,
  make: (kind) => ({ kind, group: new THREE.Group(), size: new THREE.Vector3(1, 1, 1), fit: 1, update() {}, dispose: vi.fn() }),
});
// the characters drawn here (a wingman or a bounty hunter is someone else's to draw)
const drawn = Object.values(NPCS).filter((c) => c.brain !== 'wingman' && c.brain !== 'bounty');
const enemy = drawn.find((c) => c.role === 'enemy');
const friend = drawn.find((c) => c.role !== 'enemy');

describe('the characters, as bodies for ship contact', () => {
  it('answers an enemy as a foe and anyone else as a friend, each where it is', () => {
    const npcs = createNpcs(new THREE.Group(), { fleet: fakeFleet(), rand: () => 0.5 });
    const a = npcs.add(enemy, { x: 0, y: 0, z: -10 });
    const b = npcs.add(friend, { x: 5, y: 0, z: -10 });
    const bodies = npcs.bodies;
    expect(bodies.find((o) => o.id === a)).toMatchObject({ key: `n:${a}`, kind: enemy.ship, side: 'foe', size: enemy.size ?? 0.4, at: { x: 0, y: 0, z: -10 } });
    expect(bodies.find((o) => o.id === b)).toMatchObject({ key: `n:${b}`, side: 'friend' });
    npcs.dispose();
  });

  it('takes a ram on a foe as a shot’s hit on it, and none on a friend', () => {
    const npcs = createNpcs(new THREE.Group(), { fleet: fakeFleet(), rand: () => 0.5 });
    const a = npcs.add(enemy, { x: 0, y: 0, z: -10 });
    npcs.add(friend, { x: 5, y: 0, z: -10 });
    const foe = npcs.bodies.find((o) => o.id === a);
    const hp = npcs.targets.find((t) => t.id === a).hp;
    const r = foe.hit(1);
    expect(r).toMatchObject({ id: a, kind: enemy.ship, down: hp <= 1 });
    expect(r.at).toBeInstanceOf(THREE.Vector3);
    expect(npcs.bodies.find((o) => o.side === 'friend').hit(4)).toBeNull();
    npcs.dispose();
  });
});

describe('the characters’ ships, hit on their hulls', () => {
  // every ship a flat wing, 1 long and 0.8 wide, and its hull made from it
  const wing = () => {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.02, 1), new THREE.MeshStandardMaterial()));
    return g;
  };
  const hull = drawnHull(wing());
  const fleet = () => ({ want: vi.fn(), loaded: () => false, make: (kind) => ({ kind, group: wing(), size: new THREE.Vector3(0.8, 0.02, 1), fit: 1, update() {}, dispose: vi.fn() }) });
  const world = { you: null, hunters: [], stations: [], solids: [], next: null, heat: 0, shield: 100, stims: [] };
  const size = enemy.size ?? 0.4;
  const flying = (hulls) => {
    const npcs = createNpcs(new THREE.Group(), { fleet: fleet(), rand: () => 0.5, hulls });
    const id = npcs.add(enemy, { x: 0, y: 0, z: -10 });
    npcs.update(1e-4, 0, world); // (drawn where it is)
    const at = npcs.bodies.find((o) => o.id === id).at;
    return { npcs, id, at: { ...at } };
  };
  // straight down past its middle, `side` to its side (it has barely moved: its wing lies in the map's x and z still, whichever way it points)
  const down = (npcs, at, side, up = 3) => npcs.hit(new THREE.Vector3(at.x + side, at.y + up, at.z + side), new THREE.Vector3(at.x + side, at.y - up, at.z + side), 0);

  it('asks for the hull of the ship it flies', () => {
    const hulls = { want: vi.fn(), get: () => hull };
    flying(hulls);
    expect(hulls.want).toHaveBeenCalledWith([enemy.ship]);
  });

  it('lands a shot on its plating, facing the way the plating does', () => {
    const { npcs, id, at } = flying({ want() {}, get: () => hull });
    const h = down(npcs, at, 0);
    expect(h.id).toBe(id);
    expect(h.at.y).toBeCloseTo(at.y + 0.01 * size, 3);
    expect(Math.abs(h.normal.y)).toBeCloseTo(1, 3);
  });

  it('lets a shot by over its back that the ball round it took', () => {
    const across = (npcs, at, y) => npcs.hit(new THREE.Vector3(at.x - 3, at.y + y, at.z), new THREE.Vector3(at.x + 3, at.y + y, at.z), 0);
    const ball = flying(null);
    expect(across(ball.npcs, ball.at, size * 0.7)).not.toBeNull(); // (inside 0.9 of its size and a bit)
    const shaped = flying({ want() {}, get: () => hull });
    expect(across(shaped.npcs, shaped.at, size * 0.7)).toBeNull();
    // (a hair over the plating still lands on it: the guns are forgiving, in the ship's shape)
    const near = across(shaped.npcs, shaped.at, size * 0.1);
    expect(near.id).toBe(shaped.id);
    expect(near.at.y).toBeLessThan(shaped.at.y + size * 0.05);
  });

  it('is the ball still while the hull is not made', () => {
    const { npcs, at } = flying({ want() {}, get: () => null });
    expect(down(npcs, at, 0)).not.toBeNull();
  });
});

describe('the characters’ ships, coming and going', () => {
  const world = () => ({ you: { x: 0, y: 0, z: 0, heading: 0, speed: 3 }, hunters: [], stations: [], solids: [], next: null, heat: 0, shield: 100, stims: [] });
  const shipOf = (parent) => parent.children.find((c) => c.isGroup);
  const flashesShown = (parent) => parent.children.filter((c) => c.isMesh && c.name === 'a jump’s flash' && c.visible).length;

  it('drops out of hyperspace long and flashing, and settles to its size', () => {
    const parent = new THREE.Group();
    const npcs = createNpcs(parent, { fleet: fakeFleet(), rand: () => 0.5 });
    npcs.add(friend, { x: 0, y: 0, z: -80 });
    const w = world();
    npcs.update(1 / 60, 0, w);
    const g = shipOf(parent);
    expect(g.scale.z).toBeGreaterThan(g.scale.x * 2);
    expect(flashesShown(parent)).toBe(1);
    for (let i = 0; i < 120; i++) npcs.update(1 / 60, i / 60, w);
    const size = (friend.size ?? 0.4) * 1;
    expect(g.scale.x).toBeCloseTo(size, 6);
    expect(g.scale.z).toBeCloseTo(size, 6);
    expect(flashesShown(parent)).toBe(0);
    npcs.dispose();
  });

  it('reveals a ship already at work on location without a flash or a stretched hull', () => {
    const parent = new THREE.Group();
    const npcs = createNpcs(parent, { fleet: fakeFleet(), rand: () => 0.5 });
    npcs.add(friend, { x: 0, y: 0, z: -80 }, { established: true });
    const g = shipOf(parent);
    expect(g.visible).toBe(false);
    expect(g.position.z).toBe(-80);
    const w = world();
    npcs.update(1 / 60, 0, w);
    expect(g.visible).toBe(true);
    expect(g.scale.x).toBeLessThan(friend.size * 0.01);
    expect(g.scale.z).toBe(g.scale.x);
    expect(flashesShown(parent)).toBe(0);
    for (let i = 0; i < 160; i++) npcs.update(1 / 60, i / 60, w);
    expect(g.scale.x).toBeCloseTo(friend.size);
    npcs.dispose();
  });

  it('starts an established hull’s reveal when its shader is ready', () => {
    const parent = new THREE.Group();
    const fleet = fakeFleet();
    const inner = new THREE.Group();
    inner.userData.preparing = true;
    const model = fleet.make(friend.ship);
    model.group.add(inner);
    fleet.make = () => model;
    const npcs = createNpcs(parent, { fleet });
    npcs.add(friend, { x: 0, y: 0, z: -80 }, { established: true });
    const w = world();
    for (let i = 0; i < 4; i++) npcs.update(1, i, w);
    expect(model.group.scale.x).toBe(0);
    delete inner.userData.preparing;
    npcs.update(1 / 60, 4, w);
    expect(model.group.scale.x).toBeGreaterThan(0);
    expect(model.group.scale.x).toBeLessThan(friend.size * 0.01);
    expect(flashesShown(parent)).toBe(0);
    npcs.dispose();
  });

  it('jumps out when it leaves, rather than going between two frames', () => {
    const parent = new THREE.Group();
    const npcs = createNpcs(parent, { fleet: fakeFleet(), rand: () => 0.5 });
    npcs.add(friend, { x: 0, y: 0, z: -80 });
    const w = world();
    for (let i = 0; i < 150; i++) npcs.update(1 / 60, i / 60, w);
    const me = npcs.live[0];
    me.leaving = true;
    me.left = -Infinity;
    npcs.update(1 / 60, 3, w);
    expect(npcs.count).toBe(0);
    // (its brain has let it go; its ship is still drawn, on its way out)
    const g = shipOf(parent);
    expect(g).toBeTruthy();
    for (let i = 0; i < 30; i++) npcs.update(1 / 60, 3 + i / 60, w);
    expect(g.scale.z).toBeGreaterThan(g.scale.x);
    for (let i = 0; i < 60; i++) npcs.update(1 / 60, 4 + i / 60, w);
    expect(shipOf(parent)).toBeUndefined();
    npcs.dispose();
  });

  it('is gone at once when it’s shot down: the scene blows it up', () => {
    const parent = new THREE.Group();
    const npcs = createNpcs(parent, { fleet: fakeFleet(), rand: () => 0.5 });
    const a = npcs.add(enemy, { x: 0, y: 0, z: -40 });
    const w = world();
    for (let i = 0; i < 100; i++) npcs.update(1 / 60, i / 60, w);
    const foe = npcs.bodies.find((o) => o.id === a);
    expect(foe.hit(1e6).down).toBe(true);
    npcs.update(1 / 60, 2, w);
    expect(shipOf(parent)).toBeUndefined();
    npcs.dispose();
  });

  it('swaps a cold-loaded NPC stand-in once fleet.loaded turns true and pauses hyperIn while preparing', () => {
    const parent = new THREE.Group();
    let here = false;
    const made = [];
    const fleet = {
      want: vi.fn(),
      loaded: (k) => here && k === friend.ship,
      make: (kind) => {
        const group = new THREE.Group();
        const inner = new THREE.Group();
        if (!here) inner.userData.preparing = true;
        group.add(inner);
        const m = { kind, group, size: new THREE.Vector3(1, 1, 1), fit: 1, model: here || undefined, update() {}, dispose: vi.fn() };
        made.push(m);
        return m;
      },
    };
    const npcs = createNpcs(parent, { fleet, rand: () => 0.5 });
    npcs.add(friend, { x: 0, y: 0, z: -80 });
    const w = world();
    for (let i = 0; i < 4; i++) npcs.update(0.5, i * 0.5, w);
    expect(made[0].group.visible).toBe(false);
    expect(made[0].group.scale.x).toBe(0);
    here = true;
    npcs.update(1 / 60, 2.02, w);
    expect(made[0].dispose).toHaveBeenCalledTimes(1);
    expect(made[1].model).toBe(true);
    expect(made[1].group.visible).toBe(true);
    expect(made[1].group.scale.z).toBeGreaterThan(made[1].group.scale.x * 2);
    expect(flashesShown(parent)).toBe(1);
    npcs.dispose();
  });

  it('drops an established port visitor out of hyperspace when it starts near the player', () => {
    const parent = new THREE.Group();
    const npcs = createNpcs(parent, { fleet: fakeFleet(), rand: () => 0.5 });
    const route = { host: { at: [0, 0, -80] }, radius: 12, speed: 2, phase: 0 };
    npcs.add(friend, { x: 12, y: 8, z: -80 }, { established: true, route });
    npcs.update(1 / 60, 0, { ...world(), spaceT: 0 });
    const g = shipOf(parent);
    expect(g.scale.z).toBeGreaterThan(g.scale.x * 2);
    expect(flashesShown(parent)).toBe(1);
    npcs.dispose();
  });
});

