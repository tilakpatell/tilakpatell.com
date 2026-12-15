import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { dressShip } from '../../lib/three/shipLook';
import { buildShip } from './shipModels';

// The Star Destroyer you fly, as its file (public/models/imperial/star-destroyer.glb) makes it: the painted hull with
// colour, normal and metal-rough maps and vertex colours, the galleries and drive casings with their own factors, an
// engine core that glows by its own map. Mounted as the scene mounts it (heroModel.js's dressShip, then
// shipModelsCore.js's mount), with the throttle open.
const map = (px) => Object.assign(new THREE.Texture({ width: px, height: px }), { name: `${px}` });
function fileModel() {
  const root = new THREE.Group();
  root.name = 'Imperial Star Destroyer';
  const geo = () => {
    const g = new THREE.BoxGeometry(1, 0.2, 2);
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(0.6), 3));
    return g;
  };
  const mr = map(2048);
  const hull = new THREE.MeshStandardMaterial({ name: 'Painted alloy', map: map(8192), normalMap: map(2048), roughnessMap: mr, metalnessMap: mr, roughness: 1, metalness: 1 });
  const galleries = new THREE.MeshStandardMaterial({ name: 'Service galleries', map: map(1024), metalness: 0.31, roughness: 0.64 });
  const casings = new THREE.MeshStandardMaterial({ name: 'Drive casings', map: hull.map, metalness: 0.22, roughness: 0.69 });
  const core = new THREE.MeshStandardMaterial({ name: 'Engine core', emissive: new THREE.Color(0.93, 1, 1), emissiveMap: map(256), metalness: 0 });
  for (const m of [hull, galleries, casings, core]) root.add(new THREE.Mesh(geo(), m));
  return { root, hull, galleries, casings, core };
}
function flown() {
  const f = fileModel();
  dressShip(f.root);
  const ship = buildShip('destroyer', {});
  ship.mount(f.root);
  ship.setThrottle(1);
  ship.update?.(1);
  return { ...f, ship };
}

describe('the Star Destroyer you fly: its hull lit as a real one (the Photoreal rule)', () => {
  it('carries no light of its own on its hull, at rest or at full throttle; its engines still glow', () => {
    const { hull, galleries, casings, core } = flown();
    for (const m of [hull, galleries, casings]) {
      expect(m.emissive.getHex(), m.name).toBe(0);
      expect(m.emissiveMap, m.name).toBeNull();
    }
    expect(core.emissiveIntensity).toBeGreaterThan(1);
  });
  it('keeps every map its file holds, and the file’s own paint and steel', () => {
    const { hull, galleries, casings } = flown();
    expect(hull.map?.name).toBe('8192');
    expect(hull.normalMap?.name).toBe('2048');
    expect(hull.roughnessMap?.name).toBe('2048');
    expect(hull.metalnessMap).toBe(hull.roughnessMap);
    expect(hull.vertexColors).toBe(true);
    expect(galleries.map?.name).toBe('1024');
    // (not the ship profile's satin and bare paint: the file's values)
    expect([galleries.metalness, galleries.roughness]).toEqual([0.31, 0.64]);
    expect([casings.metalness, casings.roughness]).toEqual([0.22, 0.69]);
  });
  it('casts and takes shadow, and takes the scene’s sky at its own strength', () => {
    const { root, hull, galleries, casings } = flown();
    let meshes = 0;
    const own = new Set([hull, galleries, casings]);
    root.traverse((o) => {
      if (!o.isMesh || !own.has(o.material)) return; // (its hull's, not the exhaust lightImperial puts out)
      meshes++;
      expect(o.castShadow, o.material.name).toBe(true);
      expect(o.receiveShadow, o.material.name).toBe(true);
    });
    expect(meshes).toBe(3);
    for (const m of [hull, galleries, casings]) expect(m.envMapIntensity, m.name).toBe(1);
  });
});
