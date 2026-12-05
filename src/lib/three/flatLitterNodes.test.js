import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import * as nodes from './flatLitterNodes';
import { createWind } from './wind';

const SPEC = {
  colours: ['#a39c34', '#d8a83c', '#b4622c'],
  density: 0.55,
  size: 0.28,
  shed: 0.7,
};
const floorAt = (x, z) => 0.4 * Math.sin(x * 0.3) + 0.25 * Math.cos(z * 0.2) + 1;
const opts = (more = {}) => ({
  max: 512,
  half: 14,
  spec: SPEC,
  floorAt,
  seed: 3,
  crowns: [{ x: 4, z: 4, r: 2, lo: 3, hi: 8 }],
  ...more,
});
const plain = (v) => (v?.toArray ? v.toArray() : v);
// a long array by its length, its sum and a few of its entries
const sampled = (a, at) => [a.length, [...a].reduce((s, v) => s + v, 0), ...at.map((i) => a[i])];

// what the GLSL original (./flatLitter.js) gave when it was deleted
// (2026-12-05): its exports, its leaf counts by density and most, its
// uniforms for opts({ lift: 0.03, focus: { x: 2, z: -1 } }), and the leaves
// after the walk, the wind and the blast below (leaves 0, 256 and 415 of 416)
const EXPORTS = ['createFlatLitter', 'flatLeafCount', 'flatLitterShader'];
const COUNTS = [
  [0.001, 128, 32],
  [0.001, 256, 32],
  [0.001, 512, 32],
  [0.35, 128, 128],
  [0.35, 256, 256],
  [0.35, 512, 288],
  [0.55, 128, 128],
  [0.55, 256, 256],
  [0.55, 512, 416],
];
const UNIFORMS = {
  uLeafFocus: [2, -1, 14],
  uLeafLook: [0.28, 0.03],
  uLeafClock: 0,
  uLeafA: [0.36625259558833256, 0.33245153633549385, 0.0343398068028541],
  uLeafB: [0.6866853124288865, 0.3915724777393922, 0.04518620437910499],
  uLeafC: [0.45641102317066595, 0.12213877222015301, 0.025186859622305935],
};
const AFTER = {
  p: [2048, 927.7562159884255, 5.476211071014404, 2.923666477203369, 6.0939202308654785, 0.08772711455821991, 12.72911548614502, 0.019999999552965164, 4.865505218505859, 0.38340064883232117, 10.78522777557373, 0.019999999552965164, -6.606512069702148, 0.7381405830383301, 0],
  ground: [512, 454.3170055150986, 1.4851585626602173, 0.8900574445724487, 1.0241934061050415, 0],
  info: { count: 416, half: 14, airborne: 35, asleep: 0, focus: [0, 0], reduced: false },
  instanceCount: 416,
  uLeafClock: 1.4999999999999996,
  uLeafFocus: [0, 0, 14],
};

describe('flatLitterNodes, the twin of flatLitter', () => {
  it('exports what flatLitter exports, but the GLSL string', () => {
    expect(Object.keys(nodes).sort()).toEqual(EXPORTS.filter((k) => k !== 'flatLitterShader').sort());
    for (const [d, max, count] of COUNTS) expect(nodes.flatLeafCount(d, { max, half: 14 })).toBe(count);
  });

  it('makes a Lambert node material, both faces, its uniforms the GLSL’s names and values', () => {
    const n = nodes.createFlatLitter(opts({ lift: 0.03, focus: { x: 2, z: -1 } }));
    expect(n.material.isNodeMaterial).toBe(true);
    expect(n.material.isMeshLambertNodeMaterial).toBe(true);
    expect(n.material.side).toBe(THREE.DoubleSide);
    expect(n.material.name).toBe('leaves');
    expect(n.material.userData.faceless).toBe(true);
    expect(n.material.maskNode).toBeTruthy(); // (cut to a leaf)
    const names = ['uLeafFocus', 'uLeafLook', 'uLeafClock', 'uLeafA', 'uLeafB', 'uLeafC'];
    expect(Object.keys(n.material.uniforms).sort()).toEqual(names.sort());
    expect(Object.keys(UNIFORMS).sort()).toEqual(names.sort());
    for (const k of names) {
      expect(n.material.uniforms[k].isNode, k).toBe(true);
      expect(plain(n.material.uniforms[k].value), k).toEqual(UNIFORMS[k]);
    }
  });

  it('lays, steps, kicks and sheds the same leaves as the original', () => {
    const wind = createWind({ strength: 1, angle: 0.3 });
    const n = nodes.createFlatLitter(opts({ wind, spec: { ...SPEC, shed: 20 } }));
    const me = { key: 'me', x: 0.05, z: -3, y: 0 };
    for (let k = 0; k < 90; k++) {
      wind.update(1 / 60);
      me.z = -3 + (3 * k) / 60;
      n.update(1 / 60, { focus: { x: 0, z: 0 }, walkers: [{ ...me }] });
    }
    n.blast(1, 1, 3);
    expect(sampled(n.sim.p, [0, 1, 2, 3, 1024, 1025, 1026, 1027, 1660, 1661, 1662, 1663, 1664])).toEqual(AFTER.p);
    expect(sampled(n.ground, [0, 256, 415, 416])).toEqual(AFTER.ground);
    expect(n.info()).toEqual(AFTER.info);
    expect(n.mesh.geometry.instanceCount).toBe(AFTER.instanceCount);
    for (const k of ['uLeafClock', 'uLeafFocus']) expect(plain(n.material.uniforms[k].value)).toEqual(AFTER[k]);
    n.dispose();
    wind.dispose();
  });
});
