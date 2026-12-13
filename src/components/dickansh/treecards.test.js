import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { cardFrame, cardGeometry, treeCards } from './treecards';

const BOX = new THREE.Box3(new THREE.Vector3(-3, -0.2, -2), new THREE.Vector3(3, 7, 4));

describe('a far tree as two crossed cards', () => {
  it('frames the model from the ground up, round its middle', () => {
    expect(cardFrame(BOX)).toEqual({ x0: -3, x1: 3, y0: 0, y1: 7, z0: -2, z1: 4, cx: 0, cz: 1 });
  });

  it('is four triangles, the front on the left of the picture and the side on its right', () => {
    const g = cardGeometry(cardFrame(BOX));
    expect(g.index.count / 3).toBe(4);
    const uv = g.getAttribute('uv');
    const pos = g.getAttribute('position');
    // (the front card stands in z = cz across x; its u from 0 to a half)
    for (let i = 0; i < 4; i++) {
      expect(pos.getZ(i)).toBe(1);
      expect(uv.getX(i)).toBeLessThanOrEqual(0.5);
    }
    // (the side card stands in x = cx across z, from z1 at u = 0.5 to z0 at u = 1, as the side view sees it)
    for (let i = 4; i < 8; i++) {
      expect(pos.getX(i)).toBe(0);
      expect(uv.getX(i)).toBeGreaterThanOrEqual(0.5);
    }
    expect([pos.getZ(4), uv.getX(4)]).toEqual([4, 0.5]);
    expect([pos.getZ(5), uv.getX(5)]).toEqual([-2, 1]);
  });

  it('leans its normals out from the crown and up, so the moon rounds it', () => {
    const g = cardGeometry(cardFrame(BOX));
    const n = g.getAttribute('normal');
    const top = new THREE.Vector3().fromBufferAttribute(n, 2); // (the front card's top right)
    expect(top.x).toBeGreaterThan(0);
    expect(top.y).toBeGreaterThan(0);
    expect(top.length()).toBeCloseTo(1);
  });

  it('wears one picture of its own, an instanced draw for every tree of the kind, and frees it all', () => {
    const geometry = new THREE.BoxGeometry(6, 7, 6).translate(0, 3.5, 0);
    const leaf = new THREE.MeshStandardMaterial({ alphaTest: 0.5 });
    const cards = treeCards([{ geometry, material: leaf, local: new THREE.Matrix4() }], 12, { size: 64 });
    expect(cards.mesh.isInstancedMesh).toBe(true);
    expect(cards.mesh.count).toBe(12);
    expect(cards.mesh.material.map).toBeTruthy();
    expect(cards.mesh.material.map.image.width).toBe(128);
    cards.dispose();
    geometry.dispose();
    leaf.dispose();
  });
});
