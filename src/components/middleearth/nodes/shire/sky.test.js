import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import * as nodes from './sky';
import { makeWater as nodeWater } from './ground';
import { createHouse } from '../../../../lib/three/houseNodes';
import { envShare } from '../../towns/sunlight';

const value = (v) => (v?.toArray ? v.toArray() : v);
// (last-digit float differences between platforms are not a change: compared to 12 digits)
const near = (x) => JSON.parse(JSON.stringify(x, (k, v) => (typeof v === 'number' ? +v.toPrecision(12) : v)));

// what the GLSL original (../../shire/sky.js) had when it was deleted
// (2026-12-05): its exports, its moods, a new dome's uniforms, and what its
// atmosphere left in the sky, its own water and the lights at (0.4, 0.2)
const EXPORTS = ['MOODS', 'lookFrom', 'makeAtmosphere', 'makeSky', 'shadowFor'];
const MOODS = {
  day: {
    top: 0x3f7ccc,
    horizon: 0xf6dfb0,
    sun: [0.55, 0.42, 0.42],
    sunColour: 0xffe2b0,
    sunPower: 2.6,
    hemiSky: 0xcfe2ff,
    hemiGround: 0x6a7a3a,
    hemi: 1.05,
    fog: 0xe8dcb8,
    fogNear: 46,
    fogFar: 210,
    cloud: 0.55,
    cloudColour: 0xfff4e4,
    stars: 0,
    exposure: 1.02,
    water: 0x8fb8d8,
    deep: 0x24524a,
    shadow: 0x9d93c4,
  },
  night: {
    top: 0x060b1e,
    horizon: 0x1b2a4a,
    sun: [-0.4, 0.62, -0.5],
    sunColour: 0x8aa6e6,
    sunPower: 0.8,
    hemiSky: 0x40568a,
    hemiGround: 0x1e2426,
    hemi: 0.55,
    fog: 0x141c30,
    fogNear: 30,
    fogFar: 150,
    cloud: 0.2,
    cloudColour: 0x2a3550,
    stars: 1,
    exposure: 1.24,
    water: 0x223a60,
    deep: 0x081420,
    shadow: 0x2c3866,
  },
  dawn: {
    top: 0x5a7ab8,
    horizon: 0xffc49a,
    sun: [0.8, 0.16, 0.2],
    sunColour: 0xffb784,
    sunPower: 2.1,
    hemiSky: 0xffd8c0,
    hemiGround: 0x5a5a3a,
    hemi: 0.85,
    fog: 0xf0c4a8,
    fogNear: 36,
    fogFar: 190,
    cloud: 0.6,
    cloudColour: 0xffc8a8,
    stars: 0.08,
    exposure: 1.05,
    water: 0xe8b8a0,
    deep: 0x3a3a50,
    shadow: 0xb08aa8,
  },
};
const SKY = { uTop: [1, 1, 1], uHorizon: [1, 1, 1], uSunDir: [0, 1, 0], uSunColour: [1, 1, 1], uCloud: 0.5, uCloudColour: [1, 1, 1], uStars: 0, uMoon: 0, uTime: 0, uGrey: 0, uEye: 0 };
const SUN = [0.5584919975605326, 0.8150964288721285, 0.15396265878695758];
const SUN_COLOUR = [0.7613286701824095, 0.5817823851244767, 0.5077570959668308];
const BLENDED = {
  dir: SUN,
  sky: {
    uTop: [0.04489027009330447, 0.13674145934632767, 0.3898557296134109],
    uHorizon: [0.6458665210932566, 0.47200835368439964, 0.2949354015272636],
    uSunDir: SUN,
    uSunColour: SUN_COLOUR,
    uCloud: 0.448,
    uCloudColour: [0.6874090771754404, 0.5611458725491324, 0.476379502835941],
    uStars: 0.336,
    uMoon: 0.32000000000000006,
    uTime: 0,
    uGrey: 0,
    uEye: 0,
  },
  water: {
    uTime: 0,
    uSky: [0.2983543751924739, 0.33947737589872623, 0.43734608354357235],
    uDeep: [0.017707449353097572, 0.051201394919119445, 0.05353551553234001],
    uSun: SUN,
    uSunColor: SUN_COLOUR,
    uGlints: 0.76,
  },
  light: [1.924, 0.8500000000000001, 38.88, 186.8],
  exposure: 1.0964,
};

describe('nodes/shire/sky, the twin of the Shire’s sky', () => {
  it('exports what the sky exports, its moods the same', () => {
    expect(Object.keys(nodes).sort()).toEqual(EXPORTS);
    expect(nodes.MOODS).toEqual(MOODS);
    expect(nodes.shadowFor(MOODS.night)).toBe(0x2c3866);
  });

  it('makes a node dome whose uniforms carry the GLSL’s names and values', () => {
    const n = nodes.makeSky(10);
    const m = n.dome.material;
    expect(m.isNodeMaterial).toBe(true);
    expect(n.uniforms).toBe(m.uniforms);
    expect(Object.keys(n.uniforms).sort()).toEqual(Object.keys(SKY).sort());
    for (const k of Object.keys(n.uniforms)) expect(value(n.uniforms[k].value)).toEqual(SKY[k]);
    expect([m.side, m.depthWrite, m.fog, m.toneMapped]).toEqual([THREE.BackSide, false, false, true]);
    expect(m.vertexNode?.isNode).toBe(true); // (on the far plane)
    expect([n.dome.renderOrder, n.dome.frustumCulled]).toEqual([-10, false]);
  });

  it("blends the moods into a twin's sky and water as the original does", () => {
    const run = (K, water) => {
      const sky = K.makeSky(10);
      const sun = new THREE.DirectionalLight();
      const hemi = new THREE.HemisphereLight();
      const fog = new THREE.Fog(0, 1, 2);
      const stage = { renderer: { toneMappingExposure: 1 } };
      const dir = K.makeAtmosphere({ sky, sun, hemi, fog, water, stage })(0.4, 0.2);
      return {
        dir: dir.toArray(),
        sky: Object.fromEntries(Object.entries(sky.uniforms).map(([k, u]) => [k, value(u.value)])),
        water: Object.fromEntries(
          Object.entries(water.uniforms)
            .filter(([k]) => k.startsWith('u'))
            .map(([k, u]) => [k, value(u.value)]),
        ),
        light: [sun.intensity, hemi.intensity, fog.near, fog.far],
        exposure: stage.renderer.toneMappingExposure,
      };
    };
    expect(near(run(nodes, nodeWater().material))).toEqual(near(BLENDED));
  });
});

describe('the sky the house look measures, in a town whose sky is baked', () => {
  // (../../towns/sunlight.js: the sky light trimmed to its share, the environment the rest)
  const frame = (K, { trimmed }) => {
    const sky = K.makeSky(10);
    const sun = new THREE.DirectionalLight(0xffe2b0, 2.6);
    const hemi = new THREE.HemisphereLight(0xcfe2ff, 0x6a7a3a, 1.4);
    const fog = new THREE.Fog(0, 1, 2);
    const renderer = { toneMappingExposure: 1 };
    const house = createHouse();
    const dome = new THREE.Color(0.5, 0.6, 0.8);
    const luma = (c) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
    const s = envShare({ hemiLuma: luma(hemi.color), hemi: 1.4, domeLuma: luma(dome) });
    hemi.userData.townSky = { hemi: s.hemi, env: { level: dome, intensity: s.env } };
    // (trimmed: the light as sunlight.js left it, a frame on; else as the town's mood has just set it)
    if (trimmed) hemi.intensity = s.hemi;
    K.lookFrom(house, { sky, sun, hemi, fog, renderer });
    return house.uniforms.uLookRef.value.clone();
  };

  it('measures the whole sky whether the light was set afresh or still holds its trimmed share', () => {
    const fresh = frame(nodes, { trimmed: false });
    const trimmed = frame(nodes, { trimmed: true });
    // (as bright: envShare keeps the sky's brightness whole; its tint is the dome's for the environment's part)
    const luma = (c) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
    expect(luma(trimmed)).toBeCloseTo(luma(fresh), 5);
    for (const k of ['r', 'g', 'b']) expect(Math.abs(trimmed[k] - fresh[k]) / fresh[k]).toBeLessThan(0.01);
  });

  it('measured the trimmed share alone before (the environment’s part left out): less light', () => {
    const sky = nodes.makeSky(10);
    const sun = new THREE.DirectionalLight(0xffe2b0, 2.6);
    const hemi = new THREE.HemisphereLight(0xcfe2ff, 0x6a7a3a, 1.4 * 0.35);
    const house = createHouse();
    nodes.lookFrom(house, { sky, sun, hemi, fog: new THREE.Fog(0, 1, 2), renderer: { toneMappingExposure: 1 } });
    const bare = house.uniforms.uLookRef.value.clone();
    const whole = frame(nodes, { trimmed: true });
    expect(whole.g).toBeGreaterThan(bare.g);
  });
});
