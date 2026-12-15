import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { BUDGETS } from '../../../lib/device';
import { EXPOSURE, keyOffsets, shadowPlan } from '../../../lib/three/pictureRules';
import { LENGTH } from '../shipModels';
import { DOCK, EXTERIOR, HULL_OFFSET, SPAN, stageLighting } from './shipStage';

// (the picture bakes the sky through a real renderer: here a stand-in that keeps what it is handed, its
// key the picture's own, pictureKey.js, so the shadow is the one a world casts)
const joined = vi.hoisted(() => []);
vi.mock('../../../lib/three/picture', async (load) => {
  const real = await load();
  const { EXPOSURE: exposure, shadowPlan: plan } = await import('../../../lib/three/pictureRules');
  const { createKey } = await import('../../../lib/three/pictureKey');
  return {
    ...real,
    joinPicture: (opts) => {
      const key = opts.sun && opts.shadows !== false ? createKey(opts.renderer, opts.sun, plan(opts.tier, opts.span), opts.keyOffset) : null;
      const p = { opts, key, sets: [], follows: [], disposed: false };
      joined.push(p);
      opts.renderer.toneMapping = THREE.CustomToneMapping;
      opts.renderer.toneMappingExposure = exposure;
      let dir = new THREE.Vector3(0, 1, 0);
      return {
        set: (s) => {
          p.sets.push(s);
          if (s.sunDir) dir = s.sunDir.clone().normalize();
        },
        follow: (focus, o) => {
          p.follows.push({ focus, ...o });
          if (key && focus) key.follow(focus, dir, true);
        },
        adopt: () => 0,
        dispose: () => {
          key?.dispose();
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
  const key = lights()[0];
  return { scene, renderer, stage, lights, key };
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

  it('gives the picture its sky as a painted dome, the dock’s key and floor, and the ship’s square for the key’s shadow', () => {
    const { key } = preview();
    const p = joined.at(-1);
    expect(p.opts.sun).toBe(key);
    expect(p.opts.span).toBe(SPAN.dock);
    expect(p.opts.dome.drawn).toBe('picture');
    expect(p.opts.dome.material.isShaderMaterial).toBe(true);
    expect(p.sets.at(-1).sunDir.toArray().map((v) => +v.toFixed(6))).toEqual(dir(DOCK.key).toArray().map((v) => +v.toFixed(6)));
    expect(p.sets.at(-1).ground).toBe(DOCK.ground);
    // (the square put round the ship, where it stands)
    expect(p.follows.at(-1)).toMatchObject({ force: true });
    expect(p.follows.at(-1).focus.length()).toBe(0);
  });

  it('casts the picture’s own shadow round the ship, its offsets in texels of that square', () => {
    const { key, stage } = preview();
    stage.show('xwing', BUDGETS.high);
    const plan = shadowPlan('high', SPAN.dock);
    const cam = key.shadow.camera;
    expect(key.castShadow).toBe(true);
    expect([cam.right, cam.near]).toEqual([SPAN.dock, 1]);
    expect(cam.right * 2).toBeGreaterThan(LENGTH * 2);
    expect(key.shadow.mapSize.x).toBe(2048);
    expect(key.shadow).toMatchObject(keyOffsets(plan, cam.near, cam.far, HULL_OFFSET));
    // (a texel and a half along the normal, the hulls' own; under a millimetre, a ship's)
    expect(key.shadow.normalBias / plan.texel).toBeCloseTo(1.5, 9);
    expect(key.shadow.normalBias).toBeLessThan(1e-3);
  });

  it('turns the key and the sky to the Falcon’s exterior and back to the dock', () => {
    const { key, stage, renderer } = preview();
    stage.show('falcon', BUDGETS.ultra);
    expect(stage.falcon).toBe(true);
    expect(joined.at(-1).opts.span).toBe(SPAN.exterior);
    expect(joined.at(-1).sets.at(-1).ground).toBe(EXTERIOR.ground);
    expect(joined.at(-1).sets.at(-1).sunDir.y).toBeCloseTo(dir(EXTERIOR.key).y, 9);
    expect(key.shadow.mapSize.x).toBe(4096);
    // (the hull fixed, its depth map drawn once, when the model replaces the stand-in)
    expect(renderer.shadowMap).toMatchObject({ enabled: false, autoUpdate: false });
    const hull = new THREE.Mesh();
    stage.mounted(hull);
    expect(hull.castShadow && hull.receiveShadow).toBe(true);
    expect(renderer.shadowMap).toMatchObject({ enabled: true, needsUpdate: true, type: THREE.PCFShadowMap });
    stage.show('xwing', BUDGETS.high); // (back to the dock)
    expect(stage.falcon).toBe(false);
    expect(joined.at(-1).opts.span).toBe(SPAN.dock);
    // (in the dock the ship turns, and its shadow with it)
    expect(renderer.shadowMap).toMatchObject({ enabled: true, autoUpdate: true });
  });

  it('joins the picture again only when the level, the shadows or the square change', () => {
    const { stage } = preview();
    stage.show('xwing', BUDGETS.high);
    const n = joined.length;
    stage.show('rv', BUDGETS.high);
    expect(joined.length).toBe(n);
    stage.show('rv', BUDGETS.mid);
    expect(joined.length).toBe(n + 1);
    expect(joined.at(-2).disposed).toBe(true);
  });

  it('casts the stand-in shown in the dock', () => {
    const { stage } = preview();
    const root = new THREE.Group().add(new THREE.Mesh());
    stage.show('xwing', BUDGETS.high, root);
    expect(root.children[0].castShadow).toBe(true);
  });

  it('draws the chart’s small canvas at Low’s map, and obeys a visitor who says no shadows', () => {
    const { key, renderer, stage } = preview(true);
    stage.show('falcon', BUDGETS.ultra);
    expect(joined.at(-1).opts.tier).toBe('low');
    expect(key.shadow.mapSize.x).toBe(512);
    stage.show('xwing', { ...BUDGETS.low, shadows: false });
    expect(key.castShadow).toBe(false);
    expect(renderer.shadowMap.enabled).toBe(false);
  });

  it('gives the picture back as it goes', () => {
    const { scene, renderer, stage } = preview();
    stage.show('falcon', BUDGETS.mid);
    stage.dispose();
    expect(joined.at(-1).disposed).toBe(true);
    expect(renderer.shadowMap).toMatchObject({ enabled: false, autoUpdate: true });
    expect(scene.children.some((o) => o.isLight)).toBe(false);
  });

  it('keeps the dock’s and the exterior’s keys above the ship', () => {
    expect(dir(DOCK.key).y).toBeGreaterThan(0.5);
    // (the Falcon's at 35°, on its exterior's bearing)
    expect(Math.asin(dir(EXTERIOR.key).y) * (180 / Math.PI)).toBeCloseTo(35, 0);
  });
});
