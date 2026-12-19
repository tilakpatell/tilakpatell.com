import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';

// (the sky's cube is drawn by the chip: here, a stand-in that says when it was asked)
const baked = [];
vi.mock('../../../lib/three/skyEnv', () => ({
  createSkyEnv: (renderer, opts) => {
    const env = { opts, disposed: false };
    baked.push(env);
    return {
      due: () => true,
      bake: () => Object.assign(new THREE.Texture(), { name: 'sky-cube' }),
      dispose: () => (env.disposed = true),
    };
  },
}));

const { createFlightLight } = await import('./flightLight');
const { CASCADE, PENUMBRA, TAPS, reachOf } = await import('./sunShadowRules');
const { SKY, shadowPlan } = await import('./lightRules');
const { BUDGETS } = await import('../../../lib/device');

// (the measure of the dome reads a grey sky back)
const renderer = () => ({
  getRenderTarget: () => null,
  setRenderTarget: () => {},
  render: () => {},
  readRenderTargetPixels: (t, x, y, w, h, px) => px.fill(128),
  shadowMap: {},
});
const view = () => {
  const scene = new THREE.Scene();
  const hemi = new THREE.HemisphereLight('#9ab', '#654', 1.2);
  const sun = new THREE.DirectionalLight('#fff', 3);
  const envSky = new THREE.ShaderMaterial({ uniforms: { uLow: { value: new THREE.Color('#9bd') }, uHigh: { value: new THREE.Color('#47a') } } });
  return { scene, hemi, sun, envSky, sunDir: new THREE.Vector3(0.3, 0.8, -0.5), ship: new THREE.Object3D() };
};

// (how far ahead of the lens the middle of a square's sphere stands: the rules')
const cascadesMid = (lens, i, sun) => sun.shadow.squares()[i].centre;

describe('the flight’s light', () => {
  it('bakes the sky as the scene’s light on every level, with the sun’s shadows or without them', () => {
    for (const tier of ['low', 'mid', 'high', 'ultra']) {
      baked.length = 0;
      const row = tier === 'ultra' ? BUDGETS.ultra : BUDGETS[tier];
      const v = view();
      const light = createFlightLight({ renderer: renderer(), view: v, plan: shadowPlan(row), tier });
      expect(v.scene.environment?.name).toBe('sky-cube');
      expect(light.info().env).toBe(true);
      expect(baked[0].opts.size).toBe(SKY[tier].size);
      expect(baked[0].opts.minMs).toBe(SKY[tier].minMs);
      // (the sky's light taken out of the hemisphere's, not added to it)
      expect(v.hemi.intensity).toBeLessThan(1.2);
      light.follow({ yaw: 0, y: 100 }, 1.5, 0);
      // (the hour's sky light, as ./scene.js's relook sets it before it asks the light to follow)
      v.hemi.intensity = 1.2;
      light.relight();
      expect(v.hemi.intensity).toBeLessThan(1.2);
      light.dispose();
      expect(v.scene.environment).toBe(null);
      expect(v.hemi.intensity).toBeCloseTo(1.2, 6);
      expect(baked[0].disposed).toBe(true);
    }
  });

  it('follows the live Astra sun between changes of the local sky', () => {
    const v = view();
    const light = createFlightLight({ renderer: renderer(), view: v, plan: shadowPlan(BUDGETS.high), tier: 'high' });
    expect(light.on).toBe(true);
    v.sunDir.set(-0.8, 0.3, 0.4).normalize();
    light.follow({ yaw: 0, y: 100 }, 1 / 60, 0);
    // (the light that casts stands toward the sun from the origin: three's SunLight shines from its place)
    const ray = v.scene.getObjectByName('flight-shadow-sun').position.clone().normalize();
    expect(ray.distanceTo(v.sunDir)).toBeLessThan(1e-8);
    light.dispose();
  });

  it.each(['flight-ship', 'flight-carrier'])('fits the whole %s into the sunlight, narrowing again when the pilot flies away', (name) => {
    const v = view();
    const plan = shadowPlan(BUDGETS.high);
    const light = createFlightLight({ renderer: renderer(), view: v, plan, tier: 'high' });
    const caster = v.scene.getObjectByName('flight-shadow-sun');
    const hull = new THREE.Mesh(new THREE.BoxGeometry(970, 320, 1600), new THREE.MeshStandardMaterial());
    const root = name === 'flight-ship' ? v.ship : new THREE.Group();
    root.name = name;
    root.position.set(50, 400, 200);
    hull.position.y = 160;
    root.add(hull);
    v.scene.add(root, v.sun, v.sun.target);
    light.cast(root);
    root.rotation.y = 0.8;
    light.follow({ yaw: 0, y: 400 }, 1 / 60, 0);
    v.scene.updateMatrixWorld(true);
    expect(hull.castShadow && hull.receiveShadow).toBe(true);
    // (the far square reaches past the whole hull from a lens that chases it: every corner is in its frame)
    expect(caster.shadow.reach).toBeGreaterThan(1600);
    const lens = new THREE.PerspectiveCamera(62, 16 / 9, 1, 30000);
    lens.position.set(50, 420, 1100);
    lens.lookAt(50, 500, 200);
    lens.updateMatrixWorld(true);
    caster.shadow.updateMatrices(caster, lens);
    for (const x of [-485, 485]) for (const y of [-160, 160]) for (const z of [-800, 800]) {
      const p = new THREE.Vector3(x, y, z).applyMatrix4(hull.matrixWorld).project(caster.shadow.getCamera(1));
      expect(Math.max(Math.abs(p.x), Math.abs(p.y), Math.abs(p.z))).toBeLessThan(1);
    }
    if (root === v.ship) {
      hull.removeFromParent();
      light.cast(root);
    } else v.ship.position.x = 4000;
    light.follow({ yaw: 0, y: 0 }, 1 / 60, 0);
    expect(caster.shadow.reach).toBe(plan.far);
    light.dispose();
  });

  it('falls back to the hemisphere if a later sky cannot be measured, then recovers', () => {
    const v = view();
    const gl = renderer();
    const read = gl.readRenderTargetPixels;
    const light = createFlightLight({ renderer: gl, view: v, plan: null, tier: 'low' });
    expect(v.scene.environment).toBeTruthy();
    gl.readRenderTargetPixels = () => {};
    light.follow({}, 1, 0);
    expect(v.scene.environment).toBeNull();
    expect(v.hemi.intensity).toBeCloseTo(1.2);
    expect(light.info().env).toBe(false);
    gl.readRenderTargetPixels = read;
    light.follow({}, 1, 0);
    expect(v.scene.environment).toBeTruthy();
    expect(v.hemi.intensity).toBeLessThan(1.2);
    light.dispose();
  });

  it('casts no shadow where the level has no plan for one, and says so', () => {
    const v = view();
    const light = createFlightLight({ renderer: renderer(), view: v, plan: null, tier: 'low' });
    expect(light.on).toBe(false);
    expect(v.sun.castShadow).toBe(false);
    expect(light.info()).toMatchObject({ shadows: false, env: true, size: SKY.low.size });
    light.dispose();
  });

  it('casts the sun’s shadow on every level: two squares of the row’s map that follow the lens, as soft at the edge and reaching as far on each', () => {
    const edges = [];
    for (const tier of ['low', 'mid', 'high', 'ultra']) {
      const plan = shadowPlan(BUDGETS[tier]);
      const v = view();
      v.scene.add(v.sun, v.ship);
      const light = createFlightLight({ renderer: renderer(), view: v, plan, tier });
      expect(light.on).toBe(true);
      // (the sun stays the light every part reads; a black light beside it casts, and lights nothing)
      expect(v.sun.isDirectionalLight).toBe(true);
      expect(v.sun.castShadow).toBe(false);
      const caster = v.scene.getObjectByName('flight-shadow-sun');
      expect(caster.castShadow).toBe(true);
      expect(caster.intensity).toBe(0);
      expect(caster.shadow.mapSize.x).toBe(BUDGETS[tier].shadowMap);
      light.pin(true);
      light.follow({ yaw: 0, y: 2 }, 1 / 60, 0);
      v.scene.updateMatrixWorld(true);
      // (the shadow pass, as three runs it: the squares set round what the lens sees)
      const lens = new THREE.PerspectiveCamera(62, 16 / 9, 0.1, 30000);
      lens.position.set(300, 4, -40);
      lens.lookAt(310, 2, -60);
      lens.updateMatrixWorld(true);
      caster.shadow.updateMatrices(caster, lens);
      const { squares, taps, penumbra, reach } = light.info();
      expect(taps).toBe(TAPS[plan.size]);
      expect(penumbra).toBe(PENUMBRA);
      expect(reach).toBe(CASCADE.far);
      expect(squares.map((q) => q.end)).toEqual([CASCADE.split, CASCADE.far]);
      edges.push(squares[0].edge);
      for (let i = 0; i < 2; i++) {
        const cam = caster.shadow.getCamera(i);
        const q = squares[i];
        // (looking down the sun's ray)
        const way = cam.getWorldDirection(new THREE.Vector3());
        expect(way.dot(v.sunDir.clone().normalize())).toBeCloseTo(-1, 6);
        // (the square's middle within a texel of the sphere round its slice of the view, across the light)
        const mid = lens.position.clone().addScaledVector(lens.getWorldDirection(new THREE.Vector3()), q.radius ? cascadesMid(lens, i, caster) : 0);
        const off = cam.position.clone().sub(mid);
        const across = off.sub(way.clone().multiplyScalar(off.dot(way)));
        expect(across.length()).toBeLessThan(q.texel * 1.5);
        expect(cam.right - cam.left).toBeCloseTo(2 * q.radius, 6);
        expect(cam.top - cam.bottom).toBeCloseTo(2 * q.radius, 6);
        const origin = new THREE.Vector3().applyMatrix4(cam.matrixWorldInverse);
        for (const offset of [cam.left - origin.x, cam.bottom - origin.y]) {
          const texels = offset / q.texel;
          expect(texels).toBeCloseTo(Math.round(texels), 6);
        }
        // (and a point at the far end of its band is inside its frame)
        const p = lens.position.clone().addScaledVector(lens.getWorldDirection(new THREE.Vector3()), q.end).project(cam);
        expect(Math.max(Math.abs(p.x), Math.abs(p.y))).toBeLessThan(1);
        expect(p.z).toBeGreaterThan(-1);
        expect(p.z).toBeLessThan(1);
      }
      // (the lens moved a hair: the squares move by whole texels or not at all, so an edge stands still)
      const nearCam = caster.shadow.getCamera(0);
      const before = new THREE.Vector3(nearCam.left, nearCam.bottom, 0).applyMatrix4(nearCam.matrixWorld);
      lens.position.x += squares[0].texel * 0.2;
      lens.updateMatrixWorld(true);
      caster.shadow.updateMatrices(caster, lens);
      const oldCorner = before.applyMatrix4(nearCam.matrixWorldInverse);
      for (const offset of [nearCam.left - oldCorner.x, nearCam.bottom - oldCorner.y]) {
        const texels = offset / squares[0].texel;
        expect(texels).toBeCloseTo(Math.round(texels), 6);
      }
      // (from high up the far square reaches further, the near one where it was)
      light.follow({ yaw: 0, y: 400 }, 1 / 60, 0);
      caster.shadow.updateMatrices(caster, lens);
      expect(light.info().reach).toBe(Math.ceil(reachOf(400) / 20) * 20);
      expect(light.info().squares[0].end).toBe(CASCADE.split);
      light.dispose();
      expect(v.scene.getObjectByName('flight-shadow-sun')).toBe(undefined);
    }
    // (the same soft edge near the lens on every level)
    for (const e of edges) expect(e).toBeCloseTo(PENUMBRA, 6);
  });

  it('sheds the map at the level’s own beat: a Low frame of 35 ms keeps it, a High one does not', () => {
    const run = (tier) => {
      const v = view();
      const shadowMap = {};
      const light = createFlightLight({ renderer: { ...renderer(), shadowMap, clear() {} }, view: v, plan: shadowPlan(BUDGETS[tier]), tier });
      for (let i = 0; i < 600; i++) light.follow({ yaw: 0, y: 50 }, 0.035, 0);
      const kept = shadowMap.autoUpdate;
      light.dispose();
      return kept;
    };
    expect(run('low')).toBe(true);
    expect(run('high')).toBe(false);
  });
});

