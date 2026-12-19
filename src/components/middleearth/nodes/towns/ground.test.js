import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';

// (no canvas in Node: the detail texture’s painting stood in for)
vi.mock('../../../../lib/paint', async (load) => ({
  ...(await load()),
  makeCanvas: (size) => ({ width: size, height: size }),
  paintPixels: () => {},
  normalFromField: (f, w, h) => ({ width: w, height: h }),
}));

const nodes = await import('./ground');

const plain = (v) => (v?.toArray ? v.toArray() : v);
// (last-digit float differences between platforms are not a change: compared to 12 digits)
const near = (x) => JSON.parse(JSON.stringify(x, (k, v) => (typeof v === 'number' ? +v.toPrecision(12) : v)));
// a long array by its length, its sum and a few of its entries
const sampled = (a, at) => [a.length, [...a].reduce((s, v) => s + v, 0), ...at.map((i) => a[i])];
const height = (x, z) => 0.2 * Math.sin(x * 0.3) + 0.1 * Math.cos(z * 0.4);
const PUDDLES = [
  [0, 0, 1.5, 1, 0.3],
  [3, -2, 1, 0.7, 1.1],
];

// what the GLSL original (../../towns/ground.js) made of these when it was
// deleted (2026-12-05)
const EXPORTS = ['makePuddles', 'makeTerrain', 'makeTufts'];
const NO_LAMP = [0, -100, 0, 0];
const PUDDLE = {
  keys: ['material', 'mesh', 'setLights', 'uniforms', 'update'],
  uniforms: {
    uTime: 0,
    uRain: 1,
    uSky: [0.04231141061442144, 0.061246054224174035, 0.09758734713304495],
    uDeep: [0.004391442035325718, 0.0060488330203860696, 0.008023192982520563],
    uLightPos: Array(8).fill(NO_LAMP),
    uLightCol: Array(8).fill([0, 0, 0]),
    uSun: [0, 1, 0],
    uSunColor: [1, 1, 1],
    uGlints: 1,
  },
  flags: { fog: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, toneMapped: true },
  mesh: [1, 'puddles'],
  // (sampled at 0 to 5, 66 to 68 and 129 to 131; local at 0 to 3, 44, 45, 86 and 87)
  position: [132, 31.160298213362694, 0, 0.13500000536441803, 0, 1.4330047369003296, 0.2167883664369583, -0.44328030943870544, 3, 0.2613360583782196, -2, 3.4535961151123047, 0.2473386824131012, -2.891207456588745],
  local: [88, 2.0000000000000004, 0, 0, 1, 0, 0, 0, 1, 2.4492937051703357e-16],
  // (after the two lights below)
  lightPos: [[1, 3, 2, 2], [-4, 2, 0, 1], ...Array(6).fill(NO_LAMP)],
  lightCol: [[1, 0.6, 0.2], [0.5, 0.5, 1], ...Array(6).fill([0, 0, 0])],
};
// (each tuft mesh's instance matrices sampled at 0, 12, 13 and 14, then its
// colours at 0, 1 and 2; and the first one's blade, at 0 to 2, 6 to 8 and 69 to 71)
const TUFTS = [
  [1760, 228.16756116133183, -1.202660083770752, 8.459144592285156, 0.07188432663679123, -11.488336563110352, 330, 199.66383770108223, 0.6835770606994629, 0.8097019791603088, 0.5559712052345276],
  [1088, 442.2341130945133, 0.6362836956977844, -4.4972333908081055, -0.1467619091272354, 1.6764414310455322, 204, 123.81857606768608, 0.70542311668396, 0.8148009777069092, 0.5678688883781433],
  [1792, 2091.8100452041253, -1.135622501373291, 15.984516143798828, -0.19854770600795746, 3.145202159881592, 336, 198.7424362897873, 0.6727409362792969, 0.7862314581871033, 0.5012066960334778],
  [112, 129.45268066972494, -0.19432027637958527, -1.332981824874878, -0.08907295763492584, 19.162363052368164, 21, 11.91698956489563, 0.5137888789176941, 0.7426285147666931, 0.39946654438972473],
  [1152, -762.4544490291737, -0.803800642490387, -1.0446029901504517, -0.1909184753894806, -7.550303936004639, 216, 128.04206374287605, 0.604755163192749, 0.7831993699073792, 0.4941318929195404],
  [128, 191.95619085803628, -0.9852964282035828, 18.52738380432129, -0.220115527510643, 5.458283424377441, 24, 13.895477950572968, 0.576266884803772, 0.7731671929359436, 0.4707235097885132],
  [96, 140.03459524922073, -1.0607672929763794, 0.3513655662536621, 0.012291615828871727, 19.099655151367188, 18, 10.283703953027725, 0.5220066905021667, 0.7441404461860657, 0.4029943645000458],
  [96, 107.68125010933727, 0.8820218443870544, 18.943153381347656, -0.052517443895339966, -1.1014467477798462, 18, 11.184489578008652, 0.7276619672775269, 0.8112033009529114, 0.5594744086265564],
  [64, -90.61984593421221, -0.9060985445976257, -7.961930751800537, -0.11663001030683517, -18.32196807861328, 12, 7.680936306715012, 0.6556491851806641, 0.8140116930007935, 0.5660273432731628],
  [112, -83.76259867846966, 0.7147387266159058, 1.5699697732925415, 0.08360786736011505, -19.05851173400879, 21, 12.389027565717697, 0.6122361421585083, 0.7544141411781311, 0.42696624994277954],
];
const BLADE = [72, 2.593233627732843, -0.04776682332158089, 0, -0.014776010066270828, -0.07358525693416595, 0.2800000011920929, -0.01755009964108467, 0.059892915189266205, 0.3799999952316284, 0.02439366653561592];
// (the terrain's positions and colours, each sampled at 0 to 2, 120 to 122 and 240 to 242)
const TERRAIN = {
  material: { vertexColors: true, roughness: 0.9 },
  normalScale: [0.7, 0.7],
  position: [243, -1.8350652139633894, -10, -0.09358836710453033, -10, 0, 0.10000000149011612, 0, 10, -0.037140361964702606, 10],
  color: [243, 71.06493592262268, 0.30000001192092896, 0.30641162395477295, 0.20000000298023224, 0.30000001192092896, 0.5, 0.20000000298023224, 0.30000001192092896, 0.3628596365451813, 0.20000000298023224],
  mesh: [true, 'terrain'],
};

describe('nodes/towns/ground, the twin of a town’s ground', () => {
  it('exports what the ground exports', () => {
    expect(Object.keys(nodes).sort()).toEqual(EXPORTS);
  });

  it('makes puddles of a node material, its uniforms the GLSL’s names and values', () => {
    const n = nodes.makePuddles(PUDDLES, height);
    expect(Object.keys(n).sort()).toEqual(PUDDLE.keys);
    expect(n.material.isNodeMaterial).toBe(true);
    expect(n.material.uniforms).toBe(n.uniforms);
    const names = Object.keys(PUDDLE.uniforms);
    expect(Object.keys(n.uniforms).sort()).toEqual(names.sort());
    for (const k of names) {
      const v = PUDDLE.uniforms[k];
      if (k === 'uLightPos' || k === 'uLightCol') {
        // (the lamps: the same vectors, each one its own uniform node)
        expect(n.uniforms[k].value.map(plain)).toEqual(v);
        n.uniforms[k].nodes.forEach((u, i) => {
          expect(u.isNode).toBe(true);
          expect(u.value).toBe(n.uniforms[k].value[i]);
        });
      } else {
        expect(n.uniforms[k].isNode, k).toBe(true);
        expect(near(plain(n.uniforms[k].value)), k).toEqual(near(v));
      }
    }
    for (const p of ['fog', 'transparent', 'depthWrite', 'polygonOffset', 'polygonOffsetFactor', 'toneMapped']) expect(n.material[p], p).toBe(PUDDLE.flags[p]);
    expect([n.mesh.renderOrder, n.mesh.name]).toEqual(PUDDLE.mesh);
    expect(sampled(n.mesh.geometry.attributes.position.array, [0, 1, 2, 3, 4, 5, 66, 67, 68, 129, 130, 131])).toEqual(PUDDLE.position);
    expect(sampled(n.mesh.geometry.attributes.local.array, [0, 1, 2, 3, 44, 45, 86, 87])).toEqual(PUDDLE.local);
  });

  it('sets the lamps and the rain as the original does', () => {
    const n = nodes.makePuddles(PUDDLES, height);
    const lights = [
      {
        position: new THREE.Vector3(1, 3, 2),
        color: new THREE.Color(1, 0.6, 0.2),
        power: 2,
      },
      {
        position: new THREE.Vector3(-4, 2, 0),
        color: new THREE.Color(0.5, 0.5, 1),
      },
    ];
    n.setLights(lights);
    n.update(4.5, 0.6);
    expect(n.uniforms.uLightPos.value.map(plain)).toEqual(PUDDLE.lightPos);
    expect(n.uniforms.uLightCol.value.map(plain)).toEqual(PUDDLE.lightCol);
    expect(n.uniforms.uLightPos.nodes[0].value.w).toBe(2);
    expect([n.uniforms.uTime.value, n.uniforms.uRain.value]).toEqual([4.5, 0.6]);
  });

  it('scatters the same tufts, on a swaying Lambert node material', () => {
    const opts = { radius: 20, height, growable: (x) => x > -8, seed: 41 };
    const wind = { uWind: { value: 0 } };
    const n = nodes.makeTufts(400, opts, wind);
    expect(n.children.length).toBe(TUFTS.length);
    n.children.forEach((m, i) => {
      expect(m.isInstancedMesh).toBe(true);
      expect(m.material.isMeshLambertNodeMaterial).toBe(true);
      expect(m.material.vertexColors).toBe(true);
      expect(m.material.customProgramCacheKey()).toContain('sway0.4');
      expect([...sampled(m.instanceMatrix.array, [0, 12, 13, 14]), ...sampled(m.instanceColor.array, [0, 1, 2])]).toEqual(TUFTS[i]);
    });
    expect(sampled(n.children[0].geometry.attributes.position.array, [0, 1, 2, 6, 7, 8, 69, 70, 71])).toEqual(BLADE);
  });

  it('raises and paints the same terrain, on a standard node material', () => {
    const opts = {
      size: 20,
      seg: 8,
      height,
      paint: (x, z, h, out) => out.splice(0, 3, 0.3, 0.4 + h, 0.2),
      roughness: 0.9,
    };
    const n = nodes.makeTerrain(null, opts);
    expect(n.material.isMeshStandardNodeMaterial).toBe(true);
    for (const p of ['vertexColors', 'roughness']) expect(n.material[p]).toBe(TERRAIN.material[p]);
    expect(n.material.normalScale.toArray()).toEqual(TERRAIN.normalScale);
    const at = [0, 1, 2, 120, 121, 122, 240, 241, 242];
    expect(sampled(n.geometry.attributes.position.array, at)).toEqual(TERRAIN.position);
    expect(sampled(n.geometry.attributes.color.array, at)).toEqual(TERRAIN.color);
    expect([n.receiveShadow, n.name]).toEqual(TERRAIN.mesh);
  });
});
