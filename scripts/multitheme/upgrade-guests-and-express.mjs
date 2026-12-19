// Regenerate the guests and the static station Express from their original GLBs.
// Pass a backup directory containing rick.glb, morty.glb and express-engine.glb
// to use those inputs instead of the files currently in public/models.
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { basename, join as pathJoin, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { NodeIO, getBounds } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { flatten, join, quantize } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';

const WEBP = 'EXT_texture_webp';
const MESHOPT = 'EXT_meshopt_compression';
const SHEEN = 'KHR_materials_sheen';
const IOR = 'KHR_materials_ior';
const SIZE_GUEST = 1_900_000;
const SIZE_ENGINE = 1_634_400;
const PAINT = ['guests/rick.glb', 'guests/morty.glb', 'hogwarts/props/express-engine.glb'];
const MODELS = fileURLToPath(new URL('../../public/models/', import.meta.url));
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
  'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder,
});
const clamp = (x, min = 0, max = 1) => Math.max(min, Math.min(max, x));
const byte = (x) => Math.round(255 * clamp(x));
const align = (length) => Math.ceil(length / 4) * 4;

function unpack(glb) {
  const bytes = Buffer.from(glb.buffer, glb.byteOffset, glb.byteLength);
  assert.equal(bytes.toString('ascii', 0, 4), 'glTF');
  assert.equal(bytes.readUInt32LE(4), 2);
  const end = 20 + bytes.readUInt32LE(12);
  assert.equal(bytes.toString('ascii', 16, 20), 'JSON');
  assert.equal(bytes.toString('hex', end + 4, end + 8), '42494e00');
  const bin = bytes.subarray(end + 8);
  assert.equal(bin.length, bytes.readUInt32LE(end));
  return { json: JSON.parse(bytes.toString('utf8', 20, end)), bin };
}

function pack(json, bin) {
  const data = Buffer.from(JSON.stringify(json));
  const end = 20 + align(data.length);
  const file = Buffer.alloc(end + 8 + bin.length);
  file.write('glTF', 0);
  file.writeUInt32LE(2, 4);
  file.writeUInt32LE(file.length, 8);
  file.writeUInt32LE(end - 20, 12);
  file.write('JSON', 16);
  file.fill(0x20, 20, end);
  data.copy(file, 20);
  file.writeUInt32LE(bin.length, end);
  file.write('BIN', end + 4);
  bin.copy(file, end + 8);
  return file;
}

function imageOf({ json, bin }, textureIndex) {
  const t = json.textures[textureIndex];
  const view = json.bufferViews[json.images[t.extensions?.[WEBP]?.source ?? t.source].bufferView];
  const offset = view.byteOffset ?? 0;
  assert.equal(view.buffer, 0);
  return bin.subarray(offset, offset + view.byteLength);
}

function materialRecords(glb) {
  return glb.json.materials.map((material) => JSON.parse(JSON.stringify(material, (key, value) => {
    if (!key.endsWith('Texture') || value.index === undefined) return value;
    const { index, ...binding } = value;
    const sampler = glb.json.textures[index].sampler;
    return { ...binding, sampler: glb.json.samplers[sampler], image: imageOf(glb, index).toString('base64') };
  }))).sort((a, b) => a.name.localeCompare(b.name));
}

// The two guests each have one UV atlas. These broad color masks separate the
// clothing, peach skin, colored hair, and small dark hardware accents.
function surface(r, g, b, rick) {
  const chroma = Math.max(r, g, b) - Math.min(r, g, b);
  const skin = r > 0.58 && r - g > 0.037 && g - b > -0.025 && r - b < 0.48;
  if (skin) return [0.48 + 0.10 * r, 0, 0];
  const coat = rick && g > 0.65 && (chroma < 0.135 || (b > r && b - g < 0.09 && r > 0.73));
  const shirt = !rick && r > 0.68 && g > 0.56 && r - g < 0.18 && g - b > 0.20;
  if (coat || shirt) return [0.68 + 0.14 * g, 0, 1];
  const dark = Math.max(r, g, b) < 0.37 && chroma < 0.13;
  if (dark) return [0.28 + 0.14 * g / 0.37, 0.25 + 0.30 * g / 0.37, 0];
  return [0.58 + 0.14 * g, 0, 0];
}

async function bake(albedo, rick, size, quality) {
  const rgb = await sharp(albedo).resize(size, size).removeAlpha().toColourspace('srgb').raw().toBuffer();
  const luminance = Buffer.alloc(size * size);
  for (let i = 0; i < luminance.length; i++) {
    const j = 3 * i;
    luminance[i] = Math.round(0.2126 * rgb[j] + 0.7152 * rgb[j + 1] + 0.0722 * rgb[j + 2]);
  }
  const gray = () => sharp(luminance, { raw: { width: size, height: size, channels: 1 } });
  const blur = (sigma) => gray().blur(sigma).toColourspace('b-w').raw().toBuffer();
  const [soft, broad] = await Promise.all([blur(0.9), blur(2.5)]);
  const heights = new Float32Array(luminance.length);
  const normals = Buffer.alloc(rgb.length), orm = Buffer.alloc(rgb.length), sheen = Buffer.alloc(rgb.length);
  const weave = Array.from({ length: 4 }, (_, i) => Math.sin(i * Math.PI / 2));
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x, j = 3 * i;
      const [roughness, metalness, cloth] = surface(rgb[j] / 255, rgb[j + 1] / 255, rgb[j + 2] / 255, rick);
      const fiber = cloth * 0.025 * (weave[x % 4] + weave[y % 4] + 0.3 * weave[(x + y) % 4]);
      const cavity = clamp((broad[i] - luminance[i]) / 128, 0, 0.28);
      heights[i] = soft[i] / 255 + fiber;
      orm[j] = byte(1 - cavity);
      orm[j + 1] = byte(roughness);
      orm[j + 2] = byte(metalness);
      sheen.fill(byte(cloth), j, j + 3);
    }
  }
  const h = (x, y) => heights[(y & (size - 1)) * size + (x & (size - 1))];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const topLeft = h(x - 1, y - 1), topRight = h(x + 1, y - 1);
      const botLeft = h(x - 1, y + 1), botRight = h(x + 1, y + 1);
      const dx = topRight + 2 * h(x + 1, y) + botRight - topLeft - 2 * h(x - 1, y) - botLeft;
      const dy = botLeft + 2 * h(x, y + 1) + botRight - topLeft - 2 * h(x, y - 1) - topRight;
      // Image rows increase downward. OpenGL tangent-space +Y points up.
      const nx = -dx * (0.75 / 8), ny = dy * (0.75 / 8);
      const z = 1 / Math.hypot(nx, ny, 1), i = 3 * (y * size + x);
      normals[i] = byte(0.5 + 0.5 * nx * z);
      normals[i + 1] = byte(0.5 + 0.5 * ny * z);
      normals[i + 2] = byte(0.5 + 0.5 * z);
    }
  }
  const encode = (buffer, lossless) => sharp(buffer, { raw: { width: size, height: size, channels: 3 } })
    .webp({ quality, effort: 6, smartSubsample: true, lossless }).toBuffer();
  // Lossless RGB keeps the unrelated ORM channels from bleeding into each other.
  return Promise.all([encode(normals, false), encode(orm, true), encode(sheen, true)]);
}

function addMaps(source, maps) {
  const { json, bin } = unpack(source);
  const chunks = [bin];
  let offset = bin.length;
  const base = json.materials[0].pbrMetallicRoughness.baseColorTexture;
  const sampler = json.textures[base.index].sampler;
  const indices = maps.map((image, i) => {
    const view = json.bufferViews.push({ buffer: 0, byteOffset: offset, byteLength: image.length }) - 1;
    const name = ['Tactile normal', 'Packed ORM', 'Cloth sheen mask'][i];
    const source = json.images.push({ name, mimeType: 'image/webp', bufferView: view }) - 1;
    chunks.push(image, Buffer.alloc(align(image.length) - image.length));
    offset += align(image.length);
    return json.textures.push({ sampler, extensions: { [WEBP]: { source } } }) - 1;
  });
  const [normal, orm, sheen] = indices.map((index) => ({ ...base, index }));
  for (const mat of json.materials) {
    Object.assign(mat.pbrMetallicRoughness, { roughnessFactor: 1, metallicFactor: 1, metallicRoughnessTexture: orm });
    mat.normalTexture = normal;
    mat.occlusionTexture = orm;
    mat.extensions = {
      ...mat.extensions,
      [SHEEN]: { sheenColorFactor: [0.24, 0.24, 0.24], sheenRoughnessFactor: 0.62, sheenColorTexture: sheen },
      [IOR]: { ior: /eye|cornea/i.test(mat.name) ? 1.376 : 1.5 },
    };
  }
  json.extensionsUsed.push(SHEEN, IOR);
  json.buffers[0].byteLength = offset;
  return pack(json, Buffer.concat(chunks, offset));
}

export async function paintGuest(input, rick, log = console.log) {
  const before = unpack(input);
  const { json, bin } = before;
  assert.deepEqual(json.skins.map((skin) => skin.joints.length), [256]);
  assert.equal(json.materials.length, 1, 'Guest bake expects one shared albedo atlas');
  assert(json.extensionsRequired.includes(MESHOPT));
  assert(!json.extensionsUsed.includes('KHR_materials_unlit'));
  const albedo = imageOf(before, json.materials[0].pbrMetallicRoughness.baseColorTexture.index);
  const info = await sharp(albedo).metadata();
  assert.deepEqual([info.width, info.height], [2048, 2048]);
  const [mat] = json.materials;
  if (mat.extensions?.[SHEEN] && mat.extensions[IOR] && json.images.length === 4) {
    assert(input.length <= SIZE_GUEST);
    assert.equal(mat.pbrMetallicRoughness.metallicRoughnessTexture.index, mat.occlusionTexture.index);
    assert.deepEqual(mat.extensions[SHEEN].sheenColorFactor, [0.24, 0.24, 0.24]);
    const images = [mat.normalTexture, mat.occlusionTexture, mat.extensions[SHEEN].sheenColorTexture];
    const sizes = await Promise.all(images.map(async ({ index }) => {
      const { width, height, format } = await sharp(imageOf(before, index)).metadata();
      assert.equal(format, 'webp');
      assert.equal(width, height);
      return width;
    }));
    assert(sizes.every((size) => size === sizes[0] && [1024, 512].includes(size)));
    await io.readBinary(input);
    log('  Existing tactile maps verified');
    return input;
  }
  assert.equal(json.images.length, 1, 'Run against an original guest or pass the backup directory');

  for (const [size, quality] of [[1024, 92], [512, 88]]) {
    const output = addMaps(input, await bake(albedo, rick, size, quality));
    if (output.length > SIZE_GUEST) continue;
    const after = unpack(output);
    // Exact append-only checks cover accessors, compressed bytes, IBM data,
    // every joint, vertex, triangle, transform, animation, and source image.
    for (const key of Object.keys(json)) {
      if (!['buffers', 'bufferViews', 'images', 'textures', 'materials', 'extensionsUsed'].includes(key)) {
        assert.deepEqual(after.json[key], json[key], key);
      }
    }
    for (const key of ['bufferViews', 'images', 'textures']) {
      assert.deepEqual(after.json[key].slice(0, json[key].length), json[key], key);
    }
    assert.deepEqual(after.json.buffers.slice(1), json.buffers.slice(1));
    assert.deepEqual(after.bin.subarray(0, bin.length), bin);
    assert.deepEqual(after.json.materials[0].pbrMetallicRoughness.baseColorTexture,
      json.materials[0].pbrMetallicRoughness.baseColorTexture);
    const painted = await io.readBinary(output);
    assert.equal(painted.getRoot().listTextures().length, 4);
    log(`  ${size}px WebP Q${quality}, 256 exact joints, albedo untouched`);
    return output;
  }
  throw new Error('Guest GLB exceeds 1.9 MB at both bake sizes');
}

function geometry(doc) {
  const root = doc.getRoot();
  const byMaterial = new Map();
  let vertices = 0, primitives = 0;
  root.getDefaultScene().traverse((node) => {
    const matrix = node.getWorldMatrix();
    for (const p of node.getMesh()?.listPrimitives() ?? []) {
      const pos = p.getAttribute('POSITION'), index = p.getIndices(), uv = p.getAttribute('TEXCOORD_0');
      const key = p.getMaterial().getName();
      if (!byMaterial.has(key)) byMaterial.set(key, []);
      const corners = byMaterial.get(key);
      const point = [], texel = [];
      assert(index && index.getCount() % 3 === 0 && p.getMode() === 4);
      vertices += pos.getCount();
      primitives++;
      for (const i of index.getArray()) {
        assert(i < pos.getCount());
        pos.getElement(i, point);
        const xyz = [0, 1, 2].map((j) => matrix[j] * point[0] + matrix[4 + j] * point[1]
          + matrix[8 + j] * point[2] + matrix[12 + j]);
        corners.push(uv ? xyz.concat(uv.getElement(i, texel)) : xyz);
      }
    }
  });
  return { byMaterial, vertices, primitives, bounds: getBounds(root.getDefaultScene()) };
}

function compareGeometry(before, after) {
  let maxDelta = 0, triangles = 0;
  assert.equal(before.byMaterial.size, after.byMaterial.size);
  for (const [material, src] of before.byMaterial) {
    const dst = after.byMaterial.get(material);
    assert.equal(dst?.length, src.length, material);
    triangles += src.length / 3;
    for (let i = 0; i < src.length; i += 3) {
      // Meshoptimizer may cyclically rotate a triangle's indices, retaining its winding.
      let best = Infinity;
      for (let shift = 0; shift < 3; shift++) {
        let error = 0;
        for (let k = 0; k < 3; k++) {
          const a = src[i + k], b = dst[i + (shift + k) % 3];
          assert.equal(a.length, b.length);
          if (a[3] !== b[3] || a[4] !== b[4]) error = Infinity;
          for (let j = 0; j < 3; j++) error = Math.max(error, Math.abs(a[j] - b[j]));
        }
        best = Math.min(best, error);
      }
      maxDelta = Math.max(maxDelta, best);
    }
  }
  assert(maxDelta < 0.00025, `World-space corner drift: ${maxDelta} m, or UV mismatch`);
  for (const key of ['min', 'max']) {
    before.bounds[key].forEach((v, i) => assert(Math.abs(v - after.bounds[key][i]) < 1e-12, key));
  }
  return { maxDelta, triangles };
}

async function collapseTrain(input) {
  const doc = await io.readBinary(input);
  const root = doc.getRoot(), scene = root.getDefaultScene();
  const before = geometry(doc);
  assert.equal(root.listScenes().length, 1);
  assert(!root.listSkins().length);
  const original = unpack(input);
  const staticRoot = scene.listChildren();
  if (before.primitives === 11 && staticRoot.length === 1 && staticRoot[0].getName() === 'placed') {
    const triangles = [...before.byMaterial.values()].reduce((count, corners) => count + corners.length / 3, 0);
    assert.equal(triangles, 65446);
    assert.equal(before.vertices, 67276);
    assert(!root.listAnimations().length);
    assert(input.length <= SIZE_ENGINE && original.json.extensionsRequired.includes(MESHOPT));
    console.log('  Existing static train verified');
    return input;
  }
  // The station places a static engine. The arrival sequence has its own
  // procedural train, and no caller binds names or plays this source clip.
  for (const clip of root.listAnimations()) clip.dispose();
  await doc.transform(flatten(), join(), quantize({ quantizePosition: 16, quantizeNormal: 8, quantizeTexcoord: 16 }));
  root.listExtensionsUsed().find((ext) => ext.extensionName === MESHOPT)
    .setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });

  // Restore the exact original extents after baking transforms to 16-bit
  // positions. Write the tiny correction explicitly because the writer can
  // omit a scale within its default identity tolerance.
  const current = getBounds(scene);
  const scale = current.min.map((v, i) => (before.bounds.max[i] - before.bounds.min[i]) / (current.max[i] - v));
  const translation = before.bounds.min.map((v, i) => v - scale[i] * current.min[i]);
  const { json, bin } = unpack(await io.writeBinary(doc));
  const sceneJson = json.scenes[json.scene ?? 0];
  sceneJson.nodes = [json.nodes.push({ name: 'placed', scale, translation, children: sceneJson.nodes }) - 1];
  const output = pack(json, bin);
  assert(output.length <= Math.min(SIZE_ENGINE, input.length), `Express output exceeds size budget: ${output.length}`);
  const decoded = await io.readBinary(output);
  const after = geometry(decoded);
  const { triangles, maxDelta } = compareGeometry(before, after);
  const meshes = decoded.getRoot().listMeshes().length;
  assert(meshes <= 12 && after.primitives <= 12);
  assert.equal(after.vertices, before.vertices);
  assert.equal(decoded.getRoot().listScenes().length, 1);
  assert(json.extensionsRequired.includes(MESHOPT));
  const images = (glb) => glb.json.textures.map((_, i) => imageOf(glb, i).toString('base64')).sort();
  assert.deepEqual(images({ json, bin }), images(original), 'Original texture bytes');
  assert.deepEqual(materialRecords({ json, bin }), materialRecords(original), 'Original material and texture bindings');
  console.log(`  ${before.primitives} to ${after.primitives} primitives, ${triangles} triangles, ${after.vertices} vertices`);
  console.log(`  Bounds ${JSON.stringify(after.bounds)}, max corner delta ${maxDelta.toFixed(7)} m`);
  return output;
}

await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready]);
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const sourceDir = process.argv[2];
  const results = [];
  for (const [i, relative] of PAINT.entries()) {
    console.log(relative);
    const file = pathJoin(MODELS, relative);
    const input = await readFile(sourceDir ? pathJoin(sourceDir, basename(file)) : file);
    const output = i < 2 ? await paintGuest(input, i === 0) : await collapseTrain(input);
    console.log(`  ${input.length} to ${output.length} bytes`);
    if (output !== input) results.push({ file, output });
  }
  for (const { file, output } of results) await writeFile(file, output);
}
