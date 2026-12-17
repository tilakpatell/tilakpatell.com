// The ships' light, baked ahead of time on the card: ambient occlusion, sky
// visibility and bent normals on a second UV set, for the light a ship cannot
// work out while it flies (docs/decisions/2026-12-16-made-ahead-of-time-with-the-best-tool.md).
// Direct sun is never baked: the ships turn under it.
//
//   node scripts/ship-light-bake.mjs unwrap <ship>   the second UV set and the bake's input, in the work folder
//                                                    (each chart packed by its shape; --rects by its rectangle, quicker and coarser)
//   node scripts/ship-light-bake.mjs bake <ship>     Blender's Cycles on the card (scripts/blender/ships/bake_ship_light.py)
//   node scripts/ship-light-bake.mjs cut <ship>      16-bit masters → each level's WebP and the bake's JSON, under public/
//   node scripts/ship-light-bake.mjs uv <ship>       TEXCOORD_1 into the ship's files, everything else read back unchanged
//   node scripts/ship-light-bake.mjs check <ship>    the files carry the unwrap, and nothing else changed
//
// Options: --work <folder> (default C:/houdini-ships/light-bakes, or $SHIP_LIGHT_WORK), --size <texels>
// (a lighter trial: the unwrap is packed for SHIPS' size whatever is baked), --samples <n>, --blender <exe>.
// The unwrap (scripts/lib/ship-bake.mjs) splits no vertex, so a per-vertex bake and a signature keyed to the
// file's order stay valid. The work folder holds the input, the raw passes and the 16-bit masters; only
// the WebP cuts and the JSON go under public/, and scripts/assets-publish.mjs takes the WebP to the bucket.
// On the shared PC: take a place under C:\houdini-space\ (gpu.lock, gpu-2.lock, gpu-3.lock) before `bake`.

import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { constants, setPriority } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { parseArgs } from './lib/args.mjs';
import sharp from 'sharp';
import { bentNormal, cut, dilate, dither, raster, unwrap } from './lib/ship-bake.mjs';
import { hullSignature, placed } from './destroyer-ao.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

// ship → its files (the first is the one baked; every one gets the same UV set), the meshes
// that take the bake, where the maps go, and the bake's sizes and reaches (m)
export const SHIPS = {
  destroyer: {
    files: ['public/models/imperial/star-destroyer.glb', 'public/models/imperial/star-destroyer.lo.glb'],
    targets: ['Hull'],
    out: 'public/ship-light/destroyer',
    name: 'hull',
    size: 8192,
    levels: { ultra: 8192, high: 4096, mid: 2048, low: 1024 },
    // (packed in cells of 2 texels, 4 cells clear: 8 texels between charts at 8K, one at 1K)
    cell: 2,
    gap: 4,
    // metres a texel to try packing by shape, finest first (0.33 does not fit);
    // by rectangles (--rects) it reaches 0.45
    tries: [0.35, 0.37, 0.4],
    reach: { ao: 24, contact: 3 },
  },
};

export async function loadScene(file) {
  const bytes = readFileSync(join(ROOT, file));
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  loader.register(() => ({ name: 'EXT_texture_webp', loadTexture: async () => null }));
  const { scene } = await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length), '');
  scene.updateMatrixWorld(true);
  return scene;
}

const join3 = (parts, key) => {
  const out = new Float32Array(parts.reduce((n, p) => n + p[key].length, 0));
  let at = 0;
  for (const p of parts) out.set(p[key], (at += p[key].length) - p[key].length);
  return out;
};
const joinIndex = (parts) => {
  const out = new Uint32Array(parts.reduce((n, p) => n + p.index.length, 0));
  let at = 0, base = 0;
  for (const p of parts) {
    for (let i = 0; i < p.index.length; i++) out[at++] = p.index[i] + base;
    base += p.positions.length / 3;
  }
  return out;
};

// The meshes that take the bake, in the file's metre frame, and everything
// else as what shades them: every instance placed, the emitters too (a port
// is a box on the plate whatever it gives off).
export function gather(root, targets) {
  const mine = [], others = [];
  root.traverse((o) => {
    if (!o.isMesh) return;
    (targets.includes(o.name) && !o.isInstancedMesh ? mine : others).push(placed(o));
  });
  if (mine.length !== targets.length) throw new Error(`not every target is a plain mesh in the file: ${targets.join(', ')}`);
  mine.sort((a, b) => targets.indexOf(a.mesh.name) - targets.indexOf(b.mesh.name));
  return {
    target: { positions: join3(mine, 'positions'), normals: join3(mine, 'normals'), index: joinIndex(mine), parts: mine.map((p) => ({ name: p.mesh.name, vertices: p.positions.length / 3 })) },
    occluders: { positions: join3(others, 'positions'), index: joinIndex(others) },
  };
}

// Turn each target triangle to face the way its corners' normals do: Cycles
// bakes the side a face's winding gives, three draws the normals.
export function windLikeNormals({ positions, normals, index }) {
  const out = Uint32Array.from(index);
  let turned = 0;
  for (let t = 0; t < out.length / 3; t++) {
    const [a, b, c] = [out[3 * t], out[3 * t + 1], out[3 * t + 2]];
    const u = [0, 1, 2].map((k) => positions[3 * b + k] - positions[3 * a + k]);
    const v = [0, 1, 2].map((k) => positions[3 * c + k] - positions[3 * a + k]);
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    let d = 0;
    for (const i of [a, b, c]) d += n[0] * normals[3 * i] + n[1] * normals[3 * i + 1] + n[2] * normals[3 * i + 2];
    if (d < 0) {
      out[3 * t + 1] = c;
      out[3 * t + 2] = b;
      turned++;
    }
  }
  return { index: out, turned };
}

// One file for the bake: a JSON line padded to four bytes, then the arrays it names.
export function bundle(header, arrays) {
  const names = Object.keys(arrays);
  let offset = 0;
  const table = {};
  for (const k of names) {
    table[k] = { offset, length: arrays[k].length, type: arrays[k] instanceof Uint32Array ? 'u32' : 'f32' };
    offset += arrays[k].byteLength;
  }
  let text = JSON.stringify({ ...header, arrays: table });
  text += ' '.repeat((4 - ((text.length + 1) % 4)) % 4) + '\n';
  return Buffer.concat([Buffer.from(text), ...names.map((k) => Buffer.from(arrays[k].buffer, arrays[k].byteOffset, arrays[k].byteLength))]);
}

const workOf = (ship, work) => join(work, ship);

async function doUnwrap(ship, row, work, { rects }) {
  const root = await loadScene(row.files[0]);
  const { target, occluders } = gather(root, row.targets);
  const t0 = Date.now();
  const mesh = { positions: target.positions, index: target.index };
  const options = { size: row.size, cell: row.cell, gap: row.gap };
  let made = null;
  if (rects) made = unwrap(mesh, options);
  for (const m of rects ? [] : row.tries) {
    try {
      made = unwrap(mesh, { ...options, shapes: true, scale: 1 / m });
      break;
    } catch {
      console.log(`${ship}: no fit at ${m} m a texel`);
    }
  }
  if (!made) throw new Error(`${ship}: no fit at any of ${row.tries.join(', ')} m a texel`);
  const { uv, report } = made;
  const { index, turned } = windLikeNormals(target);
  const dir = workOf(ship, work);
  mkdirSync(dir, { recursive: true });
  const header = { ship, size: row.size, gutter: row.cell * row.gap, reach: row.reach, parts: target.parts, report: { ...report, turned } };
  writeFileSync(join(dir, 'input.bin'), bundle(header, { positions: target.positions, normals: target.normals, uv, index, occluderPositions: occluders.positions, occluderIndex: occluders.index }));
  writeFileSync(join(dir, 'uv1.bin'), Buffer.from(uv.buffer));
  writeFileSync(join(dir, 'unwrap.json'), `${JSON.stringify(header, null, 2)}\n`);
  console.log(`${ship}: ${target.index.length / 3} triangles to bake, ${occluders.index.length / 3} shading them; ${report.charts} charts (${report.folds} not flat), ${report.metresPerTexel.toFixed(3)} m a texel at ${row.size}, ${(report.fill * 100).toFixed(1)}% filled, ${report.overlap} texels overlapping, ${turned} faces turned; ${((Date.now() - t0) / 1000).toFixed(1)} s`);
}

function doBake(ship, row, work, { size, samples, blender, passes }) {
  const dir = workOf(ship, work);
  if (!existsSync(join(dir, 'input.bin'))) throw new Error(`${ship}: run unwrap first`);
  const script = join(ROOT, 'scripts/blender/ships/bake_ship_light.py');
  const args = ['-b', '--factory-startup', '-t', '4', '-P', script, '--', join(dir, 'input.bin'), join(dir, `raw-${size}`), String(size), String(samples), ...(passes ? [passes] : [])];
  return new Promise((resolve, reject) => {
    const child = spawn(blender, args, { stdio: 'inherit', env: { ...process.env, OMP_NUM_THREADS: '4', OPENBLAS_NUM_THREADS: '4' } });
    try {
      setPriority(child.pid, constants.priority.PRIORITY_BELOW_NORMAL);
    } catch {
      // (a priority refused leaves the bake running as it is)
    }
    child.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`Blender exited ${code}`))));
  });
}

// the bundle back: its header and its arrays
export function unbundle(buf) {
  const nl = buf.indexOf(10);
  const header = JSON.parse(buf.subarray(0, nl).toString());
  const arrays = {};
  for (const [k, { offset, length, type }] of Object.entries(header.arrays)) {
    const at = buf.byteOffset + nl + 1 + offset;
    const copy = buf.buffer.slice(at, at + length * 4);
    arrays[k] = type === 'u32' ? new Uint32Array(copy) : new Float32Array(copy);
  }
  return { header, arrays };
}

const u16 = (file, channels, size) => {
  const b = readFileSync(file);
  if (b.length !== size * size * channels * 2) throw new Error(`${file}: ${b.length} bytes, not ${size}² × ${channels} × 2`);
  return new Uint16Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
};
const planes = (data, channels) => Array.from({ length: channels }, (_, c) => {
  const out = new Float32Array(data.length / channels);
  for (let i = 0; i < out.length; i++) out[i] = data[i * channels + c] / 65535;
  return out;
});
const interleave = (chans, map) => {
  const n = chans[0].length, out = new Uint8Array(n * chans.length);
  chans.forEach((ch, c) => {
    const q = map(ch);
    for (let i = 0; i < n; i++) out[i * chans.length + c] = q[i];
  });
  return out;
};

// The bake's passes → the light (R ambient occlusion, G sky visibility, B contact occlusion) and the bent normal,
// at every level, from the masters: averaged over baked texels only, the gutter filled again at each level's own
// size, dithered to 8 bits, lossless WebP. The 16-bit masters stay in the work folder.
async function doCut(ship, row, work, { size }) {
  const dir = workOf(ship, work), raw = join(dir, `raw-${size}`);
  const bake = JSON.parse(readFileSync(join(raw, 'bake.json'), 'utf8'));
  const S = bake.size;
  const { header, arrays } = unbundle(readFileSync(join(dir, 'input.bin')));
  const ids = raster(arrays.uv, arrays.index, S);
  const has = new Uint8Array(S * S);
  for (let k = 0; k < ids.length; k++) has[k] = ids[k] ? 1 : 0;
  const [ao] = planes(u16(join(raw, 'ao.u16'), 1, S), 1);
  const [contact] = planes(u16(join(raw, 'contact.u16'), 1, S), 1);
  const [sky] = planes(u16(join(raw, 'sky.u16'), 1, S), 1);
  const skydir = planes(u16(join(raw, 'skydir.u16'), 3, S), 3);
  const normal = planes(u16(join(raw, 'normal.u16'), 3, S), 3);
  const bent = [new Float32Array(S * S), new Float32Array(S * S), new Float32Array(S * S)];
  let fallback = 0;
  for (let k = 0; k < S * S; k++) {
    if (!has[k]) continue;
    const n = [2 * normal[0][k] - 1, 2 * normal[1][k] - 1, 2 * normal[2][k] - 1];
    const b = bentNormal([skydir[0][k], skydir[1][k], skydir[2][k]], sky[k], n);
    if (b === n) fallback++;
    for (let c = 0; c < 3; c++) bent[c][k] = b[c];
  }
  const out = join(ROOT, row.out);
  mkdirSync(out, { recursive: true });
  mkdirSync(join(dir, 'masters'), { recursive: true });
  const to16 = (chans, map) => {
    const n = chans[0].length, o = new Uint16Array(n * 3);
    chans.forEach((ch, c) => { for (let i = 0; i < n; i++) o[i * 3 + c] = Math.round(Math.min(1, Math.max(0, map(ch[i]))) * 65535); });
    return o;
  };
  const files = {};
  const stats = { baked: has.reduce((a, b) => a + b, 0), fallback };
  for (const [level, L] of Object.entries(row.levels)) {
    if (L > S) continue;
    const factor = S / L;
    let values, h;
    if (factor === 1) [values, h] = [[ao, sky, contact, ...bent].map((a) => Float32Array.from(a)), Uint8Array.from(has)];
    else ({ values, has: h } = cut([ao, sky, contact, ...bent], has, S, factor));
    // (an average of unit normals is shorter than one)
    for (let k = 0; k < L * L; k++) {
      const l = Math.hypot(values[3][k], values[4][k], values[5][k]);
      if (l > 0) for (const c of [3, 4, 5]) values[c][k] /= l;
    }
    dilate(values, h, L, 4 * Math.max(1, (row.cell * row.gap * L) / row.size));
    for (let k = 0; k < L * L; k++) {
      if (h[k]) continue;
      values[0][k] = values[1][k] = values[2][k] = 1;
      values[3][k] = values[4][k] = values[5][k] = 0;
    }
    const light = interleave(values.slice(0, 3), (ch) => dither(ch, L));
    const bentBytes = interleave(values.slice(3), (ch) => dither(ch.map((v) => 0.5 + 0.5 * v), L));
    const name = (kind) => `${row.name}-${kind}-${L}.webp`;
    await sharp(light, { raw: { width: L, height: L, channels: 3 } }).webp({ lossless: true, effort: 6 }).toFile(join(out, name('light')));
    await sharp(bentBytes, { raw: { width: L, height: L, channels: 3 } }).webp({ lossless: true, effort: 6 }).toFile(join(out, name('bent')));
    files[level] = { size: L, light: name('light'), bent: name('bent') };
    if (factor === 1) {
      await sharp(to16(values.slice(0, 3), (v) => v), { raw: { width: L, height: L, channels: 3 } }).toColourspace('rgb16').png({ compressionLevel: 6 }).toFile(join(dir, 'masters', `${row.name}-light-${L}-16bit.png`));
      await sharp(to16(values.slice(3), (v) => 0.5 + 0.5 * v), { raw: { width: L, height: L, channels: 3 } }).toColourspace('rgb16').png({ compressionLevel: 6 }).toFile(join(dir, 'masters', `${row.name}-bent-${L}-16bit.png`));
    }
    console.log(`${level}: ${L}² written`);
  }
  const signature = hullSignature(await loadScene(row.files[0]));
  const meta = {
    version: 1,
    ship,
    signature,
    uv: 'TEXCOORD_1',
    meshes: row.targets,
    light: { encoding: 'linear, 8 bits a channel', r: `ambient occlusion, cosine-weighted, reaching ${row.reach.ao} m`, g: 'sky visibility, cosine-weighted, unlimited reach', b: `contact occlusion, cosine-weighted, reaching ${row.reach.contact} m` },
    bent: { encoding: '0.5 + 0.5·n, unit length', space: 'the model’s frame (the meshes’ nodes carry no rotation)' },
    orientation: 'glTF (flipY false)',
    levels: files,
    unwrap: { charts: header.report.charts, metresPerTexel: +header.report.metresPerTexel.toFixed(4), gutter: header.gutter, at: header.size },
    bake: { samples: bake.samples, seconds: bake.seconds, blender: bake.blender, device: bake.device, baked: stats.baked, bentFallback: stats.fallback },
  };
  writeFileSync(join(out, `${row.name}-light.json`), `${JSON.stringify(meta, null, 2)}\n`);
  console.log(`${ship}: ${stats.baked} texels baked at ${S}, ${stats.fallback} took the surface's normal for the bent one`);
}

let io;
async function gltfIO() {
  await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]);
  io ??= new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
  return io;
}

// Everything a file is but its second UV sets: the nodes and their places, every primitive's index and
// attributes (their numbers and their types), the instances, the materials and their images. Two files with
// the same fingerprint draw the same ship with the same colour.
export async function fingerprint(bytes, { without = ['TEXCOORD_1'] } = {}) {
  const doc = await (await gltfIO()).readBinary(new Uint8Array(bytes));
  const hash = createHash('sha256');
  const put = (x) => hash.update(typeof x === 'string' ? x : JSON.stringify(x));
  const array = (a) => (a ? [a.getType(), a.getComponentType(), a.getNormalized(), createHash('sha256').update(Buffer.from(a.getArray().buffer, a.getArray().byteOffset, a.getArray().byteLength)).digest('hex')] : null);
  const root = doc.getRoot();
  for (const n of root.listNodes()) {
    put([n.getName(), n.getTranslation(), n.getRotation(), n.getScale(), n.getMesh()?.getName() ?? null, n.listChildren().map((c) => c.getName())]);
    const inst = n.getExtension('EXT_mesh_gpu_instancing');
    if (inst) for (const k of inst.listSemantics()) put([k, array(inst.getAttribute(k))]);
  }
  for (const m of root.listMeshes())
    for (const p of m.listPrimitives()) {
      put([m.getName(), p.getMode(), p.getMaterial()?.getName() ?? null, array(p.getIndices())]);
      for (const k of p.listSemantics().filter((k) => !without.includes(k)).sort()) put([k, array(p.getAttribute(k))]);
    }
  const image = (t) => (t ? [t.getName(), t.getMimeType(), createHash('sha256').update(Buffer.from(t.getImage())).digest('hex')] : null);
  const info = (i) => (i ? [i.getTexCoord(), i.getWrapS(), i.getWrapT(), i.getMinFilter(), i.getMagFilter()] : null);
  for (const m of root.listMaterials()) {
    put([m.getName(), m.getBaseColorFactor(), m.getEmissiveFactor(), m.getMetallicFactor(), m.getRoughnessFactor(), m.getAlphaMode(), m.getAlphaCutoff(), m.getDoubleSided(), m.getNormalScale(), m.getOcclusionStrength()]);
    put([image(m.getBaseColorTexture()), info(m.getBaseColorTextureInfo()), image(m.getNormalTexture()), info(m.getNormalTextureInfo()), image(m.getMetallicRoughnessTexture()), info(m.getMetallicRoughnessTextureInfo()), image(m.getOcclusionTexture()), info(m.getOcclusionTextureInfo()), image(m.getEmissiveTexture()), info(m.getEmissiveTextureInfo())]);
    put(m.listExtensions().map((e) => [e.extensionName, JSON.stringify(e)]));
  }
  put(root.listExtensionsUsed().map((e) => e.extensionName).sort());
  return hash.digest('hex');
}

// The unwrap into each of the ship's files as TEXCOORD_1 on its targets, float32; each file read back and held
// to its fingerprint before it is written.
async function doUv(ship, row, work) {
  const { header, arrays } = unbundle(readFileSync(join(workOf(ship, work), 'input.bin')));
  const gltf = await gltfIO();
  for (const file of row.files) {
    const path = join(ROOT, file);
    const before = readFileSync(path);
    const doc = await gltf.readBinary(new Uint8Array(before));
    let at = 0;
    for (const part of header.parts) {
      const node = doc.getRoot().listNodes().find((n) => n.getName() === part.name);
      const prims = node?.getMesh()?.listPrimitives() ?? [];
      if (prims.length !== 1 || prims[0].getAttribute('POSITION').getCount() !== part.vertices) throw new Error(`${file}: ${part.name} is not the mesh that was unwrapped`);
      const uv = arrays.uv.slice(2 * at, 2 * (at + part.vertices));
      at += part.vertices;
      const old = prims[0].getAttribute('TEXCOORD_1');
      const accessor = doc.createAccessor(`${part.name} light UV`).setType('VEC2').setArray(uv).setBuffer(prims[0].getAttribute('POSITION').getBuffer());
      prims[0].setAttribute('TEXCOORD_1', accessor);
      old?.dispose();
    }
    const after = Buffer.from(await gltf.writeBinary(doc));
    if ((await fingerprint(after)) !== (await fingerprint(before))) throw new Error(`${file}: writing the UV set changed something else`);
    writeFileSync(path, after);
    console.log(`${file}: ${before.length} → ${after.length} bytes, TEXCOORD_1 on ${header.parts.map((p) => p.name).join(', ')}`);
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [command, ship] = process.argv.slice(2).filter((a) => !a.startsWith('--'));
  const opts = parseArgs(process.argv.slice(2));
  const row = SHIPS[ship];
  if (!row) throw new Error(`which ship? ${Object.keys(SHIPS).join(', ')}`);
  const work = opts.work ?? process.env.SHIP_LIGHT_WORK ?? 'C:/houdini-ships/light-bakes';
  if (command === 'unwrap') await doUnwrap(ship, row, work, { rects: opts.rects === true });
  else if (command === 'bake')
    await doBake(ship, row, work, { size: Number(opts.size ?? row.size), samples: Number(opts.samples ?? 4096), passes: opts.passes, blender: opts.blender ?? 'C:/Program Files/Blender Foundation/Blender 5.2/blender.exe' });
  else if (command === 'uv') await doUv(ship, row, work);
  else if (command === 'cut') await doCut(ship, row, work, { size: Number(opts.size ?? row.size) });
  else throw new Error(`unwrap, bake, cut, uv or check: not ${command}`);
}
