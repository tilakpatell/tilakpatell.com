import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { BUDGETS } from '../../../lib/device';
import { LENGTH } from '../shipModels';
import { stageLighting } from './shipStage';

function preview(chart = false) {
  const scene = new THREE.Scene();
  const renderer = { toneMapping: THREE.NoToneMapping, toneMappingExposure: 1, shadowMap: { enabled: false, autoUpdate: true, type: THREE.PCFShadowMap } };
  const stage = stageLighting(scene, renderer, { chart });
  const lights = () => scene.children.filter((o) => o.isLight);
  return { renderer, stage, lights };
}

describe('the Falcon in the Shipyard and the chart', () => {
  it('lights the stock hull with the exterior’s key, sky, rim and bounce at unit exposure', () => {
    const { renderer, stage, lights } = preview();
    stage.show('falcon', null, BUDGETS.ultra);
    expect(renderer.toneMapping).toBe(THREE.ACESFilmicToneMapping);
    expect(renderer.toneMappingExposure).toBe(1);
    expect(lights().map((l) => [l.color.getHex(), l.intensity])).toEqual([
      [0xffe8d1, 4.65],
      [0xa2c9ff, 0.58],
      [0x87beff, 3.35],
      [0xb7dbff, 1.65],
    ]);
    const [key, sky] = lights();
    expect(sky.groundColor.getHex()).toBe(0x929fb9);
    expect(key.shadow.camera.right * 2).toBeGreaterThan(LENGTH);
    expect(key.shadow.normalBias).toBeCloseTo((LENGTH / 14.47) * 0.006, 7);
    expect(key.shadow.mapSize.x).toBe(4096);
    expect(renderer.shadowMap.enabled).toBe(false);
    const hull = new THREE.Mesh();
    stage.mounted(hull);
    expect(renderer.shadowMap).toMatchObject({ enabled: true, type: THREE.PCFShadowMap, autoUpdate: false });
    expect(hull.castShadow && hull.receiveShadow).toBe(true);
    expect(renderer.shadowMap.needsUpdate).toBe(true);
  });

  it('budgets the shadow pass for each canvas, and keeps it on Low at Low’s map', () => {
    const { renderer, stage, lights } = preview(true);
    stage.show('falcon', null, BUDGETS.high);
    expect(lights()[0].shadow.mapSize.x).toBe(512);
    expect(lights()[0].shadow.bias).toBeCloseTo(-0.00009 * 8, 7);
    expect(lights()[0].shadow.normalBias).toBeCloseTo((LENGTH / 14.47) * 0.006 * 8, 7);
    // (no row leaves the shadows out: Low casts at its 512 map)
    stage.show('falcon', null, BUDGETS.low);
    expect(lights()[0].castShadow).toBe(true);
    expect(lights()[0].shadow.mapSize.x).toBe(512);
    // (a row that says none is still obeyed: a visitor's own setting)
    stage.show('falcon', null, { ...BUDGETS.low, shadows: false });
    expect(renderer.shadowMap.enabled).toBe(false);
    expect(lights().some((l) => l.castShadow)).toBe(false);
  });

  it('releases the shadow map and restores the original brighter chart rig for builds and other ships', () => {
    const { renderer, stage, lights } = preview(true);
    const dock = lights();
    expect(dock[1].intensity).toBeCloseTo(2.2 * 1.5);
    stage.show('falcon', null, BUDGETS.mid);
    const release = vi.spyOn(lights()[0].shadow, 'dispose');
    stage.show('falcon', { hull: 'dart' });
    expect(release).toHaveBeenCalledOnce();
    expect(lights()).toEqual(dock);
    expect(renderer.toneMapping).toBe(THREE.NoToneMapping);
    expect(renderer.shadowMap).toMatchObject({ enabled: false, autoUpdate: true });
    stage.show('rv');
    expect(lights()).toEqual(dock);
  });
});
