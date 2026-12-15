import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { createHouse } from '../houseNodes';
import { createFigureBatch } from './batch';
import { skinFigure } from './figure';
import { fixtureFigure } from './fixture';
import { createPalette } from './palette';
import { toNodeMaterial, withSkinNodes } from './skinNodes';

describe('toNodeMaterial', () => {
  it('makes the node material of the same kind, with its values and its own type', () => {
    const m = new THREE.MeshStandardMaterial({ color: 0x336699, roughness: 0.3, metalness: 0.5, transparent: true, opacity: 0.4 });
    const n = toNodeMaterial(m);
    expect(n.isNodeMaterial).toBe(true);
    expect(n.type).toBe('MeshStandardNodeMaterial');
    expect(n.color.getHex()).toBe(0x336699);
    expect([n.roughness, n.metalness, n.transparent, n.opacity]).toEqual([0.3, 0.5, true, 0.4]);
    expect(toNodeMaterial(n)).toBe(n);
  });

  it('refuses a kind it has no node material for', () => {
    expect(() => toNodeMaterial(new THREE.ShaderMaterial())).toThrow();
  });
});

describe('withSkinNodes', () => {
  it('skins in setupPosition, before three’s own (and so before the instancing)', () => {
    const palette = createPalette({ bones: 3, max: 2 });
    const n = withSkinNodes(new THREE.MeshLambertMaterial(), palette);
    expect(n.isNodeMaterial).toBe(true);
    expect(Object.hasOwn(n, 'setupPosition')).toBe(true);
    expect(n.positionNode).toBe(null); // (not the positionNode: that comes after the instancing)
  });

  it('takes a batch’s instance matrices as an attribute, so batches share a program', () => {
    const palette = createPalette({ bones: 3, max: 1 });
    const proto = Object.getPrototypeOf(withSkinNodes(new THREE.MeshLambertMaterial(), palette));
    const own = vi.spyOn(proto, 'setupPosition').mockImplementation(function (b) {
      return b.getUniformBufferLimit();
    });
    try {
      const n = withSkinNodes(new THREE.MeshLambertMaterial(), palette);
      const builder = { object: new THREE.Mesh(), geometry: new THREE.BufferGeometry(), getUniformBufferLimit: () => 16384 };
      expect(n.setupPosition(builder)).toBe(0); // (three's own sees no room for a uniform buffer)
      expect(own).toHaveBeenCalledTimes(1);
    } finally {
      own.mockRestore();
    }
  });

  it('is a batch’s skin on the node renderer, its shadows the material’s own', () => {
    const { mesh } = fixtureFigure({ segments: 2 });
    const batch = createFigureBatch({ mesh, max: 2, skin: withSkinNodes, castShadow: true });
    expect(batch.mesh.material.isNodeMaterial).toBe(true);
    expect(batch.mesh.customDepthMaterial).toBeUndefined();
    batch.dispose();
  });

  it('takes a world’s look as its mesh does, within two of the look’s sweeps', () => {
    // (galaxy/surface/scene.js: house.adopt(scene) every 2 s. The first swaps the
    // mesh's classic material for its node twin, so the batch is drawn anew; the
    // look's mark isn't copied, so the next takes the batch's copy on too.)
    const { model, mesh } = fixtureFigure({ segments: 2 });
    mesh.material = new THREE.MeshStandardMaterial();
    const scene = new THREE.Scene();
    const holder = new THREE.Group();
    scene.add(holder);
    holder.add(model);
    const fig = skinFigure(model, { skin: withSkinNodes });
    const batch = () => holder.children.find((o) => o.isInstancedMesh);
    const house = createHouse();
    house.adopt(scene);
    expect(mesh.material.isNodeMaterial && Boolean(mesh.material.userData.house)).toBe(true);
    fig.draw(); // (drawn anew: another material on its mesh)
    expect(batch().material.userData.house).toBeUndefined();
    house.adopt(scene);
    expect(batch().material.userData.house).toBeTruthy();
    fig.draw();
    expect(batch().material.userData.house).toBeTruthy(); // (and kept: nothing more to draw anew)
    fig.dispose();
  });
});
