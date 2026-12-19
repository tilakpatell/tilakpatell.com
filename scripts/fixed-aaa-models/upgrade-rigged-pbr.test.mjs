import { readFileSync } from 'node:fs';
import { Document, NodeIO } from '@gltf-transform/core';
import sharp from 'sharp';
import { beforeAll, describe, expect, it } from 'vitest';
import { readAnim } from '../../src/lib/three/sevenFormsAnim.js';
import {
  exactBoneMatch, materialClass, normalMap, readGlb, summarize, TARGETS, upgradeGlb, writeGlb,
} from './upgrade-rigged-pbr.mjs';

const NAMES = ['helmet', 'jedi robe', 'eye cornea', 'face skin'];

// a two-joint skinned GLB with one triangle for each material
async function rig(names) {
  const doc = new Document();
  const buffer = doc.createBuffer();
  const accessor = (type, array) => doc.createAccessor().setType(type).setArray(array).setBuffer(buffer);
  const png = await sharp({ create: { width: 16, height: 16, channels: 3, background: '#c89b2c' } }).png().toBuffer();
  const texture = doc.createTexture('albedo').setMimeType('image/png').setImage(png);
  const hips = doc.createNode('Hips');
  const spine = doc.createNode('Spine').setTranslation([0, 1, 0]);
  hips.addChild(spine);
  const identity = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  const skin = doc.createSkin().addJoint(hips).addJoint(spine)
    .setInverseBindMatrices(accessor('MAT4', new Float32Array([...identity, ...identity])));
  const mesh = doc.createMesh('body');
  for (const name of names) {
    mesh.addPrimitive(doc.createPrimitive()
      .setAttribute('POSITION', accessor('VEC3', new Float32Array([0, 0, 0, 1, 0, 0, 0, 2, 0])))
      .setAttribute('TEXCOORD_0', accessor('VEC2', new Float32Array([0, 0, 1, 0, 0, 1])))
      .setAttribute('JOINTS_0', accessor('VEC4', new Uint8Array(12)))
      .setAttribute('WEIGHTS_0', accessor('VEC4', new Float32Array([1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0])))
      .setMaterial(doc.createMaterial(name).setBaseColorTexture(texture).setMetallicFactor(0)));
  }
  doc.createScene().addChild(hips).addChild(doc.createNode('figure').setMesh(mesh).setSkin(skin));
  return Buffer.from(await new NodeIO().writeBinary(doc));
}

describe('upgrading a rigged figure', () => {
  let before;
  let result;
  beforeAll(async () => {
    before = await rig(NAMES);
    result = await upgradeGlb(before, 'figure');
  });

  it('keeps the rig and fills every map', () => {
    expect(exactBoneMatch(readGlb(before), readGlb(result.glb))).toBe(true);
    expect(summarize(result.glb, 'figure.glb')).toMatchObject({ noN: 0, noORM: 0, noAO: 0, chromeBugs: 0, bones: 2 });
  });

  it('gives each class its physical lobes', () => {
    const by = Object.fromEntries(readGlb(result.glb).json.materials.map((m) => [m.name, m.extensions ?? {}]));
    expect(by.helmet.KHR_materials_clearcoat.clearcoatFactor).toBeGreaterThan(0);
    expect(by.helmet.KHR_materials_ior.ior).toBe(1.5);
    expect(by['jedi robe'].KHR_materials_sheen.sheenRoughnessFactor).toBeGreaterThan(0);
    expect(by['eye cornea'].KHR_materials_ior.ior).toBe(1.376);
    expect(by['face skin']).toEqual({});
  });

  it('refuses a renamed joint', () => {
    const changed = readGlb(result.glb);
    changed.json.nodes.find((n) => n.name === 'Spine').name = 'Spine1';
    expect(() => exactBoneMatch(readGlb(before), changed)).toThrow(/nodes/);
  });

  it('refuses a changed inverse bind matrix', () => {
    const changed = readGlb(writeGlb(readGlb(result.glb)));
    const { json, bin } = changed;
    const view = json.bufferViews[json.accessors[json.skins[0].inverseBindMatrices].bufferView];
    bin.writeFloatLE(0.5, (view.byteOffset ?? 0) + (json.accessors[json.skins[0].inverseBindMatrices].byteOffset ?? 0));
    expect(() => exactBoneMatch(readGlb(before), changed)).toThrow(/bytes of bufferView/);
  });

  it('makes C-3PO mirror gold under lacquer', async () => {
    const { glb } = await upgradeGlb(await rig(['Material_107']), 'c3po');
    const { json, bin } = readGlb(glb);
    const material = json.materials[0];
    expect(material.pbrMetallicRoughness).toMatchObject({ metallicFactor: 1, roughnessFactor: 1 });
    expect(material.extensions.KHR_materials_clearcoat).toEqual({ clearcoatFactor: 0.45, clearcoatRoughnessFactor: 0.12 });
    const map = json.textures[material.pbrMetallicRoughness.metallicRoughnessTexture.index];
    const view = json.bufferViews[json.images[map.extensions.EXT_texture_webp.source].bufferView];
    const { channels } = await sharp(bin.subarray(view.byteOffset, view.byteOffset + view.byteLength)).stats();
    expect(channels[2].mean / 255).toBeGreaterThan(0.94);
    expect(channels[1].mean / 255).toBeLessThan(0.15);
  });
});

it('writes +Y normals: a face rising toward the top of the image leans down it', async () => {
  // brighter is higher, and height falls from the top row to the bottom
  const data = Buffer.from(Array.from({ length: 16 * 16 }, (_, i) => Array(3).fill(240 - Math.floor(i / 16) * 14)).flat());
  const image = await sharp(data, { raw: { width: 16, height: 16, channels: 3 } }).png().toBuffer();
  const { channels } = await sharp(await normalMap(image, 1)).stats();
  expect(channels[1].mean).toBeLessThan(124);
  expect(Math.abs(channels[0].mean - 128)).toBeLessThan(3);
});

it('names a class from the material, else from the figure', () => {
  expect(materialClass('rex_visor', 'rex')).toBe('cornea-glass');
  expect(materialClass('rex_kama', 'rex')).toBe('cloth-sheen');
  expect(materialClass('Material_0', 'stormtrooper')).toBe('clearcoat-armor');
  expect(materialClass('atlas-xwing-rebel-flightsuit_Baked', 'rebelpilot')).toBe('cloth-sheen');
});

describe('the files on disk', () => {
  const path = (key) => `public/models/${key}.glb`;

  it('are all rigged, under their maps, and free of chrome', () => {
    for (const key of TARGETS) {
      const s = summarize(readFileSync(path(key)), path(key));
      // Yoda's eyes and teeth have no UVs, so no map can be laid on them
      const bare = key === 'galaxy/bf2017/crew/yoda' ? 2 : 0;
      expect(s, key).toMatchObject({ noN: bare, noORM: bare, chromeBugs: 0 });
      expect(s.bones, key).toBeGreaterThan(0);
    }
  });

  it('keep every bone Vader’s clips move, at 2.02 m', async () => {
    const file = readFileSync(path('seven-forms/vader'));
    const { json } = readGlb(file);
    const joints = new Set(json.skins[0].joints.map((i) => json.nodes[i].name.replace(/^mixamorig:?/, '')));
    const anim = readAnim(readFileSync('public/models/seven-forms/vader.anim'));
    expect(anim.bones).toHaveLength(22);
    expect(anim.bones.filter((b) => !joints.has(b))).toEqual([]);
    const tops = json.meshes.flatMap((m) => m.primitives).map((p) => json.accessors[p.attributes.POSITION].max[1]);
    expect(Math.max(...tops)).toBeCloseTo(2.02, 1);
    const again = await upgradeGlb(file, 'vader');
    expect(exactBoneMatch(readGlb(file), readGlb(again.glb))).toBe(true);
  });
});
