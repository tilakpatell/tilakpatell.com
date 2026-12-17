// The Star Destroyer's baked light laid on its plating (./hullLight.js says which maps and whether they fit).
// The bake's sheet is committed beside the published maps, at public/ship-light/destroyer/hull-light.json, and
// read here as the build finds it: until the bake lands there is no sheet, and nothing is fetched or changed.
//
// What it does, once the sheet fits the model drawn (its signature is the one destroyerAO.bin was baked for):
//   - the level's hull-light map is the plating's aoMap on its second UVs (three's uv1, `channel` 1), linear,
//     as glTF lays a map (flipY off): R, its occlusion, shades the light from the sky and the scene round it
//     and leaves the direct sun alone, as three's occlusion does
//   - the plating stops taking the per-vertex occlusion (destroyerAO.bin's `_ao`): the map has its place, so no
//     corner is shaded twice. It gets a geometry of its own that shares every attribute but `_ao` (nothing is
//     copied, and another copy of the hull drawn elsewhere keeps the shared one as it was); the galleries, the
//     ports and the bells keep their per-vertex occlusion, since they have no second UVs
//   - the map's B (contact occlusion) and G (sky visibility), and the level's hull-bent map (the bent normal),
//     are read in the plating's shader by ./hullLightShader.js; a bent map that will not load leaves the sky's
//     light on the surface's own normal, and the rest of the bake stands
//
//   applyHullLight(root, { level, sheet, mapOf }) → root   (`sheet` and `mapOf` for a test; by default the
//     committed sheet and the published map, the site's copy where the bucket can't be reached)
//   plateWithoutVertexAO(geometry) → a geometry sharing everything but `_ao`
import { BufferGeometry, ImageBitmapLoader, NoColorSpace, ShaderChunk, Texture } from 'three';
import { detailLevel } from '../detail';
import { HULL_LIGHT, bakeFits, hullLightFiles } from './hullLight';
import { HULL_LIGHT_SHADE, hullLightShader } from './hullLightShader';

// (the sheet as the build finds it: none until the bake is published and its sheet committed; and none where no
// build reads this file, a script run by plain Node, which has no import.meta.glob)
const SHEETS = typeof import.meta.glob === 'function' ? import.meta.glob('../../../public/ship-light/destroyer/hull-light.json', { eager: true, import: 'default' }) : {};
const committed = () => Object.values(SHEETS)[0] ?? null;

// (a data map, as three's glTF loader reads an image: a bitmap, no flip; and no colour conversion, for it is linear)
async function publishedMap(url) {
  const { withFallback } = await import('../assetBase.js');
  const loader = new ImageBitmapLoader().setOptions({ colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
  const bitmap = await withFallback((u) => loader.loadAsync(u))(url);
  return new Texture(bitmap);
}

export function plateWithoutVertexAO(geometry) {
  const plate = new BufferGeometry();
  plate.name = geometry.name;
  if (geometry.index) plate.setIndex(geometry.index);
  for (const [name, attribute] of Object.entries(geometry.attributes)) if (name !== '_ao') plate.setAttribute(name, attribute);
  for (const g of geometry.groups) plate.addGroup(g.start, g.count, g.materialIndex);
  plate.boundingBox = geometry.boundingBox;
  plate.boundingSphere = geometry.boundingSphere;
  plate.userData = { ...geometry.userData, lightBaked: true };
  return plate;
}

// (a bake's map as three reads a glTF data map: on the second UVs, no flip, linear)
function asData(map) {
  map.channel = HULL_LIGHT.uv;
  map.flipY = false;
  map.colorSpace = NoColorSpace;
  map.needsUpdate = true;
  return map;
}

// (the plating's shader reads the rest of the bake, after whatever the material was taught before)
function teachBake(material, bent) {
  const uniforms = { uHlSky: { value: HULL_LIGHT_SHADE.sky }, uHlBent: { value: bent } };
  const before = material.onBeforeCompile;
  const key = material.customProgramCacheKey;
  material.onBeforeCompile = function (sh, r) {
    before?.call(this, sh, r);
    const out = hullLightShader(sh, { bent: !!bent, chunks: ShaderChunk });
    if (!out.swapped.ao) return;
    Object.assign(sh.uniforms, uniforms);
    sh.fragmentShader = out.fragmentShader;
  };
  material.customProgramCacheKey = function () {
    return `${key ? key.call(this) : ''}|hullLight${bent ? 'Bent' : ''}`;
  };
}

export async function applyHullLight(root, { level = detailLevel(), sheet = committed(), mapOf = publishedMap } = {}) {
  const hull = root?.getObjectByName?.('Hull');
  const material = hull?.material;
  if (!hull?.isMesh || material?.name !== 'Painted alloy' || material.aoMap || !hull.geometry.attributes.uv1) return root;
  const files = hullLightFiles(level);
  if (!bakeFits(sheet, { signature: hull.geometry.userData.aoSignature, size: files.size })) return root;
  const [light, bent] = await Promise.allSettled([mapOf(files.light), mapOf(files.bent)]);
  if (light.status !== 'fulfilled') return root; // (a bake that will not load costs the pilot nothing: the hull draws as it did)
  const bentMap = bent.status === 'fulfilled' ? asData(bent.value) : null;
  hull.geometry = plateWithoutVertexAO(hull.geometry);
  material.aoMap = asData(light.value);
  material.aoMapIntensity = 1;
  teachBake(material, bentMap);
  material.userData.hullLight = { size: files.size, version: sheet.version, bent: !!bentMap };
  material.needsUpdate = true;
  return root;
}
