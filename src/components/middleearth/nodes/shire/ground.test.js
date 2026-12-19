import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import * as nodes from './ground';

const value = (v) => (v?.toArray ? v.toArray() : v);
// (last-digit float differences between platforms are not a change: compared to 12 digits)
const near = (x) => JSON.parse(JSON.stringify(x, (k, v) => (typeof v === 'number' ? +v.toPrecision(12) : v)));
// a long array by its length, its sum and a few of its entries
const sampled = (a, at) => [a.length, [...a].reduce((s, v) => s + v, 0), ...at.map((i) => a[i])];

// what the GLSL original (../../shire/ground.js) gave when it was deleted
// (2026-12-05)
const EXPORTS = ['drawnHeight', 'groundAt', 'instances', 'makeFlowers', 'makeTerrain', 'makeWater', 'shireGroundMap', 'swaying', 'terrainGeometry'];
// (groundAt(x, z, out) at five places: what it gave, and the colour it left in out)
const GROUND = [
  [0, 0, 1, [0.08799132614094494, 0.21820413794058485, 0.022636354591879727]],
  [-18, -18, 0, [0.22134574333871146, 0.24017443340118574, 0.046349674544470656]],
  [-6, 14, 0, [0.0858830557864855, 0.09406239443281746, 0.03383784252229616]],
  [30, -40, 1, [0.12007262914408942, 0.3156082760804981, 0.030613881124903746]],
  [-26.5, -6, 0, [0.19583022835599895, 0.21357361920726184, 0.04355188435605107]],
];
// (terrainGeometry(20)'s positions, sampled: corners, the middle, two heights)
const TERRAIN = [1323, 4559.417787916027, -104, 18.166217803955078, -104, 6.168442249298096, 0, 0.3312609791755676, 0, 6.374131679534912, 104, 18.953798294067383, 104];
const INSTANCE = [1.1052732467651367, 0, -0.46730202436447144, 0, 0, 1.2000000476837158, 0, 0, 0.46730202436447144, 0, 1.1052732467651367, 0, 1, 0.3064265251159668, 2, 1];
const WATER = {
  uTime: 0,
  uSky: [0.33245153633549385, 0.5457244613615395, 0.7912979403281553],
  uDeep: [0.013702083043526807, 0.06847816983662762, 0.06847816983662762],
  uSun: [0.512147519731584, 0.7682212795973759, 0.3841106397986879],
  uSunColor: [1, 0.8713671191959567, 0.6307571363387763],
  uGlints: 1,
};
// (the water's pieces, each one's matrix)
const PIECES = [
  [27.599999999999998, 0, 0, 0, 0, 1, 0, 0, 0, 0, 16.099999999999998, 0, -6, -0.35, 14, 1],
  [19.378686474939926, 0, 2.1801022284307425, 0, -0, 1, 0, 0, -0.8362249025476322, -0, 7.433110244867838, 0, 12, -0.35, 15.1, 1],
  [23.349103588329392, 0, 4.086093127957643, 0, -0, 1, 0, 0, -1.2894048815068166, -0, 7.368027894324668, 0, 30, -0.35, 17.75, 1],
  [35.37984375196488, 0, 3.869670410371158, 0, -0, 1, 0, 0, -0.8132749028165486, -0, 7.435656254322731, 0, 56, -0.35, 21.25, 1],
];

describe('nodes/shire/ground, the twin of the Shire’s ground', () => {
  it('exports what the ground exports', () => {
    expect(Object.keys(nodes).sort()).toEqual(EXPORTS);
  });

  it('paints, shapes and lays out the ground as the original does', () => {
    const b = [0, 0, 0];
    for (const [x, z, got, colour] of GROUND) {
      expect(nodes.groundAt(x, z, b)).toBe(got);
      expect(b).toEqual(colour);
    }
    const gn = nodes.terrainGeometry(20);
    expect(sampled(gn.attributes.position.array, [0, 1, 2, 331, 660, 661, 662, 991, 1320, 1321, 1322])).toEqual(TERRAIN);
    const hn = nodes.drawnHeight(gn);
    expect(hn(3.3, -7.1)).toBe(0.7764306532648888);
    const list = [{ x: 1, z: 2, s: 1.2, turn: 0.4, colour: 0xff0000 }];
    const geo = new THREE.BoxGeometry();
    const ib = nodes.instances(geo, new THREE.MeshBasicMaterial(), list);
    expect([...ib.instanceMatrix.array]).toEqual(INSTANCE);
  });

  it('makes node water whose uniforms carry the GLSL’s names and values', () => {
    const n = nodes.makeWater();
    const m = n.material;
    expect(m.isNodeMaterial).toBe(true);
    expect(Object.keys(m.uniforms).sort()).toEqual(Object.keys(WATER).sort());
    for (const k of Object.keys(WATER)) expect(near(value(m.uniforms[k].value))).toEqual(near(WATER[k]));
    // (fog, transparent, depthWrite, toneMapped)
    expect([m.fog, m.transparent, m.depthWrite, m.toneMapped]).toEqual([true, true, false, true]);
    expect(n.group.children.length).toBe(PIECES.length);
    n.group.children.forEach((c, i) => {
      expect(c.material).toBe(m);
      c.updateMatrix();
      expect(c.matrix.toArray()).toEqual(PIECES[i]);
    });
  });

  it("sways a material on the node renderer, following the caller's wind", () => {
    const wind = { uWind: { value: 1.5 } };
    const m = nodes.swaying(new THREE.MeshLambertMaterial(), wind, 0.4);
    expect(m.isNodeMaterial).toBe(true);
    expect(m.customProgramCacheKey()).toContain('sway0.4');
    const n = nodes.swaying(m, wind);
    expect(n).toBe(m); // (a node material handed in is hooked in place)
  });
});
