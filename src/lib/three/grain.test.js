import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { CREASE, GRAINS, creased, grain, grainMaps, lumpy, rounded } from './grain';

describe('grain', () => {
  it('makes each kind’s maps once, tiling and mipmapped, roughness about the material’s own', () => {
    for (const kind of Object.keys(GRAINS)) {
      const m = grainMaps(kind);
      expect(grainMaps(kind)).toBe(m);
      expect(m.normal.image.width).toBe(128);
      expect(m.normal.wrapS).toBe(THREE.RepeatWrapping);
      expect(m.rough.generateMipmaps).toBe(true);
      // (a normal map leans about straight out; roughness keeps near 1×)
      const d = m.normal.image.data;
      let z = 0, g = 0;
      for (let i = 0; i < d.length; i += 4) {
        z += d[i + 2];
        g += m.rough.image.data[i + 1];
      }
      expect(z / (d.length / 4)).toBeGreaterThan(200);
      expect(g / (d.length / 4) / 255).toBeGreaterThan(0.55);
    }
    expect(() => grainMaps('velvet')).toThrow(/no kind/);
  });

  it('puts a kind’s grain on a material with none of its own, sharing the image, on the low tier too', () => {
    const a = grain(new THREE.MeshStandardMaterial({ flatShading: true }), 'stone', { repeat: 3, strength: 0.5 });
    const b = grain(new THREE.MeshStandardMaterial(), 'stone', { repeat: 1 });
    expect(a.flatShading).toBe(false);
    expect(a.normalMap.repeat.x).toBe(3);
    expect(a.normalScale.x).toBe(0.5);
    expect(a.normalMap.source).toBe(b.normalMap.source);
    expect(a.roughnessMap).toBeTruthy();
    expect(a.userData.grain).toBe('stone');
    const own = new THREE.Texture();
    expect(grain(new THREE.MeshStandardMaterial({ normalMap: own }), 'bark').normalMap).toBe(own);
    // (a Lambert takes the normal map and has no roughness)
    expect(grain(new THREE.MeshLambertMaterial(), 'leaf').normalMap).toBeTruthy();
    const low = grain(new THREE.MeshStandardMaterial({ flatShading: true }), 'stone', { tier: 'low' });
    expect(low.normalMap.source).toBe(b.normalMap.source);
    expect(low.roughnessMap).toBeTruthy();
    expect(low.flatShading).toBe(false);
  });

  it('creases: a box keeps its corners, a cylinder’s side goes round', () => {
    const box = creased(new THREE.BoxGeometry(1, 1, 1));
    const n = box.attributes.normal;
    for (let i = 0; i < n.count; i++) expect(Math.max(Math.abs(n.getX(i)), Math.abs(n.getY(i)), Math.abs(n.getZ(i)))).toBeCloseTo(1, 5);
    const cyl = creased(new THREE.CylinderGeometry(1, 1, 1, 12, 1, true));
    // (round: a side point’s normal points straight out from the axis, not at its face’s middle)
    const p = cyl.attributes.position, cn = cyl.attributes.normal;
    for (let i = 0; i < p.count; i++) {
      const out = new THREE.Vector2(p.getX(i), p.getZ(i)).normalize();
      expect(out.x * cn.getX(i) + out.y * cn.getZ(i)).toBeCloseTo(1, 2);
    }
    expect(CREASE).toBeGreaterThan(0.5);
  });

  it('rounds a polyhedron and makes a lump with UVs, the same from the same seed', () => {
    const r = rounded(new THREE.IcosahedronGeometry(1, 0));
    expect(r.index.count).toBe(60);
    expect(r.attributes.position.count).toBe(12);
    const a = lumpy(2, { seed: 3 });
    const b = lumpy(2, { seed: 3 });
    expect(a.attributes.uv.count).toBe(a.attributes.position.count);
    expect(Array.from(a.attributes.position.array)).toEqual(Array.from(b.attributes.position.array));
    a.computeBoundingSphere();
    expect(a.boundingSphere.radius).toBeGreaterThan(1.6);
    expect(a.boundingSphere.radius).toBeLessThan(2.6);
    expect(lumpy(1, { detail: 3 }).index.count / 3).toBe(320);
  });
});
