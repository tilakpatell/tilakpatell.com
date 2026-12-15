import { SUN } from './layout';
import { placeSun } from './solarLimb';
import { solarRadius } from './stellarImage';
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

describe('the Sun in flight', () => {
  it('keeps its direction and angular radius on both sides of the far plane', () => {
    const cam = new THREE.PerspectiveCamera(34, 1.6, 0.08, 45000);
    const { group, update } = buildSun();
    const map = new THREE.Group();
    map.add(group);
    map.rotation.y = -1.25;
    for (const distance of [7000, 34000, 45000, 150000, 600000]) {
      const eye = new THREE.Vector3(...SUN.at).add(new THREE.Vector3(0.8, 0, 0.6).multiplyScalar(distance));
      cam.position.copy(map.localToWorld(eye.clone()));
      cam.lookAt(map.localToWorld(new THREE.Vector3(...SUN.at)));
      cam.updateMatrixWorld();
      placeSun(group, eye, cam, 'main', 1080);
      update(0, cam);
      const at = group.getWorldPosition(new THREE.Vector3());
      const d = at.distanceTo(cam.position);
      expect(group.visible).toBe(true);
      expect(at.project(cam).lengthSq()).toBeLessThan(1);
      const sine = group.scale.x * SUN.r / d;
      expect(sine).toBeCloseTo(solarRadius(distance) / distance, 10);
      if (distance === 150000) expect(360 * Math.asin(sine) / Math.PI).toBeCloseTo(0.533, 3);
      expect(at.x).toBeCloseTo(0, 9);
      expect(at.y).toBeCloseTo(0, 9);
      expect(group.children[1].visible).toBe(true);
      if (distance < 34000) expect(group.position.toArray()).toEqual(SUN.at);
    }
  });

  it('leaves subpixel suns and the Solar System outside the Curve off the sky', () => {
    const cam = new THREE.PerspectiveCamera(34, 1, 0.08, 45000);
    const { group } = buildSun();
    placeSun(group, new THREE.Vector3(1e8, 0, 0), cam, 'main', 1080);
    expect(group.visible).toBe(false);
    placeSun(group, new THREE.Vector3(), cam, 'rickmorty', 1080);
    expect(group.visible).toBe(false);
    placeSun(group, new THREE.Vector3(), cam, 'main', 1080);
    expect(group.visible).toBe(true);
  });
});
