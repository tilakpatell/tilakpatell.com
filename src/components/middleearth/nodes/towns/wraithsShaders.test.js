import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import * as nodes from './wraithsShaders';

// the kit's uniforms (wraiths.js's U), fresh for each side
const holders = () => ({
  uTime: { value: 0 },
  uWind: { value: new THREE.Vector3(0.05, 0, 0.03) },
  uTorn: { value: new THREE.Texture() },
  uTear: { value: new THREE.Vector2(0.3, 0.5) },
  uRimColor: { value: new THREE.Color(0.6, 0.7, 0.9) },
  uRim: { value: 0.17 },
  uInner: { value: 0.42 },
  uRing: { value: 0 },
  uGhost: { value: new THREE.Color(0.78, 0.83, 0.9) },
});
const make = (M) => {
  const U = holders();
  const t = {
    weave: new THREE.Texture(),
    weaveN: new THREE.Texture(),
    env: new THREE.Texture(),
  };
  return { U, ...M.wraithMaterials(U, t) };
};
const PROPS = ['side', 'transparent', 'opacity', 'visible', 'alphaTest', 'roughness', 'metalness', 'envMapIntensity', 'depthWrite'];
const look = (m) => ({
  ...Object.fromEntries(PROPS.map((k) => [k, m[k]])),
  color: m.color?.getHex(),
  emissive: m.emissive?.getHex(),
  env: Boolean(m.envMap),
  map: Boolean(m.map),
  normalMap: Boolean(m.normalMap),
});

// the values the GLSL original had when it was deleted (2026-12-05)
const TYPES = {
  cloth: 'MeshStandardMaterial',
  steel: 'MeshStandardMaterial',
  blade: 'MeshStandardMaterial',
  void: 'MeshBasicMaterial',
  face: 'MeshStandardMaterial',
  crown: 'MeshStandardMaterial',
};
const base = (side) => ({ side, transparent: false, opacity: 1, visible: true, alphaTest: 0, depthWrite: true, env: false, map: false, normalMap: false });
const LOOK = {
  cloth: { ...base(THREE.DoubleSide), alphaTest: 0.5, roughness: 0.93, metalness: 0, envMapIntensity: 1, color: 0xffffff, emissive: 0x000000, map: true, normalMap: true },
  steel: { ...base(THREE.FrontSide), roughness: 0.33, metalness: 0.88, envMapIntensity: 1.1, color: 0x3a3d44, emissive: 0x000000, env: true },
  blade: { ...base(THREE.FrontSide), roughness: 0.2, metalness: 1, envMapIntensity: 1.3, color: 0xb8bec8, emissive: 0x000000, env: true },
  void: { ...base(THREE.FrontSide), color: 0x000000 },
  face: { ...base(THREE.FrontSide), transparent: true, opacity: 0, visible: false, roughness: 0.8, metalness: 0, envMapIntensity: 1, color: 0xc8ccd4, emissive: 0xadb3bc },
  crown: { ...base(THREE.FrontSide), transparent: true, opacity: 0, visible: false, roughness: 0.35, metalness: 0.8, envMapIntensity: 1, color: 0xa8acb4, emissive: 0x81848b, env: true },
};
// what setRing(r) changed from LOOK, in turn
const RING = [
  [0, {}],
  [
    0.5,
    {
      cloth: { transparent: true },
      void: { color: 0x303336 },
      face: { opacity: 0.450074074074074, visible: true },
      crown: { opacity: 0.450074074074074, visible: true },
    },
  ],
  [
    1,
    {
      cloth: { transparent: true },
      void: { color: 0x45484d },
      face: { opacity: 1, visible: true },
      crown: { opacity: 1, visible: true },
    },
  ],
  [0.001, {}],
];

describe('nodes/towns/wraithsShaders, the twin of the Nazgûl’s materials', () => {
  it('exports what the original exported', () => {
    expect(Object.keys(nodes).sort()).toEqual(['nightEnv', 'wraithMaterials']);
  });

  it('makes node materials, each as the classic one was set', () => {
    const n = make(nodes);
    expect(Object.keys(n.mats).sort()).toEqual(Object.keys(TYPES).sort());
    for (const k of Object.keys(TYPES)) {
      expect(n.mats[k].isNodeMaterial).toBe(true);
      expect(n.mats[k].type.replace('Node', '')).toBe(TYPES[k]);
      expect(look(n.mats[k])).toEqual(LOOK[k]);
    }
    expect(n.mats.cloth.name).toBe('wraithCloth');
  });

  it('keeps the kit’s uniforms under the GLSL’s names, following what the kit writes', () => {
    const n = make(nodes);
    const u = n.mats.cloth.uniforms;
    expect(Object.keys(u).sort()).toEqual(Object.keys(holders()).sort());
    for (const k of Object.keys(u)) {
      expect(u[k].isNode).toBe(true);
      if (k !== 'uTorn') expect(u[k].value).toEqual(n.U[k].value);
    }
    expect(u.uTorn.value).toBe(n.U.uTorn.value);
    // (what the kit's tick writes, read when the frame's drawn)
    n.U.uTime.value = 4.5;
    n.setRing(0.7);
    for (const k of ['uTime', 'uRing']) {
      u[k].update({});
      expect(u[k].value).toBe(n.U[k].value);
    }
  });

  it('turns the Ring on and off the same', () => {
    const n = make(nodes);
    for (const [r, changed] of RING) {
      n.setRing(r);
      expect(n.U.uRing.value).toBe(r);
      for (const k of Object.keys(TYPES)) expect(look(n.mats[k]), `${r} ${k}`).toEqual({ ...LOOK[k], ...changed[k] });
    }
  });
});
