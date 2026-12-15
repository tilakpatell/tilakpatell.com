import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { bodyLight } from '../../lib/three/bodyLight';
import { SOLAR_RINGS } from './solarMaps';
import { createSolarRings } from './solarRings';

function make() {
  const group = new THREE.Group();
  group.position.set(-310000, 1500, 480000);
  group.rotation.z = 26.73 * Math.PI / 180;
  const planet = new THREE.Mesh(new THREE.SphereGeometry(324, 32, 24), new THREE.MeshStandardMaterial());
  planet.scale.y = 0.902;
  group.add(planet);
  const sun = new THREE.Vector3(1, 0, 0);
  const rings = createSolarRings({ planet, sun, share: 0.38 });
  bodyLight(planet.material, { sun, key: { value: sun } });
  const disc = group.children.find((mesh) => mesh.geometry.type === 'RingGeometry');
  return { group, planet, rings, disc, sun };
}

function compile(material) {
  const lib = material.isMeshBasicMaterial ? THREE.ShaderLib.basic : THREE.ShaderLib.standard;
  const shader = { vertexShader: lib.vertexShader, fragmentShader: lib.fragmentShader, uniforms: {} };
  material.onBeforeCompile(shader);
  return shader;
}

describe('Saturn and its rings', () => {
  it('lays the measured strip in the tilted equator, clear of the cloud tops', () => {
    const { group, disc, rings } = make();
    const { inner, outer, planet } = SOLAR_RINGS.saturn;
    expect(disc.geometry.parameters.innerRadius).toBeCloseTo(324 * inner / planet);
    expect(disc.geometry.parameters.outerRadius).toBeCloseTo(324 * outer / planet);
    expect(disc.getWorldDirection(new THREE.Vector3()).dot(new THREE.Vector3(0, 1, 0).applyQuaternion(group.quaternion))).toBeCloseTo(1);
    expect(disc.visible).toBe(false);
    const colour = new THREE.Texture();
    rings.setMaps(colour, null);
    expect(disc.visible).toBe(true);
    expect(disc.material).toMatchObject({ map: colour, side: THREE.DoubleSide, transparent: true, depthWrite: false });
    const close = vi.spyOn(colour, 'dispose');
    const material = vi.spyOn(disc.material, 'dispose');
    const geometry = vi.spyOn(disc.geometry, 'dispose');
    rings.dispose();
    expect(group.children).not.toContain(disc);
    expect(geometry).toHaveBeenCalledOnce();
    expect(material).toHaveBeenCalledOnce();
    expect(close).not.toHaveBeenCalled();
  });

  it('uses the filtered strip for each side and calculates both shadows in the shifted draw frame', () => {
    const { group, planet, rings, disc, sun } = make();
    const colour = new THREE.Texture();
    const light = new THREE.Texture();
    rings.setMaps(colour, light);
    rings.update();
    const ground = compile(planet.material);
    const strip = compile(disc.material);
    expect(ground.uniforms.uRingMap.value).toBe(colour);
    expect(ground.fragmentShader).toContain('bodyShade( uKeySunW )');
    expect(planet.material.defines.FILTER_RING_SHADOW).toBe(1);
    expect(ground.fragmentShader).toContain('#ifdef FILTER_RING_SHADOW');
    expect(ground.fragmentShader).toContain('ringSpan = fwidth(u)');
    expect(ground.fragmentShader).toContain('ringSpan * float(textureSize(uRingMap, 0).x)');
    expect(strip.uniforms.uPlanetSun.value).toBe(sun);
    expect(strip.uniforms.uRingLight.value).toBe(light);
    expect(strip.fragmentShader).toContain('planetShade()');
    expect(strip.fragmentShader).toContain('fwidth(');
    expect(strip.fragmentShader).toContain('textureLod( uRingLight');
    group.position.set(32, 7, -740);
    planet.onBeforeRender();
    expect(ground.uniforms.uRingC.value.toArray()).toEqual(group.position.toArray());
    disc.onBeforeRender();
    expect(strip.uniforms.uPlanetC.value.toArray()).toEqual(group.position.toArray());
    expect(strip.uniforms.uPlanetR.value).toBeCloseTo(324);
    const near = new THREE.Texture();
    rings.setMaps(near, null);
    rings.update();
    expect(ground.uniforms.uRingMap.value).toBe(near);
    expect(strip.uniforms.uRingLight.value).not.toBe(light);
    rings.dispose();
  });
});
