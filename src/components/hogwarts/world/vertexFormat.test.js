import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { widenGeometry, widenPacked } from './vertexFormat';

describe('widenGeometry', () => {
  it('widens a snorm int8 normal to its float value', () => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array([127, 0, -127, 0, 127, 0]), 3, true));
    widenGeometry(g);
    const n = g.getAttribute('normal');
    expect(n.array).toBeInstanceOf(Float32Array);
    expect(n.normalized).toBe(false);
    expect(n.getX(0)).toBeCloseTo(1, 5);
    expect(n.getZ(0)).toBeCloseTo(-1, 5);
  });
  it('widens interleaved 16-bit attributes and leaves skin indices and floats alone', () => {
    const g = new THREE.BufferGeometry();
    const buf = new THREE.InterleavedBuffer(new Uint16Array([0, 0, 0, 65535, 0, 0, 0, 0, 0, 0, 32768, 0]), 6);
    g.setAttribute('normal', new THREE.InterleavedBufferAttribute(buf, 3, 3, true));
    g.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint16Array(8), 4));
    const pos = new THREE.BufferAttribute(new Float32Array(6), 3);
    g.setAttribute('position', pos);
    widenGeometry(g);
    expect(g.getAttribute('normal').array).toBeInstanceOf(Float32Array);
    expect(g.getAttribute('normal').getX(0)).toBeCloseTo(1, 5);
    expect(g.getAttribute('skinIndex').array).toBeInstanceOf(Uint16Array);
    expect(g.getAttribute('position')).toBe(pos);
  });
  it('walks a scene', () => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('normal', new THREE.BufferAttribute(new Int16Array(3), 3, true));
    const root = new THREE.Group().add(new THREE.Mesh(g));
    widenPacked(root);
    expect(g.getAttribute('normal').array).toBeInstanceOf(Float32Array);
  });
});
