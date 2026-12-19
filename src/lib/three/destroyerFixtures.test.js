import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { shadowRoles } from './light/heroShadow';
import {
  bayLipY,
  bayTextureTier,
  bayTextureUrls,
  boxWorldUV,
  FIXTURES,
  loadBayTextures,
  mountDestroyerFixtures,
} from './destroyerFixtures';

describe('Imperial II ventral hangar & tractor-beam fixtures', () => {
  it('mounts primary + secondary bay architecture, launch racks, catwalks, mag-con field and twin tractor-beam eyes once', () => {
    const root = new THREE.Group();
    const group = mountDestroyerFixtures(root);
    expect(group).toBeTruthy();
    expect(group.name).toBe(FIXTURES.name);
    expect(mountDestroyerFixtures(root)).toBeNull();

    const names = [];
    let shaderMaterials = 0;
    group.traverse((o) => {
      if (!o.isMesh) return;
      names.push(o.name);
      if (o.material.isShaderMaterial) shaderMaterials += 1;
      expect(o.geometry.index, o.name).toBeTruthy();
      expect(o.material.envMapIntensity, o.name).toBe(1);
      expect(o.castShadow, o.name).toBe(true);
      expect(o.receiveShadow, o.name).toBe(true);
      if (o.userData.magField) {
        expect(shadowRoles(o.material), o.name).toEqual({ cast: false, receive: true });
        expect(o.material.transmission ?? 0, o.name).toBe(0);
        expect(o.material.depthWrite, o.name).toBe(false);
        expect(o.material.side, o.name).toBe(THREE.DoubleSide);
        expect(o.material.blending, o.name).toBe(THREE.NormalBlending);
        expect(o.material.opacity, o.name).toBeCloseTo(FIXTURES.magField.opacity, 4);
      }
    });
    expect(shaderMaterials).toBe(0);
    expect(names.filter((n) => n.startsWith('Primary hangar warm rib'))).toHaveLength(7);
    expect(names.filter((n) => n.startsWith('Secondary hangar warm rib'))).toHaveLength(3);
    expect(names).toContain('Primary hangar gallery port');
    expect(names).toContain('Primary hangar gallery stbd');
    expect(names).toContain('Primary hangar aft door');
    expect(names).toContain('Primary hangar mag-con field');
    expect(names).toContain('Launch rack rail lower port');
    expect(names).toContain('Launch rack rail lower stbd');
    expect(names).toContain('Launch rack dorsal yoke');
    expect(names).toContain('Bay gantry catwalk port');
    expect(names).toContain('Bay gantry catwalk stbd');
    expect(names).toContain('Bay lip coaming port');
    expect(names).toContain('Bay lip coaming stbd');
    expect(names).toContain('Tractor eye port');
    expect(names).toContain('Tractor eye starboard');
    expect(group.userData.magFieldMesh?.name).toBe('Primary hangar mag-con field');
  });

  it('orients every enclosed inner bulkhead wall inward into the primary bay', () => {
    const root = new THREE.Group();
    const group = mountDestroyerFixtures(root);
    const expected = {
      'Primary hangar wall port': new THREE.Vector3(1, 0, 0),
      'Primary hangar wall stbd': new THREE.Vector3(-1, 0, 0),
      'Primary hangar wall fore port': new THREE.Vector3(0, 0, 1),
      'Primary hangar wall fore stbd': new THREE.Vector3(0, 0, 1),
      'Primary hangar wall aft port': new THREE.Vector3(0, 0, -1),
      'Primary hangar wall aft stbd': new THREE.Vector3(0, 0, -1),
    };
    const e1 = new THREE.Vector3();
    const e2 = new THREE.Vector3();
    const p0 = new THREE.Vector3();
    const p1 = new THREE.Vector3();
    const p2 = new THREE.Vector3();
    const nrm = new THREE.Vector3();
    for (const [name, want] of Object.entries(expected)) {
      const mesh = group.getObjectByName(name);
      expect(mesh, name).toBeTruthy();
      const pos = mesh.geometry.attributes.position;
      p0.fromBufferAttribute(pos, 0);
      p1.fromBufferAttribute(pos, 1);
      p2.fromBufferAttribute(pos, 2);
      e1.subVectors(p1, p0);
      e2.subVectors(p2, p0);
      nrm.crossVectors(e1, e2).normalize();
      expect(nrm.dot(want), name).toBeGreaterThan(0.99);
      expect(mesh.geometry.attributes.uv1, name).toBeTruthy();
    }
  });

  it('projects undistorted metric UVs with uv1 for AO across box faces', () => {
    const geo = new THREE.BoxGeometry(24, 12, 6);
    boxWorldUV(geo, 24, 12, 6, 12);
    const uv = geo.attributes.uv;
    const uv1 = geo.attributes.uv1;
    expect(uv1).toBeTruthy();
    expect(uv1.count).toBe(uv.count);
    // +X face spans z=6 (0.5 tiles) by y=12 (1.0 tile).
    const uVals = [];
    const vVals = [];
    for (let i = 0; i < 4; i++) {
      uVals.push(uv.getX(i));
      vVals.push(uv.getY(i));
    }
    expect(Math.max(...uVals) - Math.min(...uVals)).toBeCloseTo(0.5, 5);
    expect(Math.max(...vVals) - Math.min(...vVals)).toBeCloseTo(1.0, 5);
  });

  it('selects native 2K WebP maps on mid/high/ultra and lighter .lo.webp cuts on low with proper color spaces', async () => {
    expect(bayTextureTier('low')).toBe('lo');
    expect(bayTextureTier('mid')).toBe('hi');
    expect(bayTextureTier('high')).toBe('hi');
    expect(bayTextureTier('ultra')).toBe('hi');
    expect(bayTextureUrls('low').bulkheadNormal).toBe('/textures/imperial/bay/bulkhead.normal.lo.webp');
    expect(bayTextureUrls('ultra').bulkheadNormal).toBe('/textures/imperial/bay/bulkhead.normal.webp');

    const loader = {
      loadAsync: async () => new THREE.Texture(),
    };
    const maps = await loadBayTextures({ level: 'ultra', loader, anisotropy: 16 });
    expect(maps).toBeTruthy();
    expect(maps.bulkheadColor.colorSpace).toBe(THREE.SRGBColorSpace);
    expect(maps.bulkheadNormal.colorSpace).toBe(THREE.NoColorSpace);
    expect(maps.bulkheadArm.colorSpace).toBe(THREE.NoColorSpace);
    expect(maps.lightColor.colorSpace).toBe(THREE.SRGBColorSpace);
    expect(maps.lightEmissive.colorSpace).toBe(THREE.SRGBColorSpace);
    expect(maps.magField.colorSpace).toBe(THREE.SRGBColorSpace);
    expect(maps.bulkheadColor.wrapS).toBe(THREE.RepeatWrapping);
    expect(maps.magField.wrapS).toBe(THREE.ClampToEdgeWrapping);
    expect(maps.bulkheadNormal.anisotropy).toBe(16);
    expect(maps.bulkheadColor.generateMipmaps).toBe(true);
    expect(maps.bulkheadColor.userData.shared).toBe(true);
  });

  it('keeps the ventral mag-con field recessed strictly inside the hull lip slope', () => {
    // Compare against star-destroyer.glb underside measurements.
    expect(bayLipY(0, -200.8)).toBeCloseTo(-58.5, 2);
    expect(bayLipY(0, -172)).toBeGreaterThan(-60.9);
    expect(bayLipY(78, -200.8)).toBeGreaterThan(-43.7);
    expect(bayLipY(78, -17.8)).toBeGreaterThan(-56.3);
  });

  it('seats tractor-beam emitters symmetrically forward of the primary bay', () => {
    const [port, stbd] = FIXTURES.tractors;
    expect(port.at[0]).toBe(-stbd.at[0]);
    expect(port.at[2]).toBeLessThan(FIXTURES.primary.zFwd);
    expect(stbd.at[2]).toBeLessThan(FIXTURES.primary.zFwd);
    expect(port.normal[1]).toBeLessThan(-0.9);
    expect(stbd.normal[1]).toBeLessThan(-0.9);
  });

  it('ignores null or non-Object3D roots safely', () => {
    expect(mountDestroyerFixtures(null)).toBeNull();
    expect(mountDestroyerFixtures({})).toBeNull();
  });
});
