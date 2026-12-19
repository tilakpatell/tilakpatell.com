import * as THREE from 'three';
import { MeshStandardNodeMaterial } from 'three/webgpu';
import { describe, expect, it } from 'vitest';
import { JAGGED, ROCKS, applyJaggedRock, displaceJagged, jaggedPeak, jaggedRockNodes, rockHeight } from './jaggedRockNode';

describe('jagged rock: CPU relief', () => {
  it('is deterministic, bounded and varies in space', () => {
    const a = rockHeight(3.2, 7.1, -2.4, { scale: 4, seed: 2 });
    expect(rockHeight(3.2, 7.1, -2.4, { scale: 4, seed: 2 })).toBe(a);
    expect(rockHeight(30.2, 7.1, -2.4, { scale: 4, seed: 2 })).not.toBe(a);
    for (let i = 0; i < 50; i++) {
      const h = rockHeight(i * 1.7, i * 0.3, -i, { strata: 0.3 });
      expect(Number.isFinite(h)).toBe(true);
      expect(h).toBeGreaterThanOrEqual(0);
    }
  });
  it('peak height field is zero outside its radius, tall near the middle and not axisymmetric', () => {
    expect(jaggedPeak(120, 0, { radius: 100 })).toBe(0);
    const c = jaggedPeak(2, 1, { radius: 100 });
    expect(c).toBeGreaterThan(0.4);
    const ring = [0, 1, 2, 3, 4, 5].map((k) => jaggedPeak(Math.cos(k) * 50, Math.sin(k) * 50, { radius: 100 }));
    expect(Math.max(...ring) - Math.min(...ring)).toBeGreaterThan(0.05);
  });
  it('displaceJagged welds and gives smooth (non-faceted) normals', () => {
    const g = displaceJagged(new THREE.ConeGeometry(10, 20, 24, 12), (v) => v.addScaledVector(new THREE.Vector3(0, 1, 0), rockHeight(v.x, v.y, v.z)));
    expect(g.attributes.position.count).toBeLessThan(new THREE.ConeGeometry(10, 20, 24, 12).attributes.position.count);
    expect(g.attributes.normal.count).toBe(g.attributes.position.count);
  });
});

describe('jagged rock: material nodes', () => {
  it('builds colour / normal / roughness / ao nodes for every palette', () => {
    for (const p of Object.keys(ROCKS)) {
      const r = jaggedRockNodes({ palette: p, snowLine: 40 });
      for (const k of ['color', 'normal', 'roughness', 'ao', 'mask', 'snow']) expect(r[k]?.isNode).toBe(true);
    }
  });
  it('applies to a node material and never turns on flat shading', () => {
    const m = applyJaggedRock(new MeshStandardNodeMaterial(), { palette: 'slate', scale: JAGGED.scale });
    expect(m.colorNode && m.roughnessNode && m.normalNode && m.aoNode).toBeTruthy();
    expect(m.flatShading).toBe(false);
  });
});
