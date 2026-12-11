import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { crateFace, createStallGoods, twistOf } from './stallGoods';
import { LIFT } from './kitCrate';

describe("a station's stalls' goods", () => {
  it('draws every crate as one instance of one mesh, in its colour, standing on its foot', () => {
    const crates = [
      { x: 1, y: 0, z: 2, size: 0.6, colour: '#ff0000' },
      { x: 1, y: 0.6, z: 2, size: 0.42, colour: '#00ff00' },
      { x: -3, y: 0, z: 2, size: 0.52, colour: '#0000ff' },
    ];
    const g = createStallGoods(crates);
    expect(g.mesh).toBeInstanceOf(THREE.InstancedMesh);
    expect(g.mesh.count).toBe(3);
    const m = new THREE.Matrix4();
    const p = new THREE.Vector3();
    const q = new THREE.Quaternion();
    const s = new THREE.Vector3();
    g.mesh.getMatrixAt(1, m);
    m.decompose(p, q, s);
    expect(p.y).toBeCloseTo(0.6 + 0.21);
    expect(s.x).toBeCloseTo(0.42);
    const c = new THREE.Color();
    g.mesh.getColorAt(2, c);
    expect(c.getHexString()).toBe('0000ff');
    g.dispose();
  });
  it('wears a crate’s face: a dark frame and brace over lighter planks', () => {
    const face = crateFace(32);
    expect(face).toHaveLength(32 * 32 * 4);
    const at = (x, y) => face[(y * 32 + x) * 4];
    expect(at(0, 16)).toBeLessThan(at(20, 13)); // (the frame darker than a plank)
    expect(at(10, 10)).toBeLessThan(at(20, 13)); // (the brace too)
    const g = createStallGoods([{ x: 0, y: 0, z: 0, size: 0.5, colour: '#ffffff' }]);
    expect(g.mesh.material.map.image.width).toBe(32);
    g.dispose();
  });
  it('draws the kit’s own crate where it’s given, one instanced mesh a part, each crate its good’s colour and size, a little turned', () => {
    const crate = {
      parts: [
        { geometry: new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), material: new THREE.MeshStandardMaterial({ name: 'MI_Trim_01', color: '#808080' }) },
        { geometry: new THREE.PlaneGeometry(0.4, 0.1).translate(0, 0.5, 0.51), material: new THREE.MeshStandardMaterial({ name: 'MI_Decal_Red' }) },
      ],
      size: [1, 1, 1],
    };
    const crates = [
      { x: 1, y: 0, z: 2, size: 0.6, colour: '#ff0000' },
      { x: 1, y: 0.6, z: 2, size: 0.42, colour: '#00ff00' },
    ];
    const g = createStallGoods(crates, { crate });
    expect(g.mesh).toBeInstanceOf(THREE.Group);
    expect(g.mesh.children).toHaveLength(2);
    for (const mesh of g.mesh.children) {
      expect(mesh).toBeInstanceOf(THREE.InstancedMesh);
      expect(mesh.count).toBe(2);
    }
    // (the sheet's own colour lifted, so the tint is the good's and reads under the inside's lights)
    expect(g.mesh.children[0].material.color.r).toBeCloseTo(LIFT);
    const m = new THREE.Matrix4();
    const p = new THREE.Vector3();
    const q = new THREE.Quaternion();
    const s = new THREE.Vector3();
    g.mesh.children[0].getMatrixAt(1, m);
    m.decompose(p, q, s);
    expect(p.y).toBeCloseTo(0.6); // (its foot on the crate under it)
    expect(s.x).toBeCloseTo(0.42);
    expect(new THREE.Euler().setFromQuaternion(q).y).toBeCloseTo(twistOf(1));
    const c = new THREE.Color();
    g.mesh.children[1].getColorAt(0, c);
    expect(c.getHexString()).toBe('ff0000');
    g.dispose();
  });

  it('turns no crate more than a few degrees', () => {
    for (let i = 0; i < 40; i++) expect(Math.abs(twistOf(i))).toBeLessThanOrEqual(0.14 + 1e-9);
    expect(new Set(Array.from({ length: 6 }, (_, i) => twistOf(i).toFixed(3))).size).toBeGreaterThan(3);
  });

  it('is nothing with no crates', () => {
    expect(createStallGoods([])).toBeNull();
    expect(createStallGoods(null)).toBeNull();
  });
});
