import * as THREE from 'three';
import { expect, it, vi } from 'vitest';
import { mapLength } from '../../../../data/hulls';
import { loadFighter } from './fighter';

it('launches a true-size TIE nose first and leaves its shared model in the cache', async () => {
  const scene = new THREE.Group();
  scene.name = 'Imperial TIE';
  const shell = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 4), new THREE.MeshStandardMaterial());
  shell.geometry.userData.shared = true;
  scene.add(shell);
  const free = vi.spyOn(shell.geometry, 'dispose');
  const request = vi.fn(async () => ({ scene }));
  const f = await loadFighter(request);
  expect(request).toHaveBeenCalledWith('/models/imperial/tie-fighter.glb');
  expect(f.group.getWorldDirection(new THREE.Vector3()).z).toBeCloseTo(-1);
  const model = f.group.children[0];
  f.group.updateMatrixWorld(true);
  expect(new THREE.Box3().setFromObject(model.children[0]).getSize(new THREE.Vector3()).z).toBeCloseTo(mapLength('tie'));
  f.park(true);
  expect(model.getObjectByName('Ion exhaust').visible).toBe(false);
  f.park(false);
  expect(model.getObjectByName('Ion exhaust').visible).toBe(true);
  f.dispose();
  expect(free).not.toHaveBeenCalled();
  expect(scene.children).toHaveLength(1);
});

it('requires the close fighter and never substitutes an untextured distant mesh', async () => {
  const load = vi.fn(async () => null);
  expect(await loadFighter(load)).toBeNull();
  expect(load).toHaveBeenCalledExactlyOnceWith('/models/imperial/tie-fighter.glb');
});
