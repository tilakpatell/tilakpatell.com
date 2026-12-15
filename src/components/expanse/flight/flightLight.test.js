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

  it('casts the sun’s shadow on every level, the row’s map round the ship, and round the walker on foot', () => {
    for (const tier of ['low', 'mid', 'high', 'ultra']) {
      const v = view();
      v.scene.add(v.ship);
      const plan = shadowPlan(BUDGETS[tier]);
      const light = createFlightLight({ renderer: renderer(), view: v, plan, tier });
      expect(light.on).toBe(true);
      expect(v.sun.castShadow).toBe(true);
      expect(v.sun.shadow.mapSize.x).toBe(BUDGETS[tier].shadowMap);
      light.pin(true);
      // (flying: the square a little ahead of the ship)
      v.ship.position.set(0, 50, 0);
      light.follow({ yaw: 0, y: 50 }, 1 / 60, 0);
      const flying = v.sun.target.position.clone();
      // (on foot: the square round the walker, wherever the ship is)
      const walker = new THREE.Group();
      walker.position.set(300, 2, -40);
      v.scene.add(walker);
      light.follow({ yaw: 0, y: 50 }, 1 / 60, 0, walker);
      const onFoot = v.sun.target.position;
      expect(onFoot.distanceTo(flying)).toBeGreaterThan(250);
      // (the target is the walker's place, snapped to a whole texel across the light's own frame)
      const texel = (2 * plan.span) / plan.size;
      const off = onFoot.clone().sub(walker.position);
      const key = v.sunDir.clone().normalize();
      expect(off.clone().sub(key.clone().multiplyScalar(off.dot(key))).length()).toBeLessThan(texel);
      // (a hidden walker, back in the ship: round the ship again)
      walker.visible = false;
      light.follow({ yaw: 0, y: 50 }, 1 / 60, 0, walker);
      expect(v.sun.target.position.distanceTo(flying)).toBeLessThan(texel);
      light.dispose();
    }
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

