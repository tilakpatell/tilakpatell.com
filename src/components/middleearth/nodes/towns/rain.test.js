import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import * as nodes from './rain';

const plain = (v) => (v?.toArray ? v.toArray() : v);
// a long array by its length, its sum and a few of its entries
const sampled = (a, at) => [a.length, [...a].reduce((s, v) => s + v, 0), ...at.map((i) => a[i])];
// (Math.random seeded, as it was for the original's values below)
const seeded = (fn) => {
  const real = Math.random;
  let s = 0x51ab;
  Math.random = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  try {
    return fn();
  } finally {
    Math.random = real;
  }
};

// what the GLSL original (../../towns/rain.js) made, seeded so, when it was
// deleted (2026-12-05)
const EXPORTS = ['makeRain'];
const KEYS = ['group', 'tint', 'uniforms', 'update'];
// (makeRain({ count: 50, splashes: 10, len: 0.9 }))
const UNIFORMS = { uCam: [0, 0, 0], uTime: 0, uSize: [36, 22, 36], uSpeed: 14, uLen: 0.9, uWind: [1.6, 0.7], uAmount: 1, uColor: [0.75, 0.8, 0.9], uOpacity: 0.32 };
// (the streaks, then the splashes: transparent, depthWrite, fog; renderOrder,
// frustumCulled; the material's own uniforms)
const PIECES = [
  { flags: [true, false, false], order: [3, false], uniforms: UNIFORMS },
  { flags: [true, false, false], order: [3, false], uniforms: { uTime: 0, uAmount: 1, uColor: [0.75, 0.8, 0.9], uScale: 300 } },
];
// (the streaks' seeds, sampled at 0 to 7, 200 to 203 and 396 to 399)
const SEEDS = [400, 194.34516746364534, 0.049956824630498886, 0.6243754625320435, 0.8779340982437134, 0.43809083104133606, 0.049956824630498886, 0.6243754625320435, 0.8779340982437134, 0.43809083104133606, 0.7428287863731384, 0.723848819732666, 0.7274084687232971, 0.5544525980949402, 0.49495649337768555, 0.7338585257530212, 0.9599741697311401, 0.2855651378631592];
// (makeRain({ count: 20, splashes: 12 }) once updated below: the splashes' places)
const SPLASHES = [
  2.1436243057250977, 0.029999999329447746, 3.8962059020996094, -6.300754547119141, 0.029999999329447746, -1.1393277645111084, 7.764099597930908, 0.029999999329447746, 4.195760726928711, 9.036437034606934, 0.029999999329447746, 1.6205644607543945, -0.6309059858322144, 0.029999999329447746, -6.600258827209473, -2.9035542011260986, 0.029999999329447746, 5.699614524841309,
  3.386418342590332, 0.029999999329447746, -3.899254322052002, -1.4053775072097778, 0.029999999329447746, 9.6384916305542, 5.155488014221191, 0.029999999329447746, 5.212406635284424, -3.2039852142333984, 0.029999999329447746, -0.12671583890914917, 3.0791947841644287, 0.029999999329447746, -1.1878665685653687, -1.18142831325531, 0.029999999329447746, 8.883713722229004,
];

describe('nodes/towns/rain, the twin of the rain', () => {
  it('exports what the rain exports', () => {
    expect(Object.keys(nodes).sort()).toEqual(EXPORTS);
  });

  it('makes node materials whose uniforms carry the GLSL’s names and values', () => {
    const n = seeded(() => nodes.makeRain({ count: 50, splashes: 10, len: 0.9 }));
    expect(Object.keys(n).sort()).toEqual(KEYS);
    expect(Object.keys(n.uniforms).sort()).toEqual(Object.keys(UNIFORMS).sort());
    for (const k of Object.keys(UNIFORMS)) {
      expect(n.uniforms[k].isNode, k).toBe(true);
      expect(plain(n.uniforms[k].value), k).toEqual(UNIFORMS[k]);
    }
    const [sn, pn] = n.group.children;
    expect(sn.isLineSegments).toBe(true);
    expect(sn.material.isLineBasicNodeMaterial).toBe(true);
    expect(sn.material.uniforms).toBe(n.uniforms);
    // (a splash a sprite, instanced, as the node renderer draws no wide point)
    expect(pn.isSprite).toBe(true);
    expect(pn.count).toBe(10);
    expect(pn.material.isPointsNodeMaterial).toBe(true);
    for (const [o, t] of [
      [PIECES[0], sn],
      [PIECES[1], pn],
    ]) {
      expect([t.material.transparent, t.material.depthWrite, t.material.fog]).toEqual(o.flags);
      expect([t.renderOrder, t.frustumCulled]).toEqual(o.order);
      expect(t.material.toneMapped).toBe(true); // (the GLSL had the chunks)
      for (const k of Object.keys(o.uniforms)) expect(plain(t.material.uniforms[k].value), k).toEqual(o.uniforms[k]);
    }
    // (the splashes share the streaks’ amount and colour)
    expect(pn.material.uniforms.uColor).toBe(n.uniforms.uColor);
    expect(sampled(sn.geometry.getAttribute('seed').array, [0, 1, 2, 3, 4, 5, 6, 7, 200, 201, 202, 203, 396, 397, 398, 399])).toEqual(SEEDS);
  });

  it('follows the camera and rings the same splashes out round you', () => {
    const n = seeded(() => nodes.makeRain({ count: 20, splashes: 12 }));
    const camera = new THREE.PerspectiveCamera();
    camera.position.set(3, 2, -4);
    seeded(() => n.update(camera, 1.5, 0.7, { x: 1, z: 2 }));
    expect(n.uniforms.uCam.value.toArray()).toEqual([3, 2, -4]);
    expect(n.uniforms.uAmount.value).toBe(0.7);
    const sprite = n.group.children[1];
    expect(sprite.material.uniforms.uTime.value).toBe(1.5);
    // (the sprite’s instance attributes read the same arrays the classic one sent)
    const posNode = sprite.material.positionNode;
    expect([...posNode.value.array]).toEqual(SPLASHES);
    n.tint(0.2, 0.3, 0.4, 0.5);
    expect(n.uniforms.uColor.value.toArray()).toEqual([0.2, 0.3, 0.4]);
    expect(n.uniforms.uOpacity.value).toBe(0.5);
    n.update(camera, 2, 0);
    expect(n.group.visible).toBe(false);
  });
});
