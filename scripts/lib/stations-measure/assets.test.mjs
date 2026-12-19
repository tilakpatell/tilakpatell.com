import { describe, expect, it } from 'vitest';
import { codeCounts } from './assets.mjs';

describe('codeCounts', () => {
  it('counts what a station’s source builds: geometry, builder calls, materials, lights, shadows, branches by level', () => {
    const c = codeCounts(`
      const a = new THREE.BoxGeometry(1, 1, 1); const b = new THREE.CylinderGeometry(1, 1, 2);
      B.box(mat, 1, 1, 1); B.cyl(mat, 1, 1); B.bb(mat, 0, 1, 0, 1, 0, 1);
      const m = new THREE.MeshStandardMaterial({ emissive: 0xff0000 }); const g = new THREE.MeshBasicMaterial({ toneMapped: false });
      const s = new THREE.SpotLight(); s.castShadow = true; const p = new THREE.PointLight();
      if (tier === 'low') return; const n = low ? 2 : 4;
    `);
    expect(c.geometries).toBe(2);
    expect(c.builderCalls).toBe(3);
    expect(c.materials).toEqual({ MeshStandardMaterial: 1, MeshBasicMaterial: 1 });
    expect(c.unlit).toBe(1);
    expect(c.notToneMapped).toBe(1);
    expect(c.emissive).toBe(1);
    expect(c.lights).toEqual({ SpotLight: 1, PointLight: 1 });
    expect(c.shadows).toBe(1);
    expect(c.levelBranches).toBe(2);
  });
});
