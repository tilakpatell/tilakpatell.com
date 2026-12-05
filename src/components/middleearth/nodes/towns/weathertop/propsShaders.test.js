import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import * as nodes from './propsShaders';

const valueOf = (v) => (v?.toArray ? v.toArray() : v);

// the values the GLSL original had when it was deleted (2026-12-05): its
// exports, each material’s own uniforms (its u…) and its transparent,
// depthWrite, blending, side and fog
const GLSL_EXPORTS = ['churnMaterial', 'emberGlow', 'floodWaterMaterial', 'hairBothSides', 'sprayPoints'];
const GLSL = {
  floodWaterMaterial: {
    uniforms: { uMoon: [-0.4466625002869186, 0.7444375004781977, 0.4962916669854651], uOpacity: 1, uTime: 0, uWater: 0 },
    state: [true, false, THREE.NormalBlending, THREE.FrontSide, true],
  },
  churnMaterial: {
    uniforms: { uRise: 0, uTime: 0 },
    state: [true, false, THREE.NormalBlending, THREE.FrontSide, true],
  },
  sprayPoints: {
    uniforms: { uRise: 0, uScale: 400, uTime: 0, uWater: 0 },
    state: [true, false, THREE.AdditiveBlending],
  },
};

// the GLSL’s own uniforms (its u…), names and values, on the twin
const sameUniforms = (a, n) => {
  expect(Object.keys(n.uniforms).sort()).toEqual(Object.keys(a));
  for (const k of Object.keys(n.uniforms)) expect(valueOf(n.uniforms[k].value)).toEqual(a[k]);
};
const sameState = (a, n) => expect([n.transparent, n.depthWrite, n.blending, n.side, n.fog]).toEqual(a);

const sprayGeometry = (n) => {
  const pg = new THREE.BufferGeometry();
  pg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  pg.setAttribute('aSeed', new THREE.BufferAttribute(new Float32Array(n * 4).fill(0.5), 4));
  pg.setAttribute('aFrom', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  pg.setAttribute('aVel', new THREE.BufferAttribute(new Float32Array(n * 3).fill(1), 3));
  return pg;
};

describe('nodes/towns/weathertop/propsShaders, the twin of Weathertop’s props’ shaders', () => {
  it('exports what the original exports', () => {
    expect(Object.keys(nodes).sort()).toEqual(GLSL_EXPORTS);
  });

  it('makes the water and the churn node materials with the GLSL’s uniforms', () => {
    for (const k of ['floodWaterMaterial', 'churnMaterial']) {
      const n = nodes[k]();
      expect(n.isNodeMaterial).toBe(true);
      sameUniforms(GLSL[k].uniforms, n);
      sameState(GLSL[k].state, n);
    }
  });

  it('makes the spray a sprite instanced once a drop, its uniforms the GLSL’s', () => {
    const n = nodes.sprayPoints(sprayGeometry(12));
    expect(n.isSprite).toBe(true);
    expect(n.count).toBe(12);
    expect(n.material.isNodeMaterial).toBe(true);
    sameUniforms(GLSL.sprayPoints.uniforms, n.material);
    expect([n.material.transparent, n.material.depthWrite, n.material.blending]).toEqual(GLSL.sprayPoints.state);
    expect(n.material.toneMapped).toBe(false);
  });

  it('gives the hooked materials back as node twins, their properties kept', () => {
    const make = () =>
      new THREE.MeshStandardMaterial({
        color: 0x140804,
        emissive: new THREE.Color(0xff5a1c),
        emissiveIntensity: 1.6,
        vertexColors: true,
        side: THREE.DoubleSide,
      });
    for (const k of ['emberGlow', 'hairBothSides']) {
      const n = nodes[k](make());
      expect(n.isNodeMaterial).toBe(true);
      // (what the GLSL’s hook left of them)
      expect(n.emissive.getHex()).toBe(0xff5a1c);
      expect([n.emissiveIntensity, n.vertexColors, n.side]).toEqual([1.6, true, THREE.DoubleSide]);
    }
    // (a key of their own, so a hooked material never shares a plain one’s program)
    const plain = nodes.hairBothSides(make()).customProgramCacheKey();
    expect(plain).toContain('wt-hair');
    expect(nodes.emberGlow(make()).customProgramCacheKey()).toContain('wt-ember');
  });
});
