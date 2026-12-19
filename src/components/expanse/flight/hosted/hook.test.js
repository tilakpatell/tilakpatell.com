import * as THREE from 'three';
import { expect, it, vi } from 'vitest';
import { hostedHook, keepsDepth } from './hook';

// a scene as the hosted flight has it: the leaves (drawn to depth alone) and a thing standing off the eye
function world() {
  const scene = new THREE.Scene();
  const root = new THREE.Group();
  const leaf = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ name: 'flight-ground-hosted' }));
  const tower = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial());
  tower.position.set(3000, 0, 0);
  root.add(leaf, tower);
  scene.add(root);
  const camera = new THREE.PerspectiveCamera(60, 1, 1, 48000);
  camera.updateMatrixWorld();
  return { scene, root, leaf, tower, camera };
}

function gl(seen) {
  return {
    autoClear: true,
    clearDepth: vi.fn(),
    render: vi.fn((scene) => seen.push({ leaf: seen.leaf.visible, background: scene.background, towerY: seen.tower.position.y })),
  };
}

it('keeps Astra’s depth only where it was written between this camera’s planes', () => {
  const { camera } = world();
  expect(keepsDepth({ depth: [1, 48000] }, camera)).toBe(true);
  expect(keepsDepth({ depth: [0.045, 5500] }, camera)).toBe(false);
  expect(keepsDepth({}, camera)).toBe(false);
  expect(keepsDepth(undefined, camera)).toBe(false);
});

it('with Astra’s depth kept, nothing is cleared and the leaves are not drawn; they are back after', () => {
  const { scene, root, leaf, tower, camera } = world();
  const seen = Object.assign([], { leaf, tower });
  const g = gl(seen);
  hostedHook({ scene, camera, radius: 1000e3, roots: [root] })(g, { depth: [camera.near, camera.far] });
  expect(g.clearDepth).not.toHaveBeenCalled();
  expect(seen).toHaveLength(1);
  expect(seen[0].leaf).toBe(false);
  // (the far thing is still let down by the sphere's fall while it is drawn, and put back)
  expect(seen[0].towerY).toBeLessThan(-1);
  expect(leaf.visible).toBe(true);
  expect(tower.position.y).toBe(0);
  expect(g.autoClear).toBe(true);
});

it('without it, the depth is cleared and the leaves are drawn to it', () => {
  const { scene, root, leaf, tower, camera } = world();
  const seen = Object.assign([], { leaf, tower });
  const g = gl(seen);
  hostedHook({ scene, camera, radius: 1000e3, roots: [root] })(g, { depth: [0.045, 5500] });
  expect(g.clearDepth).toHaveBeenCalledTimes(1);
  expect(seen[0].leaf).toBe(true);
  hostedHook({ scene, camera, radius: 1000e3, roots: [root] })(g);
  expect(g.clearDepth).toHaveBeenCalledTimes(2);
});
