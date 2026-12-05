import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import * as nodes from './propsShaders';
import { rng as shireRng } from '../../../shire/props';

const kitU = () => ({
  uTime: { value: 3 },
  uErupt: { value: 0.2 },
  uNoise: { value: new THREE.Texture() },
  uPuff: { value: new THREE.Texture() },
});
const valueOf = (v) => (v?.toArray ? v.toArray() : v);
const sum = (a) => a.reduce((s, v) => s + v, 0);

// the values the GLSL original had when it was deleted (2026-12-05); its
// textures were the kit’s own
const SOLID = [false, true, THREE.NormalBlending, THREE.FrontSide, true];
const MATERIALS = [
  [(D, u) => D.lavaMaterial(u, { ribbon: true, cap: 0.45, flow: 1.6 }), (N) => ({ uErupt: 0.2, uFlow: 1.6, uFogCap: 0.45, uHeat: 1, uNoise: N.uNoise.value, uScale: 1, uSwell: 0, uTime: 3 }), SOLID],
  [(D, u) => D.lavaMaterial(u, { swell: 0.4, heat: 0.95, flow: 0.5 }), (N) => ({ uErupt: 0.2, uFlow: 0.5, uFogCap: 1, uHeat: 0.95, uNoise: N.uNoise.value, uScale: 1, uSwell: 0.4, uTime: 3 }), SOLID],
  [
    (D, u) => D.smokeMaterial(u, { size: 30, rise: 160, wind: [0.6, 0, -0.1] }),
    (N) => ({ uAlpha: 0.6, uErupt: 0.2, uFogCap: 1, uLit: 1, uNoise: N.uNoise.value, uPuff: N.uPuff.value, uRise: 160, uSize: 30, uSpeed: 0.012, uSpread: 120, uTime: 3, uWind: [0.6, 0, -0.1] }),
    [true, false, THREE.NormalBlending, THREE.FrontSide, true],
  ],
  [(D, u) => D.flameMaterial(u, { size: 26, rise: 120, rate: 0.45 }), (N) => ({ uFogCap: 1, uK: 1, uNoise: N.uNoise.value, uRate: 0.45, uRise: 120, uSize: 26, uTime: 3 }), [true, false, THREE.AdditiveBlending, THREE.FrontSide, true]],
  [(D, u) => D.bombMaterial(u, { speed: 55, cap: 0.4 }), () => ({ uFogCap: 0.4, uK: 0, uScale: 700, uSize: 3, uSpeed: 55, uTime: 3 }), [true, false, THREE.AdditiveBlending, THREE.FrontSide, true]],
  [(D, u) => D.eyeMaterial(u), (N) => ({ uFix: 0.5, uGazeAt: [0, 0, 0], uK: 1, uNoise: N.uNoise.value, uTime: 3 }), [true, false, THREE.NormalBlending, THREE.FrontSide, false]],
  [(D, u) => D.beamMaterial(u), (N) => ({ uFogCap: 0.5, uK: 1, uNoise: N.uNoise.value, uTime: 3 }), [true, false, THREE.AdditiveBlending, THREE.DoubleSide, true]],
  [(D, u) => D.hazeMaterial(u), (N) => ({ uK: 1, uNoise: N.uNoise.value, uTime: 3 }), [true, false, THREE.AdditiveBlending, THREE.DoubleSide, false]],
  [(D, u) => D.sparkMaterial(u), () => ({ uK: 1, uScale: 600, uSpan: [30, 40, 30], uTime: 3 }), [true, false, THREE.AdditiveBlending, THREE.FrontSide, false]],
];

describe('nodes/towns/doom/propsShaders, the twin of Mount Doom’s shaders', () => {
  it('exports what the original exported, and its rng is the Shire’s', () => {
    expect(
      Object.keys(nodes)
        .filter((k) => k !== 'rng')
        .sort(),
    ).toEqual(['beamMaterial', 'bombCloud', 'bombMaterial', 'emberish', 'eyeMaterial', 'flameMaterial', 'hazeMaterial', 'lavaMaterial', 'orcMaterial', 'ringMaterial', 'smokeMaterial', 'sparkMaterial', 'sparkPoints', 'underglow']);
    const a = shireRng(1909);
    const b = nodes.rng(1909);
    for (let i = 0; i < 8; i++) expect(b()).toBe(a());
  });

  it('makes node materials whose uniforms carry the GLSL’s names and values', () => {
    const N = kitU();
    for (const [f, valuesOf, state] of MATERIALS) {
      const n = f(nodes, N);
      const values = valuesOf(N);
      expect(n.isNodeMaterial).toBe(true);
      expect(Object.keys(n.uniforms).sort()).toEqual(Object.keys(values));
      for (const k of Object.keys(n.uniforms)) {
        const v = values[k];
        // (a shared texture: the kit’s own)
        if (v?.isTexture) expect(n.uniforms[k].value).toBe(v);
        else expect(valueOf(n.uniforms[k].value)).toEqual(v);
      }
      expect([n.transparent, n.depthWrite, n.blending, n.side, n.fog, n.toneMapped]).toEqual([...state, false]);
    }
  });

  it('follows the kit’s shared clock', () => {
    const U = kitU();
    const m = nodes.lavaMaterial(U);
    expect(m.uniforms.uTime).toBe(nodes.hazeMaterial(U).uniforms.uTime);
    U.uTime.value = 9;
    // (what three runs on each render)
    m.uniforms.uTime.update({});
    expect(m.uniforms.uTime.value).toBe(9);
  });

  it('hooks a standard material and hands back its node twin, its holders where the scene writes them', () => {
    const U = kitU();
    const glow = { value: 1 };
    const doom = nodes.emberish(new THREE.MeshStandardMaterial({ roughness: 0.96 }), U, { cap: 0.72, glow, key: 'doom-mountain' });
    expect(doom.isMeshStandardNodeMaterial).toBe(true);
    expect(doom.roughness).toBe(0.96);
    expect(doom.userData.fogCap.value).toBe(0.72);
    expect(doom.userData.glow).toBe(glow);
    const door = nodes.emberish(new THREE.MeshBasicMaterial({ vertexColors: true }), U, { cap: 0.72, key: 'doom-door' });
    expect(door.isMeshBasicNodeMaterial).toBe(true);
    expect(door.vertexColors).toBe(true);
    const cavern = nodes.underglow(new THREE.MeshStandardMaterial(), U, 'doom-cavern');
    expect(cavern.isNodeMaterial).toBe(true);
    expect([cavern.userData.fire, cavern.userData.lavaY, cavern.userData.depth].map((h) => h.value)).toEqual([1, 0, 45]);
    const env = new THREE.Texture();
    const gold = nodes.ringMaterial(env, new THREE.Texture(), U);
    expect(gold.isMeshStandardNodeMaterial).toBe(true);
    expect(gold.userData.k.value).toBe(0);
    const orc = nodes.orcMaterial(env);
    expect(orc.isMeshStandardNodeMaterial).toBe(true);
    for (const [n, a] of [
      [gold, { roughness: 0.22, metalness: 1, envMap: env, envMapIntensity: 3, vertexColors: false }],
      [orc, { roughness: 0.8, metalness: 0, envMap: env, envMapIntensity: 0.9, vertexColors: true }],
    ])
      for (const k of ['roughness', 'metalness', 'envMap', 'envMapIntensity', 'vertexColors']) expect(n[k]).toEqual(a[k]);
    expect(gold.color.getHex()).toBe(0xf6c45a);
  });

  it('draws the bombs and the sparks as sprites, a point an instance, from the same draws', () => {
    const U = kitU();
    const at = new THREE.Vector3(0, 306, 0);
    const n = nodes.bombCloud(nodes.bombMaterial(U), 70, at, 26, 1909);
    expect(n.isSprite).toBe(true);
    expect([n.count, n.geometry.instanceCount]).toEqual([70, 70]);
    // the GLSL’s points (its position, here aPoint) and seeds: their
    // lengths, a few of them and their sums
    const point = n.geometry.getAttribute('aPoint').array;
    expect(point.length).toBe(210);
    expect([0, 1, 2, 105, 106, 107, 207, 208, 209].map((i) => point[i])).toEqual([-1.931301236152649, 306, -17.805274963378906, -13.436073303222656, 306, 17.992258071899414, -9.750110626220703, 306, -20.60886001586914]);
    expect(sum(point)).toBe(21370.696001380682);
    const seed = n.geometry.getAttribute('aSeed').array;
    expect(seed.length).toBe(280);
    expect([0, 1, 2, 3, 140, 141, 142, 143, 276, 277, 278, 279].map((i) => seed[i])).toEqual([
      0.7471039891242981, 0.13767023384571075, 0.0983881950378418, 0.7334975600242615, 0.9888485670089722, 0.5180631875991821, 0.9058207869529724, 0.14900721609592438, 0.6226367354393005, 0.9820513129234314, 0.5655792951583862, 0.2333982288837433,
    ]);
    expect(sum(seed)).toBe(147.69485014490783);
    expect([n.renderOrder, n.frustumCulled]).toEqual([7, false]);
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(12), 3));
    sg.setAttribute('aSeed', new THREE.BufferAttribute(new Float32Array([...Array(16).keys()]), 4));
    const s = nodes.sparkPoints(sg, nodes.sparkMaterial(U));
    expect([s.isSprite, s.count]).toEqual([true, 4]);
    expect([...s.geometry.getAttribute('aSeed').array]).toEqual([...sg.getAttribute('aSeed').array]);
  });
});
