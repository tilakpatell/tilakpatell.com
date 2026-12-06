// A thing that lists its own solids (placer.js's `solid: [...]`): a ring of
// stones, a compound's houses round its yard, each where the list says in
// the thing's own frame, turned with it, in place of its box.
import * as THREE from 'three';
import { afterEach, expect, it, vi } from 'vitest';
import { createPlacer, setKitLoader } from './placer';

const part = () => ({ geometry: new THREE.BoxGeometry(10, 2, 10), material: new THREE.MeshLambertMaterial({ name: 'Stone' }), local: new THREE.Matrix4(), part: 'main' });
const ROW = { file: 'ring.glb', radius: 5, height: 2, kind: 'plant' };
const fakeKit = () => ({
  manifest: Promise.resolve({ models: { Ring_1: ROW } }),
  info: () => ROW,
  model: () => Promise.resolve({ parts: [part()], radius: ROW.radius, height: ROW.height, kind: ROW.kind, tones: null }),
  lod1: () => Promise.reject(new Error('none')),
  dispose: () => {},
});

afterEach(() => setKitLoader(null));

it('stands a thing solid over each of the solids it lists, in its own frame, turned with it', async () => {
  setKitLoader(() => fakeKit());
  const world = { heightAt: () => 0, solids: { box: vi.fn(), circle: vi.fn() }, floors: [] };
  const kit = { wind: { value: 0 }, mats: { rock: new THREE.MeshLambertMaterial() }, geometry: () => new THREE.BoxGeometry(), build: () => new THREE.Group() };
  const placer = createPlacer({ parent: new THREE.Group(), kit, world, house: { material: () => new THREE.MeshLambertMaterial() } });
  await placer.put({ kind: 'ring', model: 'kit:naturemega/Ring_1', at: [100, 50], yaw: Math.PI / 2, solid: [{ circle: [4, 0, 1.5] }, { box: [0, -6, 3, 1] }] });
  // (its +x turned to -z, its -z to -x: a quarter turn)
  expect(world.solids.circle).toHaveBeenCalledTimes(1);
  const [cx, cz, r] = world.solids.circle.mock.calls[0];
  expect([cx, cz, r]).toEqual([100, 46, 1.5].map((v) => expect.closeTo(v, 6)));
  expect(world.solids.box).toHaveBeenCalledTimes(1);
  const [bx, bz, hw, hd, yaw] = world.solids.box.mock.calls[0];
  expect([bx, bz, hw, hd, yaw]).toEqual([94, 50, 3, 1, Math.PI / 2].map((v) => expect.closeTo(v, 6)));
});
