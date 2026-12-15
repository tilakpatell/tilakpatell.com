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

describe('the flight’s light', () => {
  it('bakes the sky as the scene’s light on every level, with the sun’s shadows or without them', () => {
    for (const tier of ['low', 'mid', 'high', 'ultra']) {
      baked.length = 0;
      const v = view();
      const row = tier === 'ultra' ? BUDGETS.ultra : BUDGETS[tier];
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
    const ray = v.sun.position.clone().sub(v.sun.target.position).normalize();
    expect(ray.distanceTo(v.sunDir)).toBeLessThan(1e-8);
    light.dispose();
  });

  it.each(['flight-ship', 'flight-carrier'])('fits the whole %s into the sunlight, narrowing again when the pilot flies away', (name) => {
    const v = view();
    const plan = shadowPlan(BUDGETS.high);
    const light = createFlightLight({ renderer: renderer(), view: v, plan, tier: 'high' });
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
    v.sun.shadow.updateMatrices(v.sun);
    expect(hull.castShadow && hull.receiveShadow).toBe(true);
    for (const x of [-485, 485]) for (const y of [-160, 160]) for (const z of [-800, 800]) {
      const p = new THREE.Vector3(x, y, z).applyMatrix4(hull.matrixWorld).project(v.sun.shadow.camera);
      expect(Math.max(Math.abs(p.x), Math.abs(p.y), Math.abs(p.z))).toBeLessThan(1);
    }
    if (root === v.ship) {
      hull.removeFromParent();
      light.cast(root);
    } else v.ship.position.x = 4000;
    light.follow({ yaw: 0, y: 400 }, 1 / 60, 0);
    expect(v.sun.shadow.camera.right).toBe(plan.span);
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
});
