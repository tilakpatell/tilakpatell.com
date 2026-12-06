import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { readFile } from 'node:fs/promises';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { gltfLoader } from '../../../lib/three/gltf';
import { forgetFigures } from './figures';
import { FINE, TEMPER, bodyFor, cut, sharpen, spareTo, createCrowd, forgetCrowds, lodFor, wantsNear } from './crowd';

describe('the crowd’s cut-down figures', () => {
  it('cuts a dense mesh to about the triangles asked, inside its own bounds', async () => {
    const src = new THREE.SphereGeometry(1, 96, 64);
    const g = await cut(src, 1500);
    const out = g.index.count / 3;
    expect(out).toBeLessThan(2400);
    expect(out).toBeGreaterThan(600);
    g.computeBoundingBox();
    for (const v of [g.boundingBox.min.x, g.boundingBox.min.y, g.boundingBox.min.z]) expect(v).toBeGreaterThanOrEqual(-1.0001);
    for (const v of [g.boundingBox.max.x, g.boundingBox.max.y, g.boundingBox.max.z]) expect(v).toBeLessThanOrEqual(1.0001);
  });

  it('keeps every attribute, the skin’s weights among them, one a vertex', async () => {
    const src = new THREE.TorusKnotGeometry(1, 0.3, 200, 24);
    const n = src.attributes.position.count;
    src.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(new Uint16Array(n * 4).fill(1), 4));
    src.setAttribute('skinWeight', new THREE.Float32BufferAttribute(new Float32Array(n * 4).fill(0.25), 4));
    const g = await cut(src, 2000);
    const m = g.attributes.position.count;
    expect(m).toBeLessThan(n);
    for (const k of ['normal', 'uv', 'skinIndex', 'skinWeight']) expect(g.attributes[k]?.count, k).toBe(m);
    expect(g.attributes.skinWeight.getX(0)).toBeCloseTo(0.25);
  });

  it('leaves a mesh already small enough as it is', async () => {
    const src = new THREE.BoxGeometry(1, 1, 1);
    expect(await cut(src, 1000)).toBe(src);
  });
});

describe('the arriving students', () => {
  it('bakes different poses from the shipped walk and the boat sit even on a cold clip load', async () => {
    const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
    // Only skin and animation are exercised. Leave the embedded WebP to the renderer.
    loader.register((parser) => ({
      name: 'headless-material',
      beforeRoot() {
        for (const mesh of parser.json.meshes ?? [])
          for (const prim of mesh.primitives) delete prim.material;
      },
    }));
    const gltf = async (url) => {
      const data = await readFile(`public${url}`);
      return loader.parseAsync(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength), '');
    };
    const clipLoad = vi.spyOn(gltfLoader(), 'loadAsync').mockImplementation(async (url) => {
      await new Promise((resolve) => setTimeout(resolve, 100));
      return gltf(url);
    });
    const rt = { assets: { gltf }, quality: { tier: 'low' } };
    const crowds = [];
    try {
      for (const clip of ['walk', 'sit.idle']) {
        const crowd = createCrowd({ rt, tier: 'low', spots: [{ at: [0, 0, 0] }], clips: { idle: clip }, sit: clip === 'sit.idle' });
        crowds.push(crowd);
        await crowd.ready;
        expect(crowd.info().draws, clip).toBe(1);
        const mesh = crowd.group.children[0];
        const displacements = mesh.geometry.morphAttributes.position;
        expect(displacements.some((frame) => frame.array.some((v) => Math.abs(v) > 0.001)), clip).toBe(true);
        crowd.step(0.05);
        const before = mesh.morphTexture.image.data.slice();
        crowd.step(0.17);
        expect(mesh.morphTexture.image.data, clip).not.toEqual(before);
      }
      const [standing, seated] = crowds.map((c) => {
        const geometry = c.group.children[0].geometry;
        geometry.computeBoundingBox();
        return geometry.boundingBox.getSize(new THREE.Vector3()).y;
      });
      expect(seated).toBeLessThan(standing * 0.85);
    } finally {
      clipLoad.mockRestore();
      crowds.forEach((c) => c.dispose());
      forgetCrowds();
      forgetFigures();
    }
  });
});

describe('which cut a place is drawn at', () => {
  it('near within six metres, distant past fifteen where there is one, far between', () => {
    expect(lodFor(3)).toBe('near');
    expect(lodFor(10)).toBe('far');
    expect(lodFor(20)).toBe('distant');
    expect(lodFor(20, false)).toBe('far');
  });
  it('wants the near cut ready well before you are near: it is baked when first wanted', () => {
    expect(wantsNear(12)).toBe(true);
    expect(lodFor(12)).toBe('far');
    expect(wantsNear(30)).toBe(false);
  });
});

describe('what a crowd loads', () => {
  it('takes each body bare, from the small cut, near or far', () => {
    for (const lod of ['near', 'far', 'distant']) expect(bodyFor(lod)).toEqual({ bare: true, cut: 'lo' });
  });
});

describe('which bodies are made sharp', () => {
  it('loads the small cut first and the full one only when made sharp', () => {
    expect(bodyFor('near')).toEqual({ bare: true, cut: 'lo' });
    expect(bodyFor('fine')).toEqual({ bare: true });
  });

  it('makes the nearest at arm’s length sharp at once, and no more until the crowd has been shown a while', () => {
    const nearest = [['a', 1.2], ['b', 2], ['c', 3], ['d', 9], ['e', 30]];
    expect(FINE.first).toBe(1);
    expect(sharpen(nearest, new Set(), 0)).toEqual(['a']);
    expect(sharpen(nearest, new Set(['a']), 5)).toEqual([]);
    // (then every body within fifteen metres; never one further off)
    expect(sharpen(nearest, new Set(['a']), FINE.shown)).toEqual(['b', 'c', 'd']);
    expect(sharpen([['e', 30]], new Set(), 999)).toEqual([]);
  });
});

describe('a crowd’s set never drawn with fewer than two', () => {
  it('gives a set of none or one two instances, the rest as many as it has', () => {
    // (the node renderer reads an instance’s moment only for two or more: one or none read influences the set has none of)
    expect(spareTo(0)).toBe(2);
    expect(spareTo(1)).toBe(2);
    expect(spareTo(7)).toBe(7);
  });
});

describe('the seats’ warm skin and hair tempered', () => {
  it('draws back only the warm hues, a share of them, short of the gold dye’s top and clear of the trims’ crimson', () => {
    // (hue in degrees from red toward yellow: a skin or a ginger, never the crimson at 0 nor a yellow past 50)
    expect(TEMPER.from[0]).toBeGreaterThan(0);
    expect(TEMPER.to[1]).toBeLessThanOrEqual(52);
    expect(TEMPER.sat[0]).toBeGreaterThan(0.2);
    expect(TEMPER.k).toBeGreaterThan(0);
    expect(TEMPER.k).toBeLessThan(0.4);
  });
});
