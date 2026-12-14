import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { ASTRA_CORONA, ASTRA_FUSION, starNoise } from '../../lib/three/astraFusion';
import { STAR_CORONA_FRAG } from '../../lib/three/starSurface';
import { reservedIn } from './__fixtures__/glsl';
import { STAR_FRAG, GLOW_FRAG } from './deepspaceShaders';
import { buildSun } from './sun';

describe('Astra photospheres', () => {
  it('uses the same activity and limb law for the home sun, named stars and generated stars', () => {
    const { group, update } = buildSun();
    const [surface, halo] = group.children;
    for (const shader of [surface.material.fragmentShader, STAR_FRAG, STAR_CORONA_FRAG]) {
      expect(reservedIn(shader)).toEqual([]);
      expect(shader).toContain(ASTRA_FUSION);
      expect(shader).toContain('pow(max(0.001, mu), 0.38)');
      expect(shader).toContain('1.0 - 0.94 * spots');
      expect(shader).toContain('0.76 * faculae');
    }
    for (const shader of [halo.material.fragmentShader, GLOW_FRAG]) {
      expect(reservedIn(shader)).toEqual([]);
      expect(shader).toContain(ASTRA_CORONA);
    }
    expect(surface.material.uniforms.uHasMap.value).toBe(0);
    update(9);
    for (const { material } of group.children) {
      expect(material.uniforms.uTerrainNoise.value).toBe(starNoise());
      expect(material.uniforms.uTime.value).toBe(9);
    }
  });

  it('modulates the solar continuum with the resident map when present', () => {
    const sun = new THREE.Texture();
    const { group } = buildSun({ sun });
    const { uniforms, fragmentShader } = group.children[0].material;
    expect(uniforms.uMap.value).toBe(sun);
    expect(uniforms.uHasMap.value).toBe(1);
    expect(fragmentShader).toContain('texture2D(uMap, st).r');
    sun.dispose();
  });
});
