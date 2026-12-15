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
const { createFlightSun } = await import('./flightSun');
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
const view = (plan = null) => {
  const scene = new THREE.Scene();
  const hemi = new THREE.HemisphereLight('#9ab', '#654', 1.2);
  // (where there is a plan the scene makes the sun of two squares, ./flightSun.js; with none, a directional light)
  const sun = plan ? createFlightSun('#fff', 3, { size: plan.size }) : new THREE.DirectionalLight('#fff', 3);
  sun.position.set(0.3, 0.8, -0.5).multiplyScalar(1000);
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
      const v = view(shadowPlan(row));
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

  it('casts the sun’s shadow on every level: two squares of the row’s map that follow the lens, as soft at the edge and reaching as far on each', () => {
    const edges = [];
    for (const tier of ['low', 'mid', 'high', 'ultra']) {
      const plan = shadowPlan(BUDGETS[tier]);
      const v = view(plan);
      v.scene.add(v.sun, v.ship);
      v.scene.updateMatrixWorld(true);
      const light = createFlightLight({ renderer: renderer(), view: v, plan, tier });
      expect(light.on).toBe(true);
      expect(v.sun.castShadow).toBe(true);
      expect(v.sun.shadow.mapSize.x).toBe(BUDGETS[tier].shadowMap);
      light.pin(true);
      light.follow({ yaw: 0, y: 2 }, 1 / 60, 0);
      // (the shadow pass, as three runs it: the squares set round what the lens sees)
      const lens = new THREE.PerspectiveCamera(62, 16 / 9, 0.1, 30000);
      lens.position.set(300, 4, -40);
      lens.lookAt(310, 2, -60);
      lens.updateMatrixWorld(true);
      v.sun.shadow.updateMatrices(v.sun, lens);
      const { squares, taps, penumbra, reach } = light.info();
      expect(taps).toBe(TAPS[plan.size]);
      expect(penumbra).toBe(PENUMBRA);
      expect(reach).toBe(CASCADE.far);
      expect(squares.map((q) => q.end)).toEqual([CASCADE.split, CASCADE.far]);
      edges.push(squares[0].edge);
      for (let i = 0; i < 2; i++) {
        const cam = v.sun.shadow.getCamera(i);
        const q = squares[i];
        // (looking down the sun's ray)
        const way = cam.getWorldDirection(new THREE.Vector3());
        expect(way.dot(v.sunDir.clone().normalize())).toBeCloseTo(-1, 6);
        // (the square's middle within a texel of the sphere round its slice of the view, across the light)
        const mid = lens.position.clone().addScaledVector(lens.getWorldDirection(new THREE.Vector3()), q.radius ? cascadesMid(lens, i, v.sun) : 0);
        const off = cam.position.clone().sub(mid);
        const across = off.sub(way.clone().multiplyScalar(off.dot(way)));
        expect(across.length()).toBeLessThan(q.texel * 1.5);
        expect(cam.right).toBeCloseTo(q.radius, 6);
        // (and a point at the far end of its band is inside its frame)
        const p = lens.position.clone().addScaledVector(lens.getWorldDirection(new THREE.Vector3()), q.end).project(cam);
        expect(Math.max(Math.abs(p.x), Math.abs(p.y))).toBeLessThan(1);
        expect(p.z).toBeGreaterThan(-1);
        expect(p.z).toBeLessThan(1);
      }
      // (the lens moved a hair: the squares move by whole texels or not at all, so an edge stands still)
      const before = v.sun.shadow.getCamera(0).position.clone();
      lens.position.x += squares[0].texel * 0.2;
      lens.updateMatrixWorld(true);
      v.sun.shadow.updateMatrices(v.sun, lens);
      const moved = v.sun.shadow.getCamera(0).position.clone().sub(before);
      const way = v.sun.shadow.getCamera(0).getWorldDirection(new THREE.Vector3());
      const slid = moved.sub(way.clone().multiplyScalar(moved.dot(way))).length() / squares[0].texel;
      expect(Math.abs(slid - Math.round(slid))).toBeLessThan(1e-3);
      // (from high up the far square reaches further, the near one where it was)
      light.follow({ yaw: 0, y: 400 }, 1 / 60, 0);
      v.sun.shadow.updateMatrices(v.sun, lens);
      expect(light.info().reach).toBe(Math.ceil(reachOf(400) / 20) * 20);
      expect(light.info().squares[0].end).toBe(CASCADE.split);
      light.dispose();
    }
    // (the same soft edge near the lens on every level)
    for (const e of edges) expect(e).toBeCloseTo(PENUMBRA, 6);
  });

  it('sheds the map at the level’s own beat: a Low frame of 35 ms keeps it, a High one does not', () => {
    const run = (tier) => {
      const v = view(shadowPlan(BUDGETS[tier]));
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

