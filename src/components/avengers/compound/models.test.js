import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { prismSides } from './models';

// a 4 × 2 unit block, wound either way
const BLOCK = [
  [0, 0],
  [4, 0],
  [4, 2],
  [0, 2],
];

describe('prismSides: the walls on only some of a footprint’s sides', () => {
  it('stands a quad on each side asked for, facing out, uv in metres along and up it', () => {
    for (const foot of [BLOCK, [...BLOCK].reverse()]) {
      const g = prismSides(foot, [0, 2], 1, 2, 1, { s: 2, v: 3 });
      const p = g.attributes.position;
      const n = g.attributes.normal;
      const uv = g.attributes.uv;
      expect(p.count).toBe(12);
      const mid = new THREE.Vector3(4, 0, 2); // (the block's middle, in metres: x 2 units, y 1)
      for (let t = 0; t < p.count; t += 3) {
        const a = new THREE.Vector3().fromBufferAttribute(p, t);
        const b = new THREE.Vector3().fromBufferAttribute(p, t + 1);
        const c = new THREE.Vector3().fromBufferAttribute(p, t + 2);
        const face = b.clone().sub(a).cross(c.clone().sub(a)).normalize();
        const nn = new THREE.Vector3().fromBufferAttribute(n, t);
        // (wound to face where its normal points, and that is away from the middle)
        expect(face.dot(nn)).toBeCloseTo(1, 5);
        expect(a.clone().setY(0).sub(mid).dot(nn)).toBeGreaterThan(0);
        for (const v of [a, b, c]) expect([3, 6]).toContain(Math.round(v.y * 1000) / 1000);
      }
      for (let i = 0; i < uv.count; i++) {
        expect(uv.getX(i)).toBeGreaterThanOrEqual(0);
        expect(uv.getX(i)).toBeLessThanOrEqual(8 + 1e-6);
        expect([3, 6]).toContain(Math.round(uv.getY(i) * 1000) / 1000);
      }
    }
  });

  it('sets nothing out of a side that isn’t there', () => {
    expect(prismSides(BLOCK, [7, -1], 0, 1).attributes.position.count).toBe(0);
  });
});
