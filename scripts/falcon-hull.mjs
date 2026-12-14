// Repack the viewer’s art folder as native PBR, so the same hull works in
// the flight renderer, the node renderer and a cutscene’s offscreen worker.
// node scripts/falcon-hull.mjs /path/to/viewer/public/art
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTTextureWebP, KHRMaterialsEmissiveStrength } from '@gltf-transform/extensions';
import { meshopt } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';

const art = process.argv[2];
const out = process.argv[3] || 'public/models/universe/arrivals';
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready, MeshoptSimplifier.ready]);
const data = await readFile(join(art, 'ship.bin'));
const count = data.readUInt32LE(), length = data.readUInt32LE(4), boundary = data.readUInt32LE(8) + 12;
const raw = new Uint8Array(count * 16);
const faces = new Uint32Array(length);
MeshoptDecoder.decodeVertexBuffer(raw, count, 16, data.subarray(12, boundary));
MeshoptDecoder.decodeIndexBuffer(new Uint8Array(faces.buffer), length, 4, data.subarray(boundary));
const pos = new Int16Array(raw.buffer);
const axis = new Int8Array(raw.buffer);
const v = (i, k) => pos[8 * i + k] / 3400;
const group = i => raw[16 * i + 6];
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const bounds = [0, 1, 2].map(k => {
  let min = Infinity, max = -Infinity;
  for (let i = 0; i < count; i++) {
    min = Math.min(min, v(i, k));
    max = Math.max(max, v(i, k));
  }
  return { centre: (min + max) / 2, extent: max - min };
});
const scale = 34.15 / bounds[2].extent;
const names = ['Main_Shader1', 'Details_Shader1', 'Rim', 'Windows_Shader1', 'Beacons', 'Drive'];
const sections = names.map(() => []);
for (let i = 0; i < length; i += 3) {
  const a = faces[i], b = faces[i + 1], c = faces[i + 2];
  const avg = k => (v(a, k) + v(b, k) + v(c, k)) / 3;
  const id = group(a), y = avg(1);
  const side = Math.abs(axis[16 * a + 9] + axis[16 * b + 9] + axis[16 * c + 9]) < 118;
  const section = id === 1 ? 3 : id === 2 || id === 3 ? 4 : side || id === 9 || id === 10 ? 2 : y >= 0 ? 0 : 1;
  sections[section].push(a, b, c);
}

// The crackle in the paint follows the scuff scan. Preserve the original
// deck projection and bake its microrelief into tangent-space normals.
async function maps(doc, small) {
  const size = small ? 1024 : 4096;
  const read = name => sharp(join(art, name + '.jpg')).resize(size).raw().toBuffer();
  const wear = await sharp(join(art, 'wear.jpg')).resize(size).greyscale().raw().toBuffer();
  async function texture(name, pixels, side, quality) {
    const image = await sharp(pixels, { raw: { width: side, height: side, channels: 3 } }).webp({ quality, effort: 4 }).toBuffer();
    return doc.createTexture(name).setMimeType('image/webp').setImage(image);
  }
  const decks = [];
  for (const sign of [1, -1]) {
    const colour = await read('plate' + sign);
    const res = size / 2;
    const normal = Buffer.alloc(res * res * 3);
    const rough = Buffer.alloc(normal.length);
    const light = p => colour[p] * 0.3 + colour[p + 1] * 0.5 + colour[p + 2] * 0.2;
    for (let j = 0; j < size; j++) {
      const z = (j + 0.5) / size * 15 - 8.5;
      const row = (Math.floor((z + sign * 0.69) * size * 0.26) & (size - 1)) * size;
      for (let i = 0; i < size; i++) {
        const x = (i + 0.5) / size * 12 - 6;
        const u = Math.floor((x + sign * 0.39) * size * 0.26) & (size - 1);
        const w = (wear[row + u] / 255 - 0.285) * 1.55;
        const k = clamp(1 - w, 0.42, 1.28) * 1.17;
        const p = 3 * (j * size + i);
        for (let c = 0; c < 3; c++) colour[p+c] = Math.min(255, colour[p+c] * k);
        if (i % 2 || j % 2) continue;
        const q = 3 * (j / 2 * res + i / 2);
        rough[q] = rough[q+2] = 255;
        rough[q+1] = 255 * clamp(0.56 + w, 0.32, 0.95);
      }
    }
    for (let j = 0; j < res; j++) {
      for (let i = 0; i < res; i++) {
        const q = 3 * (j * res + i), p = 3 * (j * size + i) * 2;
        normal[q] = clamp(128 + (light(i ? p - 3 : p) - light(p + 3)) * 0.26, 0, 255);
        normal[q+1] = clamp(128 + (light(j ? p - size * 3 : p) - light(p + size * 3)) * 0.26, 0, 255);
        normal[q+2] = 255;
      }
    }
    const label = sign === 1 ? 'Dorsal' : 'Ventral';
    decks.push({
      paint: await texture(label, colour, size, 90),
      normal: await texture(label + ' seams', normal, res, 80),
      rough: await texture(label + ' wear', rough, res, 74),
    });
  }
  const band = Buffer.alloc(128 * 128 * 3);
  for (let j = 0; j < 128; j++) for (let i = 0; i < 128; i++) {
    const q = 3 * (j * 128 + i), k = i < 13 || j < 16 ? 0.48 : 1;
    band[q] = 77 * k;
    band[q+1] = 182 * k;
    band[q+2] = 255 * k;
  }
  return { decks, grille: await texture('Sublight grille', band, 128, 96) };
}

async function build(small) {
  const doc = new Document();
  const buffer = doc.createBuffer();
  const scene = doc.createScene('Millennium Falcon');
  doc.getRoot().getAsset().copyright = 'Millennium Falcon by Johnson Martin, CC BY 4.0. Adapted geometry, finish, lighting and LOD. https://sketchfab.com/3d-models/millennium-falcon-bd3e54ac20ff4ade8ddd8043db75c1d1';
  doc.createExtension(EXTTextureWebP).setRequired(true);
  const strength = doc.createExtension(KHRMaterialsEmissiveStrength);
  const { decks, grille } = await maps(doc, small);
  const attr = (type, array) => doc.createAccessor().setType(type).setArray(array).setBuffer(buffer);
  for (const [s, name] of names.entries()) {
    const material = doc.createMaterial(name).setDoubleSided(true).setMetallicFactor(0.19).setRoughnessFactor(0.65).setExtras({ finished: true });
    if (s < 2) {
      const { paint, normal, rough } = decks[s];
      material.setBaseColorTexture(paint).setNormalTexture(normal).setMetallicRoughnessTexture(rough).setRoughnessFactor(1);
    }
    if (s === 3) material.setBaseColorFactor([0.001, 0.002, 0.004, 1]).setRoughnessFactor(0.19).setEmissiveFactor([0.004, 0.015, 0.027]);
    if (s === 4) material.setEmissiveFactor([1, 0.13, 0.015]);
    if (s === 5) material.setEmissiveTexture(grille).setEmissiveFactor([1, 1, 1]);
    if (s >= 4) material.setExtension('KHR_materials_emissive_strength', strength.createEmissiveStrength().setEmissiveStrength(6));

    // A narrow continuous strip behind the fins. Classifying whole hull
    // triangles by their centres lets blue light leak onto the plates.
    if (s === 5) {
      const xyz = [], normal = [], uv = [], indices = [];
      for (let i = 0; i <= 96; i++) {
        const a = (i / 96 - 0.5) * 1.67;
        for (const y of [-0.223, 0.223]) {
          xyz.push((bounds[0].centre - 5.15 * Math.sin(a)) * scale, (y - bounds[1].centre) * scale, (bounds[2].centre - 0.53 - 5.15 * Math.cos(a)) * scale);
          normal.push(-Math.sin(a), 0, -Math.cos(a));
          uv.push(a * 91, y * 11);
        }
        const k = i * 2;
        if (i) indices.push(k - 2, k - 1, k, k, k - 1, k + 1);
      }
      const drive = doc.createPrimitive().setMaterial(material).setIndices(attr('SCALAR', new Uint16Array(indices)))
        .setAttribute('POSITION', attr('VEC3', new Float32Array(xyz))).setAttribute('NORMAL', attr('VEC3', new Float32Array(normal)))
        .setAttribute('TEXCOORD_0', attr('VEC2', new Float32Array(uv)));
      scene.addChild(doc.createNode(name).setMesh(doc.createMesh(name).addPrimitive(drive)));
      continue;
    }
    const ids = Array.from(new Set(sections[s]));
    const lookup = new Map(ids.map((id, i) => [id, i]));
    let indices = Uint32Array.from(sections[s], i => lookup.get(i));
    const xyz = new Float32Array(ids.length * 3), n = new Float32Array(xyz.length);
    const colours = new Uint8Array(xyz.length);
    const uv = new Float32Array(ids.length * 2);
    for (const [i, index] of ids.entries()) {
      const id = group(index), tint = raw[16*index + 7] / 255, cavity = raw[16*index + 11] / 255;
      const detail = (id >= 11 && id <= 16) || [4, 23, 24, 27, 28].includes(id);
      const shade = (detail ? 0.59 + tint * 0.64 : 0.86 + tint * 0.24) * (0.38 + 0.78 * cavity ** 0.64);
      for (let k = 0; k < 3; k++) {
        const turn = k === 1 ? 1 : -1;
        xyz[i*3+k] = turn * (v(index, k) - bounds[k].centre) * scale;
        n[i*3+k] = turn * axis[16*index+8+k] / 127;
        const edge = [0.58, 0.56, 0.53][k] * (0.55 + tint * 0.58);
        let paint = s < 2 ? shade / 1.17 : edge * shade;
        if (id === 9 || id === 10) paint = 0.4 * paint + 0.6 * [0.65, 0.63, 0.61][k] * (0.57 + 0.58 * cavity);
        colours[i*3+k] = Math.round(Math.min(1, paint) ** 2.2 * 255);
      }
      const x = v(index, 0), z = v(index, 2);
      uv[2*i] = x / 12 + 0.5;
      uv[2*i+1] = (z + 8.5) / 15;
    }
    if (small && s < 3) {
      // Weigh the normals and the baked shade with the shape, and keep the
      // hard edges whole: a collapse across one lays a greeble's normal and
      // its cavity's dark over a whole plate, which reads as wet metal.
      const held = new Float32Array(ids.length * 6);
      for (let i = 0; i < ids.length; i++) for (let k = 0; k < 3; k++) {
        held[i*6+k] = n[i*3+k];
        held[i*6+3+k] = colours[i*3+k] / 255;
      }
      // A sixteenth of the triangles at most, and no edge moved more than a
      // fiftieth of the ship: past that the docking rings lose their caps.
      [indices] = MeshoptSimplifier.simplifyWithAttributes(indices, xyz, 3, held, 6, [0.5, 0.5, 0.5, 0.3, 0.3, 0.3], null, Math.floor(indices.length / 16) * 3, 0.02, ['Prune']);
    }
    const primitive = doc.createPrimitive().setMaterial(material).setIndices(attr('SCALAR', indices))
      .setAttribute('POSITION', attr('VEC3', xyz)).setAttribute('NORMAL', attr('VEC3', n));
    if (s < 2) primitive.setAttribute('TEXCOORD_0', attr('VEC2', uv));
    if (s < 3) primitive.setAttribute('COLOR_0', attr('VEC3', colours).setNormalized(true));
    scene.addChild(doc.createNode(name).setMesh(doc.createMesh(name).addPrimitive(primitive)));
    console.log(name, indices.length / 3);
  }
  await doc.transform(meshopt({ encoder: MeshoptEncoder, level: 'medium', quantizePosition: 16, quantizeNormal: 8, quantizeTexcoord: 16 }));
  const glb = await io.writeBinary(doc);
  const file = join(out, small ? 'falcon-sm.glb' : 'falcon.glb');
  await writeFile(file, glb);
  console.log(file, glb.byteLength);
}

await build(true);
await build(false);
