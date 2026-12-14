import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { traitsOf } from '../gen/catalogue';
import { WONDER_DRAWN } from '../gen/tables';
import { planetLook, rogueLookRow, rogueTypeOf } from '../../../lib/space/planetLook';
import { ROGUE_LIGHT, createRogues, rogueLight, rogueOf } from './rogues';
import { spaceSuns } from '../../../lib/space/starlight';

const row = (id, seed, size = 40) => ({ id, kind: 'rogue', name: id, seed, size });
const entry = (r, at) => ({ id: r.id, kind: 'rogue', at, size: r.size, row: r });
const A = row('E:3,0:w4001', 11n);
const B = row('E:3,0:w4002', 12n, 60);
const C = row('E:3,0:w4003', 13n);
const WONDER = { id: 'E:3,0:w2', name: 'Miara', kind: 'rogue', seed: 99n, at: [0, 0, 0], size: 150 };
const LEGACY = { id: WONDER.id, kind: 'rogue', at: WONDER.at, size: WONDER.size * WONDER_DRAWN.rogue, legacy: true, wonder: WONDER };

const fakeMake = () => {
  const made = [];
  const make = (look, opts) => {
    const b = { look, opts, group: new THREE.Group(), suns: null, update: vi.fn(), setDetail: vi.fn(), dispose: vi.fn() };
    b.setSuns = (list) => (b.suns = list.map((x) => ({ dir: x.dir.clone(), color: x.color.clone() })));
    made.push(b);
    return b;
  };
  return { made, make };
};
const camera = new THREE.PerspectiveCamera();

describe('what a rogue world is made from', () => {
  it('reads a lattice row: its type its traits’, its context the landing’s', () => {
    const r = rogueOf(entry(A, [0, 0, 0]));
    const type = traitsOf(A).type ?? 'rock';
    expect(r).toEqual({ thing: A, type, of: { id: A.id, row: A, rogue: true, type } });
  });

  it('reads a wonder’s type from its seed and its landing radius from the near body', () => {
    const thing = { ...WONDER, size: LEGACY.size };
    const type = rogueTypeOf(WONDER.seed);
    expect(rogueOf(LEGACY)).toEqual({ thing, type, of: { id: WONDER.id, row: thing, rogue: true, type } });
  });

  it('makes nothing of a row with no seed', () => {
    expect(rogueOf({ id: 'x', kind: 'rogue', at: [0, 0, 0], size: 5 })).toBeNull();
    expect(rogueOf(null)).toBeNull();
  });
});

describe('rogue worlds, near', () => {
  it('builds the nearest as bodies in their own looks, the rest plain balls in their colours', () => {
    const group = new THREE.Group();
    const { made, make } = fakeMake();
    const rogues = createRogues(group, { make, most: 2, tier: 'high' });
    rogues.update([entry(A, [100, 0, 0]), entry(B, [0, 200, 0]), entry(C, [0, 0, 300])], camera, 1_800_000_000, 5);
    expect(made).toHaveLength(2);
    expect(rogues.built()).toEqual([A.id, B.id]);
    const typeA = traitsOf(A).type ?? 'rock';
    expect(made[0].look).toEqual(planetLook(rogueLookRow(A, typeA)));
    expect(made[0].opts).toEqual({ r: A.size, tier: 'high', of: { id: A.id, row: A, rogue: true, type: typeA } });
    expect(made[1].opts.r).toBe(B.size);
    expect(made[0].group.name).toBe(`rogue:${A.id}`);
    expect(made[0].group.position.toArray()).toEqual([100, 0, 0]);
    expect(made[0].group.visible).toBe(true);
    expect(made[0].update).toHaveBeenCalledWith(5, camera, 0);
    // (the third: a stand-in, one instanced draw, in its look's colour)
    const balls = group.getObjectByName('things:rogue');
    expect(balls.isInstancedMesh).toBe(true);
    expect(balls.count).toBe(1);
    expect(balls.visible).toBe(true);
    const c = new THREE.Color();
    balls.getColorAt(0, c);
    const want = new THREE.Color(planetLook(rogueLookRow(C, traitsOf(C).type ?? 'rock')).swatch);
    expect(c.getHexString()).toBe(want.getHexString());
    const m = new THREE.Matrix4();
    balls.getMatrixAt(0, m);
    expect(new THREE.Vector3().setFromMatrixPosition(m).toArray()).toEqual([0, 0, 300]);
    expect(m.getMaxScaleOnAxis()).toBeCloseTo(C.size * 2); // (a ball half a unit in radius: the body's own radius, its size)
  });

  it('draws no stand-in when every rogue near is a body', () => {
    const group = new THREE.Group();
    const { make } = fakeMake();
    const rogues = createRogues(group, { make, most: 2 });
    rogues.update([entry(A, [1, 2, 3])], camera, 0);
    expect(group.getObjectByName('things:rogue')).toBeUndefined();
    expect(group.children).toHaveLength(1);
  });

  it('keeps a body hidden, a ball in its place, until it is readied', async () => {
    const group = new THREE.Group();
    const { made, make } = fakeMake();
    let ready;
    let ballsReady;
    const prepare = vi.fn((o) => new Promise((r) => (o.isInstancedMesh ? (ballsReady = r) : (ready = r))));
    const rogues = createRogues(group, { make, prepare, most: 1 });
    rogues.update([entry(A, [0, 0, 0])], camera, 0);
    expect(made[0].group.visible).toBe(false);
    expect(group.getObjectByName('things:rogue').count).toBe(1);
    // (the ball itself waits for its own shader: no frame compiles one)
    expect(group.getObjectByName('things:rogue').visible).toBe(false);
    ballsReady();
    await Promise.resolve();
    rogues.update([entry(A, [0, 0, 0])], camera, 0.5);
    expect(group.getObjectByName('things:rogue').visible).toBe(true);
    ready();
    await Promise.resolve();
    await Promise.resolve();
    rogues.update([entry(A, [0, 0, 0])], camera, 1);
    expect(made[0].group.visible).toBe(true);
    expect(group.getObjectByName('things:rogue').count).toBe(0);
    expect(group.getObjectByName('things:rogue').visible).toBe(false);
  });

  it('has no day side: with no star it shows by the light of space alone, from two ways, faintly', () => {
    const group = new THREE.Group();
    const { made, make } = fakeMake();
    const rogues = createRogues(group, { make, most: 2 });
    rogues.update([entry(B, [500, 0, 0])], camera, 0);
    const [key, back] = made[0].suns;
    const lit = spaceSuns();
    expect(key.color.toArray()).toEqual(lit.key);
    expect(back.color.toArray()).toEqual(lit.back);
    // (the two from opposite ways: neither side is a night)
    expect(key.dir.clone().add(back.dir).length()).toBeLessThan(1e-9);
    expect(key.dir.length()).toBeCloseTo(1, 9);
    // far under any sun's light
    expect(Math.max(...key.color.toArray())).toBeLessThan(0.2);
  });

  it('leans to the colour of the space it is in', () => {
    const group = new THREE.Group();
    const { made, make } = fakeMake();
    const space = { colour: [1, 0.1, 0.1], k: 1 };
    const rogues = createRogues(group, { make, most: 2, space: () => space });
    rogues.update([entry(A, [0, 0, 0])], camera, 0);
    expect(made[0].suns[0].color.toArray()).toEqual(spaceSuns(space).key);
  });

  it('takes a star’s light only among its worlds, by the square, and none from one far off', () => {
    const star = { at: [0, 0, 1000], colour: '#ff0000', full: 1000, reach: 9000 };
    // at its full distance: the most a rogue takes; the light of space from behind
    const near = rogueLight({ at: [0, 0, 0] }, star, null);
    expect(near.sun).toBe(ROGUE_LIGHT.most);
    expect(rogueLight({ at: [0, 0, -1000] }, star, null).sun).toBeCloseTo(0.25, 9);
    // past where its share is a sun's at all: none, however long its reach is
    expect(rogueLight({ at: [0, 0, -4000] }, star, null).sun).toBe(0);
    expect(rogueLight({ at: [0, 0, 0] }, null, null).sun).toBe(0);
    expect(ROGUE_LIGHT.most).toBeLessThan(1);

    const group = new THREE.Group();
    const { made, make } = fakeMake();
    const rogues = createRogues(group, { make, most: 2, starFor: () => star });
    rogues.update([entry(A, [0, 0, 0]), entry(B, [0, 0, -9000])], camera, 0);
    expect(made[0].suns[0].dir.toArray()).toEqual([0, 0, 1]);
    expect(made[0].suns[0].color.r).toBeCloseTo(ROGUE_LIGHT.most * 1.25);
    expect(made[0].suns[0].color.g).toBe(0);
    expect(made[0].suns[1].color.toArray()).toEqual(spaceSuns().key);
    expect(made[1].suns[0].color.toArray()).toEqual(spaceSuns().key);
  });

  it('turns on an axis of its own, on the shared clock', () => {
    const group = new THREE.Group();
    const { made, make } = fakeMake();
    const rogues = createRogues(group, { make, most: 2 });
    const rows = [entry(A, [0, 0, 0]), entry(B, [500, 0, 0])];
    rogues.update(rows, camera, 1_800_000_000);
    const then = made.map((b) => b.group.quaternion.clone());
    rogues.update(rows, camera, 1_800_000_009);
    made.forEach((b, i) => expect(b.group.quaternion.angleTo(then[i])).toBeGreaterThan(0.05));
    expect(made[0].group.quaternion.angleTo(made[1].group.quaternion)).toBeGreaterThan(1e-3);
  });

  it('draws less of each as the pace steps down', () => {
    const group = new THREE.Group();
    const { made, make } = fakeMake();
    let step = 0;
    const rogues = createRogues(group, { make, step: () => step });
    rogues.update([entry(A, [0, 0, 0])], camera, 0);
    expect(made[0].setDetail).toHaveBeenLastCalledWith(1);
    step = 2;
    rogues.update([entry(A, [0, 0, 0])], camera, 0);
    expect(made[0].setDetail).toHaveBeenLastCalledWith(0.5);
  });

  it('builds a middle-layer rogue with its own orbital look and matching landing context', () => {
    const group = new THREE.Group();
    const { made, make } = fakeMake();
    createRogues(group, { make }).update([LEGACY], camera, 0);
    const { row, type } = made[0].opts.of;
    expect(made[0].opts.r).toBe(LEGACY.size);
    expect(row).toEqual({ ...WONDER, size: LEGACY.size });
    expect(type).toBe(rogueTypeOf(WONDER.seed));
    expect(made[0].look).toEqual(planetLook(rogueLookRow(row, type)));
  });

  it('lets go a body left behind, and everything at the end', () => {
    const group = new THREE.Group();
    const { made, make } = fakeMake();
    const rogues = createRogues(group, { make, most: 1 });
    rogues.update([entry(A, [0, 0, 0]), entry(B, [9, 9, 9])], camera, 0);
    rogues.update([entry(B, [9, 9, 9])], camera, 1);
    expect(made[0].dispose).toHaveBeenCalledTimes(1);
    expect(made[0].group.parent).toBeNull();
    expect(rogues.built()).toEqual([B.id]);
    const balls = group.getObjectByName('things:rogue');
    const gone = vi.spyOn(balls.material, 'dispose');
    rogues.dispose();
    expect(made[1].dispose).toHaveBeenCalledTimes(1);
    expect(gone).toHaveBeenCalledTimes(1);
    expect(group.children).toHaveLength(0);
    expect(rogues.built()).toEqual([]);
  });
});
