// node scripts/destroyer-ao.mjs
// Trace the owner's two identical Imperial II meshes once, including the
// thousands of instanced parts lining the galleries. Keep the bake beside
// the loader so the original model and the cut made from it stay untouched.
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { MeshoptDecoder } from 'meshoptimizer';
import { Matrix3, Matrix4, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { aoLevel, bakeOcclusion, buildBVH, RAYS, REACH } from '../src/lib/three/light/aoBake.js';

export async function hullGeometry(cut = '') {
  const bytes = await readFile(new URL(`../public/models/imperial/star-destroyer${cut}.glb`, import.meta.url));
  // Three's vertex order, quantisation and instances. No image decoding in Node.
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  loader.register(() => ({ name: 'EXT_texture_webp', loadTexture: async () => null }));
  const { scene } = await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length), '');
  scene.updateMatrixWorld(true);
  return scene;
}

// Catch a re-export with the same counts but reordered corners in either cut.
export function hullSignature(root) {
  const hash = createHash('sha256');
  root.traverse((o) => {
    if (!o.isMesh) return;
    const { index, attributes } = o.geometry;
    hash.update(o.name).update(JSON.stringify(o.matrixWorld.elements));
    for (const a of [index, attributes.position, attributes.normal, o.instanceMatrix]) if (a) hash.update(a.array);
  });
  return hash.digest('hex');
}

// Each part in the file's metre frame. A box in a trench and one on the
// bridge have the same vertices but quite different views of the sky.
export function placed(mesh) {
  const { position, normal } = mesh.geometry.attributes;
  // (a mesh with no index draws its corners in order)
  const ids = mesh.geometry.index?.array ?? Uint32Array.from({ length: position.count }, (_, i) => i);
  const copies = mesh.isInstancedMesh ? mesh.count : 1;
  const positions = new Float32Array(copies * position.count * 3);
  const normals = new Float32Array(positions.length);
  const index = new Uint32Array(ids.length * copies);
  const v = new Vector3(), m = new Matrix4(), nm = new Matrix3();
  for (let i = 0; i < copies; i++) {
    if (mesh.isInstancedMesh) {
      mesh.getMatrixAt(i, m);
      m.premultiply(mesh.matrixWorld);
    } else m.copy(mesh.matrixWorld);
    nm.getNormalMatrix(m);
    const base = i * position.count;
    for (let j = 0; j < position.count; j++) {
      v.fromBufferAttribute(position, j).applyMatrix4(m).toArray(positions, (base + j) * 3);
      v.fromBufferAttribute(normal, j).applyNormalMatrix(nm).toArray(normals, (base + j) * 3);
    }
    for (let j = 0; j < ids.length; j++) index[i * ids.length + j] = base + ids[j];
  }
  return { mesh, positions, normals, index };
}

export function bakeHull(root) {
  const parts = [];
  root.traverse((o) => {
    if (o.isMesh && !o.material.emissive.getHex()) parts.push(placed(o));
  });
  const tris = new Float32Array(parts.reduce((n, p) => n + p.index.length * 3, 0));
  let at = 0;
  for (const { positions, index } of parts) {
    for (const i of index) {
      tris[at++] = positions[3 * i];
      tris[at++] = positions[3 * i + 1];
      tris[at++] = positions[3 * i + 2];
    }
  }
  const bvh = buildBVH(tris);
  const rows = [], bytes = [];
  let mean;
  for (const { mesh, positions, normals, index } of parts) {
    // One byte per corner on the shell, one per small part in a gallery.
    // Eight rays at each of at least 24 corners for those small parts.
    const instanced = !!mesh.isInstancedMesh;
    const samples = bakeOcclusion({ bvh, points: positions, normals, reach: 1600 * REACH, rays: instanced ? 8 : RAYS });
    const n = instanced ? mesh.geometry.attributes.position.count : 1;
    const data = Buffer.alloc(samples.length / n);
    for (let i = 0; i < data.length; i++) {
      let sum = 0;
      for (let j = 0; j < n; j++) sum += samples[i * n + j];
      data[i] = Math.round(255 * sum / n);
    }
    rows.push({ name: mesh.name, instanced, count: data.length });
    bytes.push(data);
    // One lift for the whole ship, measured on the continuous skin. A
    // recessed gallery should stay darker than an exposed plate.
    if (mesh.name === 'Hull') mean = aoLevel({ positions, index, occlusion: samples }).mean;
  }
  if (!mean) throw new Error('The hull was not baked');
  const header = { signature: hullSignature(root), mean, rows };
  return Buffer.concat([Buffer.from(JSON.stringify(header) + '\n'), ...bytes]);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const hull = await hullGeometry();
  if (hullSignature(hull) !== hullSignature(await hullGeometry('.lo'))) throw new Error('The two cuts differ in geometry');
  const data = bakeHull(hull);
  await writeFile(new URL('../src/lib/three/destroyerAO.bin', import.meta.url), data);
  console.log(data.subarray(0, data.indexOf(10)).toString(), data.length, 'bytes');
}
