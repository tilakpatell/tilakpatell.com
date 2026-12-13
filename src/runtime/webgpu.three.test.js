// What leftBehind leans on in three itself, against the real three (webgpu.test.js
// mocks it): the shared model nodes three/tsl exports, and that each one takes
// its object from the frame before reading it, so leave()'s null is never seen.
import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import * as tsl from 'three/tsl';
import { ModelNode } from 'three/webgpu';
import { leftBehind, sharedModelNodes } from './webgpu';

describe('three’s shared model nodes (leftBehind’s leave)', () => {
  it('are the six ModelNodes three/tsl exports', () => {
    const nodes = sharedModelNodes(tsl, ModelNode);
    const names = Object.entries(tsl).filter(([, v]) => nodes.includes(v)).map(([k]) => k).sort();
    expect(names).toEqual(['modelDirection', 'modelPosition', 'modelRadius', 'modelScale', 'modelViewPosition', 'modelWorldMatrix']);
  });

  it('each takes its object from the frame before reading it, so a null left at leave() is never seen', () => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial());
    mesh.updateMatrixWorld();
    const camera = new THREE.PerspectiveCamera();
    for (const node of sharedModelNodes(tsl, ModelNode)) {
      const was = node.object3d;
      node.object3d = null;
      node.update({ object: mesh, camera });
      expect(node.object3d).toBe(mesh);
      node.object3d = was;
    }
    expect(tsl.modelWorldMatrix.uniformNode.value).toBe(mesh.matrixWorld);
  });

  it('leave() lets go of the last mesh each one held', () => {
    const nodes = sharedModelNodes(tsl, ModelNode);
    const held = nodes.map((n) => n.object3d);
    for (const n of nodes) n.object3d = new THREE.Object3D();
    leftBehind({ _objects: { _renderObjects: new Set() } }, nodes).leave();
    expect(nodes.every((n) => n.object3d === null)).toBe(true);
    nodes.forEach((n, i) => (n.object3d = held[i]));
  });

  it('a mocked three with no ModelNode gives none', () => {
    expect(sharedModelNodes(tsl, undefined)).toEqual([]);
    expect(vi.isMockFunction(ModelNode)).toBe(false);
  });
});
