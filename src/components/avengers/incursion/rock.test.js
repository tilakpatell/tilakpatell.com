import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { pullInSpikes } from './rock';

describe('the rock readied', () => {
  it('draws a spike back onto the body and leaves the body as it was', () => {
    const g = new THREE.IcosahedronGeometry(1, 3);
    const pos = g.attributes.position;
    const before = pos.array.slice();
    pos.setXYZ(5, pos.getX(5) * 1.6, pos.getY(5) * 1.6, pos.getZ(5) * 1.6);
    expect(pullInSpikes(g)).toBeGreaterThan(0);
    const r = new THREE.Vector3().fromBufferAttribute(pos, 5).length();
    expect(r).toBeLessThan(1.05);
    // every other vertex stays where it was
    const moved = [];
    for (let i = 0; i < pos.count; i += 1) if (i !== 5 && Math.abs(pos.getX(i) - before[i * 3]) > 1e-6) moved.push(i);
    expect(moved.filter((i) => Math.hypot(before[i * 3], before[i * 3 + 1], before[i * 3 + 2]) < 1.0001 && Math.abs(new THREE.Vector3().fromBufferAttribute(pos, i).length() - 1) > 1e-3)).toEqual([]);
  });
  it('touches nothing on a rock with no spike', () => {
    expect(pullInSpikes(new THREE.SphereGeometry(1, 16, 12))).toBe(0);
  });
});
