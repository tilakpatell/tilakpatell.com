import * as THREE from 'three';
import { expect, it, vi } from 'vitest';
import { loadProp } from '../meshyProps';
import { createRays } from './rays';

vi.mock('../meshyProps', () => ({ loadProp: vi.fn(), propNow: () => undefined }));
vi.mock('./glow', async (original) => ({ ...(await original()), spotTexture: () => new THREE.Texture() }));

it('leaves the shard models and buffers alone until a world sheds rock, and again when the last shard goes', () => {
  const parent = new THREE.Group();
  const camera = new THREE.PerspectiveCamera();
  const rays = createRays(parent);
  const batches = [];
  parent.traverse((o) => {
    if (o.isInstancedMesh && o.geometry.getAttribute('aHeat')) batches.push(o);
  });
  const versions = () => batches.map((mesh) => mesh.instanceMatrix.version);
  const frame = (list) => {
    rays.shards(list);
    rays.update(1 / 60, camera);
  };
  const visible = () => {
    const shown = [];
    parent.traverseVisible((o) => {
      if (o.isSprite) shown.push(o);
    });
    return shown;
  };
  const rock = { pos: [1, 0, 0], life: 100, seed: 7, r: 1 };
  const empty = versions();
  frame([]);
  frame([]);
  expect(versions()).toEqual(empty);
  expect(loadProp).not.toHaveBeenCalled();
  frame([rock, rock]);
  expect(visible()).toHaveLength(2);
  expect(loadProp.mock.calls.map(([name]) => name)).toEqual(['chunk', 'shard', 'slab']);
  const full = versions();
  expect(full).not.toEqual(empty);
  frame([]);
  expect(versions()).toEqual(full);
  expect(visible()).toHaveLength(0);
  frame([rock]);
  expect(visible()).toHaveLength(1);
  const unused = new THREE.Matrix4();
  batches[1].getMatrixAt(0, unused);
  expect(new THREE.Vector3().setFromMatrixScale(unused).length()).toBe(0);
  expect(loadProp).toHaveBeenCalledTimes(3);
  rays.dispose();
});
