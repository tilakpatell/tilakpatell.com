import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { BUDGETS } from '../../../lib/device';
import { EXPOSURE } from '../../../lib/three/pictureRules';
import { LENGTH } from '../shipModels';
import { DOCK, EXTERIOR, frameShadow, stageLighting } from './shipStage';

// (the picture bakes the sky through a real renderer: here a stand-in that keeps what it is handed)
const joined = vi.hoisted(() => []);
vi.mock('../../../lib/three/picture', async (load) => {
  const real = await load();
  const { EXPOSURE: exposure } = await import('../../../lib/three/pictureRules');
  return {
    ...real,
    joinPicture: (opts) => {
      const p = { opts, sets: [], follows: [], disposed: false };
      joined.push(p);
      opts.renderer.toneMapping = THREE.CustomToneMapping;
      opts.renderer.toneMappingExposure = exposure;
      return {
        set: (s) => p.sets.push(s),
        follow: (focus, o) => p.follows.push(o),
        adopt: () => 0,
        dispose: () => {
          p.disposed = true;
        },
      };
    },
  };
});

function preview(chart = false) {
  const scene = new THREE.Scene();
  const renderer = { toneMapping: THREE.NoToneMapping, toneMappingExposure: 1, shadowMap: { enabled: false, autoUpdate: true, type: THREE.PCFShadowMap } };
  const stage = stageLighting(scene, renderer, { chart });
  const lights = () => scene.children.filter((o) => o.isLight);
  return { scene, renderer, stage, lights };
}
const dir = (a) => new THREE.Vector3(...a).normalize();

describe('the ship stage on the one picture', () => {
  it('lights the ship by one key and the sky: no hemisphere, fill, rim or bounce, the film at the one exposure', () => {
    const { renderer, lights } = preview();
    expect(lights()).toHaveLength(1);
    expect(lights()[0].isDirectionalLight).toBe(true);
    expect(renderer.toneMapping).toBe(THREE.CustomToneMapping);
    expect(renderer.toneMappingExposure).toBeCloseTo(EXPOSURE, 6);
  });

  it('gives the picture its sky as a painted dome, the dock’s key and floor, and frames the key’s shadow itself', () => {
    const { scene } = preview();
    const p = joined.at(-1);
    const key = scene.children.find((o) => o.isLight);
    expect(p.opts.sun).toBe(key);
    expect(p.opts.shadows).toBe(false);
    expect(p.opts.dome.drawn).toBe('picture');
    expect(p.opts.dome.material.isShaderMaterial).toBe(true);
    expect(p.sets.at(-1).sunDir.toArray().map((v) => +v.toFixed(6))).toEqual(dir(DOCK.key).toArray().map((v) => +v.toFixed(6)));
    expect(p.sets.at(-1).ground).toBe(DOCK.ground);
    expect(p.follows.at(-1)).toMatchObject({ force: true });
  });

  it('turns the key and the sky to the Falcon’s exterior and back to the dock', () => {
    const { scene, stage, renderer } = preview();
    const key = scene.children.find((o) => o.isLight);
    stage.show('falcon', null, BUDGETS.ultra);
    expect(stage.falcon).toBe(true);
    expect(joined.at(-1).sets.at(-1).ground).toBe(EXTERIOR.ground);
    expect(joined.at(-1).sets.at(-1).sunDir.y).toBeCloseTo(dir(EXTERIOR.key).y, 9);
    expect(key.shadow.mapSize.x).toBe(4096);
    expect(key.shadow.normalBias).toBeCloseTo((LENGTH / 14.47) * 0.006, 7);
    // (the hull fixed, its depth map drawn once, when the model replaces the stand-in)
    expect(renderer.shadowMap).toMatchObject({ enabled: false, autoUpdate: false });
    const hull = new THREE.Mesh();
    stage.mounted(hull);
    expect(hull.castShadow && hull.receiveShadow).toBe(true);
    expect(renderer.shadowMap).toMatchObject({ enabled: true, needsUpdate: true, type: THREE.PCFShadowMap });
    stage.show('falcon', { hull: 'dart' }, BUDGETS.high);
    expect(stage.falcon).toBe(false);
    // (in the dock the ship turns, and its shadow with it)
    expect(renderer.shadowMap).toMatchObject({ enabled: true, autoUpdate: true });
  });

  it('casts the stand-in shown in the dock', () => {
    const { stage } = preview();
    const root = new THREE.Group().add(new THREE.Mesh());
    stage.show('xwing', null, BUDGETS.high, root);
    expect(root.children[0].castShadow).toBe(true);
  });

  it('budgets the shadow for each canvas, and keeps it on Low at Low’s map', () => {
    const { scene, renderer, stage } = preview(true);
    const key = scene.children.find((o) => o.isLight);
    stage.show('falcon', null, BUDGETS.high);
    expect(key.shadow.mapSize.x).toBe(512);
    expect(key.shadow.bias).toBeCloseTo(-0.00009 * 8, 7);
    stage.show('falcon', null, BUDGETS.low);
    expect(key.castShadow).toBe(true);
    // (a row that says none is still obeyed: a visitor's own setting)
    stage.show('xwing', null, { ...BUDGETS.low, shadows: false });
    expect(key.castShadow).toBe(false);
    expect(renderer.shadowMap.enabled).toBe(false);
  });

  it('gives the picture back as it goes', () => {
    const { scene, renderer, stage, lights } = preview();
    stage.show('falcon', null, BUDGETS.mid);
    stage.dispose();
    expect(joined.at(-1).disposed).toBe(true);
    expect(lights()).toHaveLength(0);
    expect(renderer.shadowMap).toMatchObject({ enabled: false, autoUpdate: true });
    expect(scene.children.some((o) => o.isLight)).toBe(false);
  });
});

describe('the key’s shadow, framed round a ship', () => {
  it('holds the ship in its square and its depth either side of the ship along the key’s ray', () => {
    const key = new THREE.DirectionalLight();
    frameShadow(key, BUDGETS.high, false, 0.3);
    const cam = key.shadow.camera;
    expect([cam.left, cam.right, cam.top, cam.bottom]).toEqual([-0.3, 0.3, 0.3, -0.3]);
    expect(cam.far - cam.near).toBeCloseTo(1.2, 9);
    expect(key.shadow.mapSize.x).toBe(2048);
  });

  it('keeps the dock’s and the exterior’s keys above the ship', () => {
    expect(dir(DOCK.key).y).toBeGreaterThan(0.5);
    // (the Falcon's at 35°, on its exterior's bearing)
    expect(Math.asin(dir(EXTERIOR.key).y) * (180 / Math.PI)).toBeCloseTo(35, 0);
  });
});
