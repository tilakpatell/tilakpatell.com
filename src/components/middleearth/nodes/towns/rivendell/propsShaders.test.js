import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import * as nodes from './propsShaders';

const valueOf = (v) => (v?.toArray ? v.toArray() : v);

// the values the GLSL original had when it was deleted (2026-12-05): its
// exports, its kit’s own uniforms (its u…, the fog’s besides) and each
// material’s, with its transparent, depthWrite and side
const GLSL_EXPORTS = ['fallMaterial', 'foamMaterial', 'mistMaterial', 'waterfallUniforms'];
const GLSL_KIT = { uBright: 1, uDeep: [0.36, 0.5, 0.58], uFall: 1, uLight: [1, 0.92, 0.8], uMist: 1, uTime: 0 };
const KIT_NAMES = Object.keys(GLSL_KIT);
// a kit of plain { value }s, as the GLSL’s was
const plainKit = () => ({
  ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
  uTime: { value: 0 },
  uLight: { value: new THREE.Color(1.0, 0.92, 0.8) },
  uDeep: { value: new THREE.Color(0.36, 0.5, 0.58) },
  uBright: { value: 1 },
  uFall: { value: 1 },
  uMist: { value: 1 },
});

describe('nodes/towns/rivendell/propsShaders, the twin of the falls’ shaders', () => {
  it('exports what the original exports', () => {
    expect(Object.keys(nodes).sort()).toEqual(GLSL_EXPORTS);
  });

  it('shares uniform nodes under the GLSL’s names and values', () => {
    const n = nodes.waterfallUniforms();
    expect(Object.keys(n).sort()).toEqual(KIT_NAMES);
    for (const k of Object.keys(n)) {
      expect(n[k].isNode, k).toBe(true);
      expect(valueOf(n[k].value), k).toEqual(GLSL_KIT[k]);
    }
  });

  it('makes node materials with the GLSL’s uniforms, sharing the kit’s', () => {
    const map = new THREE.Texture();
    const N = nodes.waterfallUniforms();
    const make = [
      [(P, u) => P.fallMaterial(u), KIT_NAMES, [true, false, THREE.DoubleSide]],
      [(P, u) => P.mistMaterial(u, map), [...KIT_NAMES, 'uMap'].sort(), [true, false, THREE.FrontSide]],
      [(P, u) => P.foamMaterial(u, 4), KIT_NAMES, [true, false, THREE.FrontSide]],
    ];
    for (const [f, names, state] of make) {
      const n = f(nodes, N);
      expect(n.isNodeMaterial).toBe(true);
      expect(Object.keys(n.uniforms).sort()).toEqual(names);
      for (const k of Object.keys(n.uniforms)) {
        if (k === 'uMap') expect(n.uniforms[k].value).toBe(map);
        else {
          expect(n.uniforms[k], k).toBe(N[k]);
          expect(valueOf(n.uniforms[k].value), k).toEqual(GLSL_KIT[k]);
        }
      }
      // (fog as the GLSL had it, tone mapped as its chunk was)
      expect([n.transparent, n.depthWrite, n.side, n.fog, n.toneMapped]).toEqual([...state, true, true]);
    }
  });

  it('follows a plain { value } handed in instead', () => {
    const U = plainKit();
    const n = nodes.fallMaterial(U);
    U.uTime.value = 7;
    n.uniforms.uTime.update({});
    expect(n.uniforms.uTime.value).toBe(7);
  });
});
