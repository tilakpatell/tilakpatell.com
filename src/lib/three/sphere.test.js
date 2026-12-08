import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { sphereGeometry } from './sphere';

// every byte of an attribute's numbers, so −0 and +0 differ as they would on the chip
const bytes = (a) => Array.from(new Uint8Array(a.array.buffer, a.array.byteOffset, a.array.byteLength));
const same = (made, want) => {
  for (const name of ['position', 'normal', 'uv']) {
    expect(made.attributes[name].itemSize).toBe(want.attributes[name].itemSize);
    expect(made.attributes[name].constructor).toBe(want.attributes[name].constructor);
    expect(bytes(made.attributes[name])).toEqual(bytes(want.attributes[name]));
  }
  expect(made.index.constructor).toBe(want.index.constructor);
  expect(bytes(made.index)).toEqual(bytes(want.index));
  expect(made.parameters).toEqual(want.parameters);
  expect(made.type).toBe(want.type);
  expect(made.groups).toEqual(want.groups);
};

describe('a sphere made straight into typed arrays', () => {
  it('is three’s SphereGeometry to the byte, at the sizes the planets ask for', () => {
    for (const [r, w, h] of [[1, 32, 16], [0.5, 24, 16], [3.7, 128, 96], [12.25, 160, 100], [1, 7.6, 2.2], [2, 2, 1]]) same(sphereGeometry(r, w, h), new THREE.SphereGeometry(r, w, h));
  });

  it('and with an index past 65535 (a 32-bit one), as three’s', () => {
    const made = sphereGeometry(5, 320, 210);
    expect(made.index.array).toBeInstanceOf(Uint32Array);
    same(made, new THREE.SphereGeometry(5, 320, 210));
  });

  it('and with only part of it made: a band, a cap, a wedge', () => {
    for (const args of [[1, 40, 20, 0.3, Math.PI, 0, Math.PI], [1, 40, 20, 0, Math.PI * 2, 0.4, 1.2], [2, 16, 12, 1, 2, 0, Math.PI / 2], [2, 16, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI]]) same(sphereGeometry(...args), new THREE.SphereGeometry(...args));
  });

  it('clones and copies as three’s does', () => {
    const made = sphereGeometry(2, 48, 24);
    const clone = made.clone();
    expect(clone).toBeInstanceOf(THREE.SphereGeometry);
    same(clone, new THREE.SphereGeometry(2, 48, 24));
  });
});
