import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { existsSync } from 'node:fs';
import { MODELLED, TURN, fitTo, lightUrl, modelGeometry, tintOf, wonderUrl } from './wonderModels';
import { WONDER_KINDS } from '../../../lib/land/flight/wonders';

describe('the wonders’ models', () => {
  it('names a file for each modelled kind, every one a standing or floating wonder', () => {
    for (const k of MODELLED) {
      expect(WONDER_KINDS[k]).toBeTruthy();
      expect(wonderUrl(k)).toBe(`/models/flight/wonders/${k}.glb`);
      // (and its light copy beside it, scripts/wonder-lod.mjs's)
      expect(lightUrl(k)).toBe(`/models/flight/wonders/${k}.lod1.glb`);
      expect(existsSync(`public${lightUrl(k)}`), k).toBe(true);
    }
  });

  it('takes a model’s first mesh into its scene’s space, with float positions', () => {
    const scene = new THREE.Group();
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Int16Array([0, 0, 0, 32767, 0, 0, 0, 32767, 0]), 3, true));
    const mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial());
    mesh.position.set(5, 0, 0);
    scene.add(mesh);
    const made = modelGeometry(scene);
    expect(made.geometry.attributes.position.array).toBeInstanceOf(Float32Array);
    expect(made.geometry.attributes.position.getX(1)).toBeCloseTo(6, 3);
    expect(made.material).toBe(mesh.material);
    expect(modelGeometry(new THREE.Group())).toBeNull();
    expect(modelGeometry(null)).toBeNull();
  });

  it('fits a model to the shape’s box: as wide at its widest and as tall, its foot on the floor, centred', () => {
    const box = new THREE.Box3(new THREE.Vector3(-0.6, 0, -0.15), new THREE.Vector3(0.6, 0.55, 0.15));
    const g = fitTo(new THREE.BoxGeometry(10, 4, 2).translate(3, 7, -1), box);
    g.computeBoundingBox();
    const b = g.boundingBox;
    expect(b.max.x - b.min.x).toBeCloseTo(1.2, 5);
    expect(b.min.y).toBeCloseTo(0, 5);
    expect(b.max.y).toBeCloseTo(0.55, 5);
    expect((b.min.x + b.max.x) / 2).toBeCloseTo(0, 5);
    expect((b.min.z + b.max.z) / 2).toBeCloseTo(0, 5);
  });

  it('fits a light copy by its model’s measure, so the two stand alike', () => {
    const box = new THREE.Box3(new THREE.Vector3(-0.5, 0, -0.5), new THREE.Vector3(0.5, 1, 0.5));
    const model = new THREE.BoxGeometry(10, 4, 10).translate(3, 7, -1);
    // (a copy cut a little smaller than its model, as a simplifier leaves it)
    const light = new THREE.BoxGeometry(9, 3.6, 9).translate(3, 7, -1);
    const a = fitTo(model, box);
    const b = fitTo(light, box, 0, model);
    for (const g of [a, b]) g.computeBoundingBox();
    expect(b.boundingBox.max.x - b.boundingBox.min.x).toBeCloseTo(0.9, 5);
    expect(b.boundingBox.min.y).toBeCloseTo(0.05, 5);
    expect((b.boundingBox.min.x + b.boundingBox.max.x) / 2).toBeCloseTo((a.boundingBox.min.x + a.boundingBox.max.x) / 2, 5);
  });

  it('turns a model made lying the other way before it is fitted', () => {
    const box = new THREE.Box3(new THREE.Vector3(-0.25, 0, -0.5), new THREE.Vector3(0.25, 0.6, 0.5));
    const g = fitTo(new THREE.BoxGeometry(1, 0.7, 0.5), box, TURN.colonnade);
    const b = g.boundingBox;
    expect(b.max.z - b.min.z).toBeCloseTo(1, 5);
    expect(b.max.x - b.min.x).toBeCloseTo(0.5, 5);
    expect(TURN.arch).toBeUndefined();
  });

  it('tints toward the planet’s colour, halfway to white', () => {
    const c = tintOf('#000000');
    expect(c.r).toBeCloseTo(0.5, 5);
    expect(tintOf('#ffffff').g).toBeCloseTo(1, 5);
  });
});
