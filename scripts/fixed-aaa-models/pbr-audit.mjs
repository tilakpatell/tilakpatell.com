// What a GLB says about its own materials and size, from its JSON chunk alone:
// no WebGL, no decoding of buffers.
//
//   node scripts/fixed-aaa-models/pbr-audit.mjs [--json] <file or folder>...
import { open, readdir, stat } from 'node:fs/promises';
import { basename, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { classifyMaterial } from '../../src/astra/materials/physicalPbrUpgrade.js';

const GLB_MAGIC = 0x46546c67;
const JSON_CHUNK = 0x4e4f534a;
const EXTENSIONS = {
  clearcoat: 'KHR_materials_clearcoat',
  sheen: 'KHR_materials_sheen',
  ior: 'KHR_materials_ior',
  meshopt: 'EXT_meshopt_compression',
  basisu: 'KHR_texture_basisu',
};
// glTF component types whose normalized values stand for -1..1 or 0..1
const NORMALIZED_MAX = { 5120: 127, 5121: 255, 5122: 32767, 5123: 65535 };

/** Takes a whole GLB, or at least its header and JSON chunk. */
export function parseGlbJson(buffer) {
  const data = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer);
  if (data.length < 20 || data.readUInt32LE(0) !== GLB_MAGIC) throw new Error('not a GLB');
  const version = data.readUInt32LE(4);
  if (version !== 2) throw new Error(`GLB version ${version}, expected 2`);
  if (data.readUInt32LE(16) !== JSON_CHUNK) throw new Error('first GLB chunk is not JSON');
  const length = data.readUInt32LE(12);
  if (data.length < 20 + length) throw new Error('GLB JSON chunk is truncated');
  const json = JSON.parse(data.toString('utf8', 20, 20 + length));
  return {
    json,
    version,
    byteLength: data.readUInt32LE(8),
    materials: json.materials ?? [],
    textures: json.textures ?? [],
    images: json.images ?? [],
    extensionsUsed: json.extensionsUsed ?? [],
    meshes: json.meshes ?? [],
    nodes: json.nodes ?? [],
    accessors: json.accessors ?? [],
  };
}

// column-major 4x4, as glTF writes them
function multiply(a, b) {
  const out = new Array(16).fill(0);
  for (let c = 0; c < 4; c += 1) {
    for (let r = 0; r < 4; r += 1) {
      for (let k = 0; k < 4; k += 1) out[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k];
    }
  }
  return out;
}

const IDENTITY = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];

function localMatrix(node) {
  if (node.matrix) return node.matrix;
  const [x, y, z, w] = node.rotation ?? [0, 0, 0, 1];
  const [sx, sy, sz] = node.scale ?? [1, 1, 1];
  const [tx, ty, tz] = node.translation ?? [0, 0, 0];
  return [
    (1 - 2 * (y * y + z * z)) * sx, 2 * (x * y + z * w) * sx, 2 * (x * z - y * w) * sx, 0,
    2 * (x * y - z * w) * sy, (1 - 2 * (x * x + z * z)) * sy, 2 * (y * z + x * w) * sy, 0,
    2 * (x * z + y * w) * sz, 2 * (y * z - x * w) * sz, (1 - 2 * (x * x + y * y)) * sz, 0,
    tx, ty, tz, 1,
  ];
}

function primitiveTriangles(primitive, accessors) {
  const accessor = accessors[primitive.indices ?? primitive.attributes?.POSITION];
  const count = accessor?.count ?? 0;
  const mode = primitive.mode ?? 4;
  if (mode === 4) return Math.floor(count / 3);
  if (mode === 5 || mode === 6) return Math.max(0, count - 2);
  return 0;
}

function growBox(box, accessor, matrix) {
  if (!accessor?.min || !accessor?.max) return;
  const scale = accessor.normalized ? (NORMALIZED_MAX[accessor.componentType] ?? 1) : 1;
  for (let corner = 0; corner < 8; corner += 1) {
    const p = [0, 1, 2].map((i) => ((corner >> i) & 1 ? accessor.max[i] : accessor.min[i]) / scale);
    for (let i = 0; i < 3; i += 1) {
      const v = matrix[i] * p[0] + matrix[4 + i] * p[1] + matrix[8 + i] * p[2] + matrix[12 + i];
      box.min[i] = Math.min(box.min[i], v);
      box.max[i] = Math.max(box.max[i], v);
    }
  }
}

// Triangles and bounds as drawn: each node that names a mesh counts it again.
// A skinned mesh is placed by its bones, which live in the binary chunk, so its
// bounds are the bind-space ones and are marked so.
function measureScene(json) {
  const { nodes = [], meshes = [], accessors = [], scenes = [] } = json;
  const box = { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] };
  let triangles = 0;
  let skinned = false;
  const seen = new Set();
  const addMesh = (mesh, matrix, instances = 1) => {
    for (const primitive of mesh.primitives ?? []) {
      triangles += primitiveTriangles(primitive, accessors) * instances;
      growBox(box, accessors[primitive.attributes?.POSITION], matrix);
    }
  };
  const visit = (index, parent) => {
    const node = nodes[index];
    if (!node || seen.has(index)) return;
    seen.add(index);
    const world = multiply(parent, localMatrix(node));
    if (node.mesh !== undefined) {
      const isSkin = node.skin !== undefined;
      skinned ||= isSkin;
      const instanced = node.extensions?.EXT_mesh_gpu_instancing?.attributes;
      const count = instanced ? accessors[Object.values(instanced)[0]]?.count ?? 1 : 1;
      addMesh(meshes[node.mesh], isSkin ? IDENTITY : world, count);
    }
    for (const child of node.children ?? []) visit(child, world);
  };
  const children = new Set(nodes.flatMap((node) => node.children ?? []));
  const roots = scenes[json.scene ?? 0]?.nodes ?? nodes.map((_, i) => i).filter((i) => !children.has(i));
  for (const root of roots) visit(root, IDENTITY);
  if (!nodes.length) for (const mesh of meshes) addMesh(mesh, IDENTITY);

  const round = (v) => Math.round(v * 1000) / 1000;
  const bbox = Number.isFinite(box.min[0])
    ? { min: box.min.map(round), max: box.max.map(round), size: box.max.map((v, i) => round(v - box.min[i])), skinned }
    : null;
  return { triangles, bbox };
}

function describeMaterial(material, fileIsMirror) {
  const pbr = material.pbrMetallicRoughness ?? {};
  const ext = material.extensions ?? {};
  const name = material.name ?? '';
  const has = {
    baseColor: Boolean(pbr.baseColorTexture ?? ext.KHR_materials_pbrSpecularGlossiness?.diffuseTexture),
    normal: Boolean(material.normalTexture),
    metalRough: Boolean(pbr.metallicRoughnessTexture),
    occlusion: Boolean(material.occlusionTexture),
    emissive: Boolean(material.emissiveTexture),
  };
  const isMirrorMetal = fileIsMirror || classifyMaterial(name) === 'mirror-metal';
  return {
    name,
    has,
    unlit: Boolean(ext.KHR_materials_unlit),
    chromeBug: !ext.KHR_materials_unlit && (pbr.metallicFactor ?? 1) >= 0.99 && (pbr.roughnessFactor ?? 1) <= 0.01
      && !has.metalRough && !isMirrorMetal,
    missingMaps: ['baseColor', 'normal', 'metalRough', 'occlusion'].filter((slot) => !has[slot]),
    // this site names some materials after the texture it binds at run time
    runtimeTexture: /^tex\/.+\.ktx2/i.test(name),
  };
}

export function analyzeGlb(parsed, fileName = '') {
  const fileIsMirror = classifyMaterial(basename(fileName).split('.')[0]) === 'mirror-metal';
  const materials = parsed.materials.map((m) => describeMaterial(m, fileIsMirror));
  const count = (test) => materials.filter(test).length;
  const used = new Set(parsed.extensionsUsed);
  return {
    byteLength: parsed.byteLength,
    ...measureScene(parsed.json),
    materialCount: materials.length,
    textureCount: parsed.textures.length,
    imageCount: parsed.images.length,
    meshCount: parsed.meshes.length,
    nodeCount: parsed.nodes.length,
    accessorCount: parsed.accessors.length,
    skinCount: parsed.json.skins?.length ?? 0,
    animationCount: parsed.json.animations?.length ?? 0,
    extensionsUsed: parsed.extensionsUsed,
    extensions: Object.fromEntries(Object.entries(EXTENSIONS).map(([key, id]) => [key, used.has(id)])),
    coverage: {
      baseColor: count((m) => m.has.baseColor),
      normal: count((m) => m.has.normal),
      metalRough: count((m) => m.has.metalRough),
      occlusion: count((m) => m.has.occlusion),
      emissive: count((m) => m.has.emissive),
    },
    chromeBugs: count((m) => m.chromeBug),
    missingBaseColor: count((m) => !m.has.baseColor),
    missingNormal: count((m) => !m.has.normal),
    missingOrm: count((m) => !m.has.metalRough),
    missingAo: count((m) => !m.has.occlusion),
    flatOrUnlit: count((m) => m.unlit),
    runtimeTextures: count((m) => m.runtimeTexture),
    materials,
  };
}

export async function auditGlbFile(filePath) {
  const handle = await open(filePath, 'r');
  try {
    const header = Buffer.alloc(20);
    await handle.read(header, 0, 20, 0);
    const { size } = await stat(filePath);
    const length = header.readUInt32LE(0) === GLB_MAGIC ? Math.min(header.readUInt32LE(12), size - 20) : 0;
    const data = Buffer.alloc(20 + length);
    await handle.read(data, 0, data.length, 0);
    return { path: filePath, bytes: size, ...analyzeGlb(parseGlbJson(data), filePath) };
  } finally {
    await handle.close();
  }
}

/** Every .glb under a folder; one that cannot be read is listed with its error. */
export async function auditGlbDirectory(dirPath) {
  const entries = await readdir(dirPath, { withFileTypes: true, recursive: true });
  const files = entries
    .filter((e) => e.isFile() && e.name.toLowerCase().endsWith('.glb'))
    .map((e) => join(e.parentPath, e.name))
    .sort();
  const out = [];
  for (const file of files) {
    try {
      out.push(await auditGlbFile(file));
    } catch (error) {
      out.push({ path: file, error: error.message });
    }
  }
  return out;
}

const COLUMNS = ['bytes', 'triangles', 'materialCount', 'chromeBugs', 'missingNormal', 'missingOrm', 'flatOrUnlit'];

function table(results) {
  const rows = [['file', ...COLUMNS], ...results.map((r) => (r.error
    ? [r.path, r.error]
    : [r.path, ...COLUMNS.map((c) => String(r[c]))]))];
  const widths = rows[0].map((_, i) => Math.max(...rows.map((row) => (row[i] ?? '').length)));
  return rows.map((row) => row.map((cell, i) => cell.padEnd(widths[i])).join('  ').trimEnd()).join('\n');
}

async function main(argv) {
  const paths = argv.filter((a) => a !== '--json');
  if (!paths.length) throw new Error('usage: pbr-audit.mjs [--json] <file or folder>...');
  const results = [];
  for (const path of paths) {
    if ((await stat(path)).isDirectory()) results.push(...await auditGlbDirectory(path));
    else results.push(await auditGlbFile(path));
  }
  console.log(argv.includes('--json') ? JSON.stringify(results, null, 2) : table(results));
  if (results.some((r) => r.error)) process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main(process.argv.slice(2)).catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
