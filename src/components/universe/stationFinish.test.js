import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { boxUV, withAO } from './stationFinish';

describe('boxUV', () => {
  it('lays each face on the axes it faces, a tile every `tile` units, whatever the part’s own uv', () => {
    const g = boxUV(new THREE.BoxGeometry(10, 4, 2).toNonIndexed(), 5);
    const pos = g.attributes.position;
    const uv = g.attributes.uv;
    const nrm = g.attributes.normal;
    for (let i = 0; i < pos.count; i++) {
      const [nx, ny] = [Math.abs(nrm.getX(i)), Math.abs(nrm.getY(i))];
      const want = nx > 0.5 ? [pos.getZ(i), pos.getY(i)] : ny > 0.5 ? [pos.getX(i), pos.getZ(i)] : [pos.getX(i), pos.getY(i)];
      expect(uv.getX(i)).toBeCloseTo(want[0] / 5);
      expect(uv.getY(i)).toBeCloseTo(want[1] / 5);
    }
  });
  it('gives two parts of different sizes the same plate size: uv by place, not by part', () => {
    const big = boxUV(new THREE.CylinderGeometry(4, 4, 8, 16).toNonIndexed(), 2);
    const small = boxUV(new THREE.CylinderGeometry(1, 1, 8, 16).toNonIndexed(), 2);
    const span = (g) => {
      const v = g.attributes.uv;
      let lo = Infinity;
      let hi = -Infinity;
      for (let i = 0; i < v.count; i++) {
        lo = Math.min(lo, v.getX(i));
        hi = Math.max(hi, v.getX(i));
      }
      return hi - lo;
    };
    expect(span(big)).toBeGreaterThan(span(small));
  });
});

describe('withAO', () => {
  it('adds an open occlusion a corner and a guessed mean, before the finish reads them', () => {
    const g = withAO(new THREE.BoxGeometry(1, 1, 1));
    expect(g.attributes._ao.count).toBe(g.attributes.position.count);
    expect(g.attributes._ao.array.every((v) => v === 0)).toBe(true);
    expect(g.userData.aoMean).toBeGreaterThan(0);
  });
});
