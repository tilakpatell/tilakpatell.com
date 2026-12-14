// node scripts/astra-woodland.mjs <unpacked Astra source directory with npm dependencies>
// Bake the same branch and shoot meshes the standalone renderer draws. Both LODs
// share one bounding cylinder so flight can retain its existing metre-scale solids.
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { meshopt } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import * as THREE from 'three';

if (!process.argv[2]) throw new Error('Supply the editable Astra source directory.');
const source = resolve(process.argv[2]);
const { buildTree } = await import(pathToFileURL(join(source, 'src/grove.js')));
const { treeForms } = await import(pathToFileURL(join(source, 'src/woodland.js')));
const { createJungle } = await import(pathToFileURL(join(source, 'src/jungle.js')));
const { flowerGeometry } = await import(pathToFileURL(join(source, 'src/flowers.js')));
const out = fileURLToPath(new URL('../public/astra/woodland/', import.meta.url));
await mkdir(out, { recursive: true });
await Promise.all([MeshoptEncoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });

async function bake(label, parts, levels) {
  const doc = new Document();
  const buffer = doc.createBuffer();
  const scene = doc.createScene(label);
  let radius = 0, height = 0;
  for (const g of levels.flat()) {
    const pos = g.attributes.position;
    for (let j = 0; j < pos.count; j++) {
      radius = Math.max(radius, Math.hypot(pos.getX(j), pos.getZ(j)));
      height = Math.max(height, pos.getY(j));
    }
  }
  if (parts.includes('cover')) scene.setExtras({ heightMetres: height });
  for (const [level, meshes] of levels.entries()) for (const [part, g] of meshes.entries()) {
    const name = ['near', 'mid'][level] + '_' + parts[part];
    g.scale(1 / radius, 1 / height, 1 / radius);
    const prim = doc.createPrimitive();
    for (const [key, slot, type] of [['position','POSITION','VEC3'], ['normal','NORMAL','VEC3'], ['uv','TEXCOORD_0','VEC2'], ['color','COLOR_0','VEC3']]) {
      const values = g.attributes[key].array;
      const data = key === 'color' ? Uint8Array.from(values, v => Math.round(Math.min(1, v) * 255)) : values;
      prim.setAttribute(slot, doc.createAccessor().setType(type).setArray(data).setNormalized(key === 'color').setBuffer(buffer));
    }
    prim.setIndices(doc.createAccessor().setType('SCALAR').setArray(g.index.array).setBuffer(buffer));
    scene.addChild(doc.createNode(name).setMesh(doc.createMesh(name).addPrimitive(prim)));
  }
  await doc.transform(meshopt({ encoder: MeshoptEncoder, level: 'high' }));
  await io.write(join(out, label.toLowerCase().replaceAll(' ', '-') + '.glb'), doc);
}

for (const [i, form] of treeForms.entries()) {
  await bake(form.name, ['bark', form.texture, 'moss'], [buildTree(i, true), buildTree(i, false)]);
}
const plants = createJungle(THREE, true, true);
for (const name of ['trillium','oxeye','lupine','iris','campion','poppy','golden','aloe','agave',
  'bromeliad','maranta','heliconia','coneflower']) plants[name] = flowerGeometry(name);
for (const [name, near] of Object.entries(plants)) {
  const mid = near.clone();
  const [indices] = MeshoptSimplifier.simplify(Uint32Array.from(near.index.array), near.attributes.position.array, 3,
    Math.floor(near.index.count * .34 / 3) * 3, .025, ['Prune']);
  mid.setIndex(new THREE.BufferAttribute(Uint16Array.from(indices), 1));
  await bake(name, ['cover'], [[near], [mid]]);
}

const asset = name => join(source, 'assets', name + '.webp');
// Use the standalone scans verbatim, including the openGL normal's samples
// and the leaf cutouts' native resolution and alpha channel.
for (const name of ['bark', 'barknormal', 'ash', 'oak', 'pine']) await copyFile(asset(name), join(out, name + '.webp'));
const credits = await readFile(join(source, 'CREDITS.md'), 'utf8');
const license = credits.match(/### EZ Tree\s+```text\s+([\s\S]+?)\s+```/)[1];
await writeFile(join(out, 'EZ-Tree-LICENSE.txt'), license + '\n');
