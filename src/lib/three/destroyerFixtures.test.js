import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { FIXTURES, mountDestroyerFixtures } from './destroyerFixtures';

describe('Imperial II ventral hangar & tractor-beam fixtures', () => {
  it('mounts primary + secondary bay lights and twin tractor-beam eyes once', () => {
    const root = new THREE.Group();
    const group = mountDestroyerFixtures(root);
    expect(group).toBeTruthy();
    expect(group.name).toBe(FIXTURES.name);
    expect(mountDestroyerFixtures(root)).toBeNull();

    const names = [];
    group.traverse((o) => {
      if (!o.isMesh) return;
      names.push(o.name);
      expect(o.castShadow, o.name).toBe(true);
      expect(o.receiveShadow, o.name).toBe(true);
      expect(o.material.envMapIntensity, o.name).toBe(1);
    });
    expect(names.filter((n) => n.startsWith('Primary hangar warm rib'))).toHaveLength(7);
    expect(names.filter((n) => n.startsWith('Secondary hangar warm rib'))).toHaveLength(3);
    expect(names).toContain('Primary hangar gallery port');
    expect(names).toContain('Primary hangar gallery stbd');
    expect(names).toContain('Primary hangar aft door');
    expect(names).toContain('Tractor eye port');
    expect(names).toContain('Tractor eye starboard');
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
