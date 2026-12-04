import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { glassDome } from './cruiserGlass';
import { GLASS } from './cruiser3dCore';
import * as page from './cruiser3d';

const saucer = (material) => {
  const body = new THREE.Group();
  body.add(new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), material));
  return body;
};

describe('the cruiser’s glass dome', () => {
  it('gives each mesh a see-through copy of whatever it wears, and says where the rim is', () => {
    for (const material of [new THREE.MeshStandardMaterial(), new THREE.MeshToonMaterial()]) {
      const body = saucer(material);
      const y = glassDome(body);
      // (GLASS of the way up the mesh, in its own units: a box from −1 to 1)
      expect(y).toBeCloseTo(-1 + 2 * GLASS, 6);
      const mesh = body.children[0];
      expect(mesh.material).not.toBe(material);
      expect(mesh.material.type).toBe(material.type);
      expect(mesh.material.transparent).toBe(true);
      expect(mesh.userData.glass).toBe(mesh.material);
      expect(material.transparent).toBe(false);
    }
  });

  it('patches the shader over what the material already does to it, under a key of its own', () => {
    const material = new THREE.MeshStandardMaterial();
    const seen = [];
    material.onBeforeCompile = (s) => seen.push(s);
    material.customProgramCacheKey = () => 'rim';
    const body = saucer(material);
    const y = glassDome(body);
    const glass = body.children[0].material;
    expect(glass.customProgramCacheKey()).toBe(`rim|glass-${y}`);
    const shader = { vertexShader: 'void main() {}', fragmentShader: 'void main() {\n#include <map_fragment>\n#include <normal_fragment_maps>\n}' };
    glass.onBeforeCompile(shader, null);
    expect(seen).toEqual([shader]);
    expect(shader.vertexShader).toContain('vGlassY = position.y;');
    expect(shader.fragmentShader).toContain('diffuseColor.a *=');
  });

  it('is the page’s own dome', () => {
    expect(page.glassDome).toBe(glassDome);
  });
});
