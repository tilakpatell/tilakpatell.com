import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import * as nodes from './propsShaders';

const M = (o) => new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0, ...o });
const PITCH = { EAVE: 0.4, RIDGE: 1.5 };
// the values the GLSL original had when it was deleted (2026-12-05): its
// exports, and below the [map, roughness, alphaTest, emissiveMap] each patch
// kept of the material it was handed
const GLSL_EXPORTS = ['houseShader', 'roofShader', 'swayBanner'];

describe('nodes/towns/minastirith/propsShaders, the twin of Minas Tirith’s patches', () => {
  it('exports what the original exports', () => {
    expect(Object.keys(nodes).sort()).toEqual(GLSL_EXPORTS);
  });

  it('makes standard node materials keeping the original’s own', () => {
    const map = new THREE.Texture();
    const make = [
      [(P) => P.swayBanner(M({ map, alphaTest: 0.5 }), { uTime: { value: 2 } }), [map, 0.85, 0.5, null]],
      [(P) => P.houseShader(M({ map, emissiveMap: map, roughness: 0.9 })), [map, 0.9, 0, map]],
      [(P) => P.roofShader(M({ map, normalMap: map, roughness: 0.72 }), PITCH), [map, 0.72, 0, null]],
    ];
    for (const [f, kept] of make) {
      const n = f(nodes);
      expect(n.isNodeMaterial).toBe(true);
      expect(n.isMeshStandardNodeMaterial).toBe(true);
      expect([n.map, n.roughness, n.alphaTest, n.emissiveMap]).toEqual(kept);
    }
  });

  it('keys each patch’s program by the GLSL’s tag', () => {
    const tex = () => new THREE.Texture();
    const keys = [nodes.swayBanner(M({}), { uTime: { value: 0 } }), nodes.houseShader(M({ map: tex(), emissiveMap: tex() })), nodes.roofShader(M({ map: tex() }), PITCH)].map((m) => m.customProgramCacheKey());
    expect(keys[0]).toContain('minas-banner');
    expect(keys[1]).toContain('minas-house');
    expect(keys[2]).toContain('minas-roof');
  });
});
