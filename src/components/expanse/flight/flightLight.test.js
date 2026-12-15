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

  it('casts no shadow where the level has no plan for one, and says so', () => {
    const v = view();
    const light = createFlightLight({ renderer: renderer(), view: v, plan: null, tier: 'low' });
    expect(light.on).toBe(false);
    expect(v.sun.castShadow).toBe(false);
    expect(light.info()).toMatchObject({ shadows: false, env: true, size: SKY.low.size });
    light.dispose();
  });
});
