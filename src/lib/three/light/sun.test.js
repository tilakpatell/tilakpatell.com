import { describe, expect, it } from 'vitest';
import * as THREE from 'three/webgpu';
import { normalWorld } from 'three/tsl';
import { BLEND, CADENCE, REF_TEXEL, SHADOWS, ULTRA_SHADOW_FAR, biasFor, cadenceFor, cascadeDue, cascadesFor, castCascades, createSun, inCascade, otherView, readShadowRecord, splitsFor, sunTurned } from './sun';
import { sunDir } from './entry';
import { raysLight } from './post';
import hoth from './fixtures/hoth.ve.json';

describe('readShadowRecord', () => {
  it('reads the record’s view distances and its shadow sun, flat or nested', () => {
    const r = readShadowRecord(hoth.sunny);
    expect(r.viewDistance).toEqual({ low: 30, mid: 30, high: 30, ultra: 70 });
    expect(r.shadowSun).toEqual([284.42, 82.044]);
    expect(readShadowRecord({ record: { ShadowsComponentData: [{ SunShadowmapViewDistance: { Ultra: 50 } }] } }).viewDistance.ultra).toBe(50);
    expect(readShadowRecord({}).shadowSun).toBe(null);
  });
});

describe('cascadesFor', () => {
  it('four on ultra and high, two on mid and on low (a 512 map); the far from the record, ultra the site’s own', () => {
    const v = readShadowRecord(hoth.sunny).viewDistance;
    expect(cascadesFor('ultra', v)).toEqual({ n: 4, far: ULTRA_SHADOW_FAR, map: 2048 });
    expect(ULTRA_SHADOW_FAR).toBe(140);
    expect(cascadesFor('high', v)).toEqual({ n: 4, far: 30, map: 2048 });
    expect(cascadesFor('mid', v)).toEqual({ n: 2, far: 30, map: 1024 });
    // (fewer when asked, never more, the map kept)
    expect(cascadesFor('high', v, { cascades: 2 })).toEqual({ n: 2, far: 30, map: 2048 });
    expect(cascadesFor('mid', v, { cascades: 3 })).toEqual({ n: 2, far: 30, map: 1024 });
    expect(cascadesFor('low', v)).toEqual({ n: 2, far: 30, map: 512 });
    // (only the visitor's Off casts none)
    expect(cascadesFor('low', v, { shadows: 'off' })).toEqual({ n: 0, far: 0, map: 0 });
    // (no record: Hoth's)
    expect(cascadesFor('high').far).toBe(30);
  });
});

describe('splitsFor', () => {
  it('runs from near to far, rising, the practical split at lambda 0.5 (CSMShadowNode’s own)', () => {
    const s = splitsFor(0.1, 140, 4);
    expect(s).toHaveLength(5);
    expect(s[0]).toBe(0.1);
    expect(s[4]).toBe(140);
    for (let i = 1; i < s.length; i++) expect(s[i]).toBeGreaterThan(s[i - 1]);
    // pinned: the four cascades on ultra
    expect(s.map((x) => Number(x.toFixed(2)))).toEqual([0.1, 17.84, 36.9, 63.96, 140]);
  });
  it('lambda 0 is uniform, 1 logarithmic', () => {
    expect(splitsFor(1, 101, 2, 0)[1]).toBeCloseTo(51);
    expect(splitsFor(1, 100, 2, 1)[1]).toBeCloseTo(10);
  });
});

describe('biasFor', () => {
  it('scales the depth and the normal bias with the cascade’s texel', () => {
    const base = { bias: -0.0004, normalBias: 0.02 };
    expect(biasFor(REF_TEXEL, base)).toEqual(base);
    const far = biasFor(REF_TEXEL * 8, base);
    expect(far.bias).toBeCloseTo(-0.0032);
    expect(far.normalBias).toBeCloseTo(0.16);
    // (never under a quarter of the base, so the first cascade does not acne)
    expect(biasFor(REF_TEXEL / 100, base).normalBias).toBeCloseTo(0.005);
  });
});

const fakeBuilder = (camera) => ({ camera, renderer: { coordinateSystem: THREE.WebGPUCoordinateSystem, reversedDepthBuffer: false } });

describe('createSun', () => {
  it('a DirectionalLight casting through four cascades; it lights along the sun and casts along the shadow sun', async () => {
    const sun = await createSun(hoth.sunny, { tier: 'ultra' });
    expect(sun.light.isDirectionalLight).toBe(true);
    expect(sun.light.castShadow).toBe(true);
    const csm = sun.light.shadow.shadowNode;
    expect(csm.cascades).toBe(4);
    expect(csm.maxFar).toBe(ULTRA_SHADOW_FAR);
    // the light's direction is the light's rotation
    const light = sunDir(265.61, 32.943);
    const pos = sun.light.position.clone().sub(sun.light.target.position).normalize();
    expect(pos.y).toBeCloseTo(light[1], 4);
    expect(pos.x).toBeCloseTo(light[0], 4);
    // the shadow's is the shadow rotation
    const shadow = sunDir(284.42, 82.044);
    expect(sun.shadowDir.toArray().map((v) => Number(v.toFixed(4)))).toEqual(shadow.map((v) => Number(v.toFixed(4))));
    // the cascades' cameras look along the shadow sun
    const camera = new THREE.PerspectiveCamera(55, 16 / 9, 0.1, 1000);
    camera.updateMatrixWorld();
    const scene = new THREE.Scene();
    scene.add(sun.light, sun.light.target);
    csm._init(fakeBuilder(camera));
    csm.updateBefore();
    for (const lw of csm.lights) {
      const look = lw.position.clone().sub(lw.target.position).normalize();
      expect(look.y).toBeCloseTo(shadow[1], 4);
      expect(look.x).toBeCloseTo(shadow[0], 4);
    }
    // the colour stays the light's
    expect(sun.light.color.b).toBeCloseTo(0.91762);
    // a weather with another shadow sun turns the cascades
    sun.setShadowSun([0, 90]);
    expect(sun.shadowDir.y).toBeCloseTo(1);
    // a new projection refits the cascades
    let refits = 0;
    const fit = csm.updateFrustums.bind(csm);
    csm.updateFrustums = () => (refits++, fit());
    sun.update(camera);
    camera.aspect = 1;
    camera.updateProjectionMatrix();
    sun.update(camera);
    sun.update(camera);
    expect(refits).toBe(1);
    // (and the cascades' own class guarded: a node of theirs without its map is passed by)
    const node = csm._shadowNodes[0];
    const had = node.shadowMap;
    node.shadowMap = null;
    expect(() => node.updateBefore({ renderer: {}, camera, frameId: 1 })).not.toThrow();
    node.shadowMap = had;
    // the cascades' maps freed with the sun
    const freed = [];
    for (const n of csm._shadowNodes) n.dispose = () => freed.push(n);
    // (and not when three disposes the node for a material built while the
    // light casts no shadow: shaders built before still list the cascades)
    csm.dispose();
    expect(freed).toHaveLength(0);
    sun.dispose();
    expect(freed).toHaveLength(4);
  });
  it('the cascades’ biases from their texels, the near one least', async () => {
    const sun = await createSun(hoth.sunny, { tier: 'ultra' });
    const csm = sun.light.shadow.shadowNode;
    const camera = new THREE.PerspectiveCamera(55, 16 / 9, 0.1, 1000);
    new THREE.Scene().add(sun.light);
    csm._init(fakeBuilder(camera));
    const nb = csm.lights.map((l) => l.shadow.normalBias);
    for (let i = 1; i < nb.length; i++) expect(nb[i]).toBeGreaterThan(nb[i - 1]);
    const texel = (l) => (l.shadow.camera.right - l.shadow.camera.left) / l.shadow.mapSize.width;
    expect(csm.lights[3].shadow.normalBias).toBeCloseTo(biasFor(texel(csm.lights[3]), { bias: -0.0004, normalBias: 0.02 }).normalBias, 6);
    expect(BLEND).toBe(0.15);
    // CSMShadowNode's own breaks are splitsFor's
    const s = splitsFor(camera.near, ULTRA_SHADOW_FAR, 4);
    csm.breaks.forEach((b, i) => expect(b * ULTRA_SHADOW_FAR).toBeCloseTo(s[i + 1], 6));
    sun.dispose();
  });
  it('a record without a shadow sun casts along the light; mid two cascades; low two, its far one cached; rays when asked', async () => {
    const one = await createSun({ sky: { suns: [{ az: 90, el: 30 }] } }, { tier: 'mid' });
    expect(one.light.shadow.shadowNode.cascades).toBe(2);
    expect(one.shadowDir.y).toBeCloseTo(0.5);
    const low = await createSun({}, { tier: 'low' });
    expect(low.light.castShadow).toBe(true);
    expect(low.light.shadow.shadowNode.cascades).toBe(2);
    expect(low.light.shadow.mapSize.x).toBe(512);
    expect(low.cadence).toEqual({ near: 1, far: 4, split: 1 });
    expect(one.cadence).toBe(null);
    expect((await createSun({}, { tier: 'low', video: { shadows: 'off' } })).light.castShadow).toBe(false);
    // lane V's god rays never read the cascades (they have no single map): the rays helper or nothing
    expect(one.light.shadow.shadowNode.isCSMShadowNode).toBe(true);
    expect(raysLight(one)).toBe(null);
    const sun = await createSun({}, { tier: 'ultra', rays: true });
    expect(sun.rays.isDirectionalLight).toBe(true);
    expect(sun.rays.intensity).toBe(0);
    expect(raysLight(sun)).toBe(sun.rays);
    sun.update({ position: { x: 10, y: 2, z: -5 } });
    expect(sun.rays.target.position.x).toBe(10);
  });
});

describe('the cascades’ shadow node', () => {
  it('is made once and handed to every material, so their programs can be shared (a new cascades buffer each time gave Tatooine 369 programs for 379 materials)', async () => {
    const sun = await createSun(hoth.sunny, { tier: 'high' });
    const csm = sun.light.shadow.shadowNode;
    const camera = new THREE.PerspectiveCamera(55, 16 / 9, 0.1, 1000);
    camera.updateMatrixWorld();
    const first = csm.setup(fakeBuilder(camera));
    const again = csm.setup(fakeBuilder(camera));
    expect(first).toBeTruthy();
    expect(again).toBe(first);
  });

  it('reads the world normal ahead of its branches: three assigns normalWorld where a shader first reads it, and read first inside the cascades’ branch (their normal bias) it was never assigned for a point past the shadow’s far, whose sky light then read nothing (the line across the ground 30 m out on every surface, 2026-12-06)', async () => {
    const sun = await createSun(hoth.sunny, { tier: 'mid' });
    const camera = new THREE.PerspectiveCamera(55, 16 / 9, 0.1, 1000);
    camera.updateMatrixWorld();
    const made = sun.light.shadow.shadowNode.setup(fakeBuilder(camera));
    const reads = (node) => {
      let found = false;
      node.traverse((n) => {
        if (n === normalWorld) found = true;
      });
      return found;
    };
    // (an operator builds its first operand first: the read, then the branches)
    const sum = made.isVarNode ? made.node : made; // (TSL holds an operator's result in a variable)
    expect(sum.op).toBe('+');
    expect(reads(sum.aNode)).toBe(true);
    expect(sum.bNode).toBeTruthy(); // (the shadow, its branches in it)
  });
});

describe('castCascades', () => {
  it('the cascades on a light a world already has, its colour and strength its own', async () => {
    const light = new THREE.DirectionalLight(0xffeedd, 2.5);
    light.position.set(0, 10, 10);
    const c = await castCascades(light, hoth.sunny, { tier: 'high' });
    expect(light.castShadow).toBe(true);
    expect(light.shadow.shadowNode).toBe(c.csm);
    expect(c.csm.cascades).toBe(4);
    expect(light.intensity).toBe(2.5);
    expect(light.color.getHex()).toBe(0xffeedd);
    // (Hoth's record has a shadow sun: it holds against the light's own way)
    expect(c.locked).toBe(true);
    c.dispose();
    expect(light.shadow.shadowNode).toBe(null);
  });

  it('two on low, none with the shadows off; along the light where the record has no shadow sun, following it', async () => {
    const low = await castCascades(new THREE.DirectionalLight(), {}, { tier: 'low' });
    expect(low.csm.cascades).toBe(2);
    expect(low.csm.cadence).toEqual({ near: 1, far: 4, split: 1 });
    expect(await castCascades(new THREE.DirectionalLight(), {}, { tier: 'low', video: { shadows: 'off' } })).toBe(null);
    const light = new THREE.DirectionalLight();
    light.position.set(0, 1, 0);
    const c = await castCascades(light, {}, { tier: 'mid' });
    expect(c.csm.cascades).toBe(2);
    expect(c.shadowDir.y).toBeCloseTo(1);
    light.position.set(1, 0, 0);
    c.follow();
    expect(c.shadowDir.x).toBeCloseTo(1);
  });
});

describe('cascadesFor with the video settings (lane V1)', () => {
  it('the shadow quality sets the cascades and the map; the distance the far', () => {
    expect(cascadesFor('high', undefined, { shadows: 'low' })).toMatchObject({ n: 2, map: 1024 });
    expect(cascadesFor('mid', undefined, { shadows: 'ultra' })).toMatchObject({ n: 4, map: 4096 });
    expect(cascadesFor('ultra', undefined, { shadows: 'off' })).toEqual({ n: 0, far: 0, map: 0 });
    expect(cascadesFor('high', undefined, { shadowDistance: 100 }).far).toBe(100);
    expect(cascadesFor('high', undefined, { shadows: 'nonsense', shadowDistance: -3 })).toEqual(cascadesFor('high'));
    expect(Object.keys(SHADOWS)).toEqual(['off', 'least', 'low', 'medium', 'high', 'ultra']);
    expect(cascadesFor('high', undefined, { shadows: 'least' })).toMatchObject({ n: 2, map: 512 });
  });
});

describe('the cascades’ cadence (lane N3)', () => {
  const cadence = { near: 1, far: 4, split: 2 };
  it('cascadeDue: the near two every frame; each far one every fourth (staggered); a caster in, at once', () => {
    const table = [];
    for (let f = 0; f < 8; f++) table.push([0, 1, 2, 3].map((i) => (cascadeDue(i, f, cadence, false) ? 1 : 0)).join(''));
    expect(table).toEqual(['1100', '1101', '1110', '1100', '1100', '1101', '1110', '1100']);
    expect(cascadeDue(2, 1, cadence, true)).toBe(true);
    expect(cascadeDue(3, 0, cadence, true)).toBe(true);
    // (no cadence: every cascade every frame, as before)
    expect([0, 1, 2, 3].every((i) => cascadeDue(i, 5, null, false))).toBe(true);
  });
  it('cadenceFor: the near half of the cascades every frame, the rest every fourth (two on mid: one each)', () => {
    expect(cadenceFor(4)).toEqual({ near: 1, far: 4, split: 2 });
    expect(cadenceFor(2)).toEqual({ near: 1, far: 4, split: 1 });
    expect(cadenceFor(0)).toBe(null);
    expect(CADENCE).toEqual({ near: 1, far: 4 });
  });
  it('inCascade: a body’s bounds against a cascade’s box (its centre, axes, half side, depth range), with its radius', () => {
    const axes = { right: [1, 0, 0], up: [0, 0, -1], forward: [0, -1, 0] };
    const box = { half: 10, near: 0, far: 100 };
    expect(inCascade([0, -50, 0], 1, [0, 0, 0], axes, box)).toBe(true);
    expect(inCascade([10.5, -50, 0], 1, [0, 0, 0], axes, box)).toBe(true);
    expect(inCascade([12, -50, 0], 1, [0, 0, 0], axes, box)).toBe(false);
    expect(inCascade([0, 5, 0], 1, [0, 0, 0], axes, box)).toBe(false);
    expect(inCascade([0, -50, 30], 1, [0, 0, 20], axes, box)).toBe(true);
  });
  it('sunTurned: the rounding of a direction rebuilt from far-off positions is not a turn; a weather’s is', () => {
    const was = new THREE.Vector3(0.3, 0.8, -0.52).normalize();
    let rounded = 0;
    for (let at = 12.5; at < 4000; at += 97.25) {
      const target = new THREE.Vector3(at, 2.5, -0.7 * at);
      const now = target.clone().addScaledVector(was, 300).sub(target).normalize();
      if (!now.equals(was)) rounded++;
      expect(sunTurned(was, now)).toBe(false);
    }
    // (the rounding is there: an exact test called most of these a turn)
    expect(rounded).toBeGreaterThan(10);
    expect(sunTurned(was, was.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), 0.001))).toBe(true);
  });
  it('otherView: a pass through a camera on other layers (a lake’s mirror) is not the cascades’ view; the view itself, or a second camera on its layers, is', () => {
    const view = new THREE.PerspectiveCamera();
    const mirror = new THREE.PerspectiveCamera();
    mirror.layers.set(2);
    expect(otherView(view, mirror)).toBe(true);
    expect(otherView(view, view)).toBe(false);
    expect(otherView(view, new THREE.PerspectiveCamera())).toBe(false);
    expect(otherView(null, mirror)).toBe(false);
    expect(otherView(view, null)).toBe(false);
  });

  it('a mirror’s pass draws no cascade and counts no frame of the cadence', async () => {
    const sun = await createSun(hoth, { tier: 'high', cadence: true });
    const view = new THREE.PerspectiveCamera();
    const mirror = new THREE.PerspectiveCamera();
    mirror.layers.set(2);
    const csm = sun.csm;
    csm.camera = view;
    csm.lights = [0, 1, 2, 3].map(() => ({ shadow: { autoUpdate: true, needsUpdate: true } }));
    csm.updateBefore({ camera: mirror });
    expect(csm.lights.every((lw) => lw.shadow.autoUpdate === false && lw.shadow.needsUpdate === false)).toBe(true);
    expect(csm._frame).toBe(0);
    expect(csm.draws).toEqual([]);
    // (the stand-in lights taken out before three lets go of its own)
    csm.lights = [];
    sun.dispose();
  });

  it('a followed sun keeps its direction through rounding, so a cached cascade stays cached', async () => {
    const light = new THREE.DirectionalLight();
    light.position.set(0, 300, 0);
    const c = await castCascades(light, {}, { tier: 'mid', cadence: true });
    const before = c.shadowDir.clone();
    light.target.position.set(1234.5, 0, -987.25);
    light.position.copy(light.target.position).add(new THREE.Vector3(0, 300, 0));
    c.follow();
    expect(c.shadowDir.equals(before)).toBe(true);
    light.position.copy(light.target.position).add(new THREE.Vector3(30, 300, 0));
    c.follow();
    expect(c.shadowDir.x).toBeGreaterThan(0.09);
    c.dispose();
  });
  it('a sun on a cadence can track a body and says each cascade’s draws', async () => {
    const sun = await createSun(hoth.sunny, { tier: 'ultra', cadence: true });
    expect(sun.cadence).toEqual({ near: 1, far: 4, split: 2 });
    const figure = new THREE.Mesh(new THREE.SphereGeometry(0.5), new THREE.MeshBasicMaterial());
    sun.track(figure);
    expect(sun.csm.tracked.has(figure)).toBe(true);
    sun.untrack(figure);
    expect(sun.csm.tracked.has(figure)).toBe(false);
    // (nothing drawn before the first frame)
    expect(sun.csm.draws).toEqual([]);
    sun.dispose();
    // (no cadence asked: none, every cascade every frame)
    const plain = await createSun(hoth.sunny, { tier: 'ultra' });
    expect(plain.cadence).toBe(null);
    plain.track(figure);
    plain.dispose();
  });
});
