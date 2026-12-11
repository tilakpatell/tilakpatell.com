import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { crateFace, createStallGoods } from './stallGoods';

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
  it('is nothing with no crates', () => {
    expect(createStallGoods([])).toBeNull();
    expect(createStallGoods(null)).toBeNull();
  });
});
