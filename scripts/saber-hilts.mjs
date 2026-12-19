// The two saber fighters' hilts, made and packed: Blender models each by hand
// in code (scripts/blender/saber-hilts.py, its maps at --tex by twice it for
// the turned steel), and this packs what it writes as every model on the site
// is packed (docs/stack/assets-pipeline.md: welded, deduplicated, its empty
// `emitter` node kept, meshopt-compressed) into public/models/seven-forms/
// hilt-<which>.glb, then checks what it wrote: an `emitter` node at the top of
// a hilt 0.29 m long down +y and 0.04 m across where a hand holds it, under
// BUDGET bytes. The runtime seats it on a blade (src/lib/three/saberHilt.js).
//
//   node scripts/saber-hilts.mjs [--which vader|duelist] [--tex 1024] [--blender <exe>] [--raw <dir>]
//   node scripts/saber-hilts.mjs check     the shipped files, checked
//
//   BUDGET: bytes a packed hilt may weigh
//   pack(input) → Promise<Uint8Array>   a raw GLB's bytes packed
//   measure(bytes) → Promise<{ bytes, length, across, emitter: [x, y, z] | null, triangles, meshopt }>
//   problems(m) → string[]   what is wrong with a measured hilt (none: it ships)

import { NodeIO, getBounds } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, meshopt, prune, weld } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = resolve(HERE, '../public/models/seven-forms');
export const WHICH = Object.freeze(['vader', 'duelist']);
export const BUDGET = 750 * 1024;
const BLENDER = 'C:/Program Files/Blender Foundation/Blender 5.2/blender.exe';

async function io() {
  await MeshoptDecoder.ready;
  await MeshoptEncoder.ready;
  return new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
}

export async function pack(input) {
  const rw = await io();
  const doc = await rw.readBinary(input);
  // (keepLeaves: the `emitter` empty is a leaf with no mesh, and the one node the runtime seats the hilt by)
  await doc.transform(dedup(), weld(), prune({ keepLeaves: true }), meshopt({ encoder: MeshoptEncoder, level: 'high' }));
  return rw.writeBinary(doc);
}

export async function measure(bytes) {
  const rw = await io();
  const doc = await rw.readBinary(bytes);
  const root = doc.getRoot();
  const scene = root.getDefaultScene() ?? root.listScenes()[0];
  const box = getBounds(scene);
  const emitter = root.listNodes().find((n) => n.getName() === 'emitter');
  let triangles = 0;
  for (const m of root.listMeshes()) for (const p of m.listPrimitives()) triangles += (p.getIndices()?.getCount() ?? p.getAttribute('POSITION').getCount()) / 3;
  return {
    bytes: bytes.byteLength,
    length: box.max[1] - box.min[1],
    across: Math.max(box.max[0] - box.min[0], box.max[2] - box.min[2]),
    emitter: emitter ? emitter.getWorldTranslation() : null,
    top: box.max[1],
    triangles,
    meshopt: root.listExtensionsUsed().some((e) => e.extensionName === 'EXT_meshopt_compression'),
  };
}

export function problems(m) {
  const out = [];
  if (m.bytes > BUDGET) out.push(`${m.bytes} bytes, over ${BUDGET}`);
  if (!m.meshopt) out.push('not meshopt-compressed');
  if (!m.emitter) out.push('no emitter node');
  else {
    if (Math.hypot(m.emitter[0], m.emitter[2]) > 1e-4) out.push('emitter off the hilt’s axis');
    if (Math.abs(m.emitter[1] - m.top) > 0.002) out.push(`emitter ${m.emitter[1].toFixed(4)} m, not at the top (${m.top.toFixed(4)} m)`);
  }
  if (Math.abs(m.length - 0.29) > 0.004) out.push(`${m.length.toFixed(4)} m long, not 0.29`);
  // (across its widest: the emitter's crown and the clamp's plates stand out past the 0.04 m a hand holds)
  if (m.across < 0.039 || m.across > 0.07) out.push(`${m.across.toFixed(4)} m across`);
  return out;
}

function arg(name, fallback) {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
}

async function check() {
  let bad = 0;
  for (const which of WHICH) {
    const m = await measure(readFileSync(join(OUT, `hilt-${which}.glb`)));
    const p = problems(m);
    bad += p.length;
    console.log(`hilt-${which}.glb: ${(m.bytes / 1024).toFixed(0)} KB, ${m.triangles} triangles, ${m.length.toFixed(4)} m by ${m.across.toFixed(4)} m${p.length ? `: ${p.join('; ')}` : ', fine'}`);
  }
  process.exitCode = bad ? 1 : 0;
}

async function make() {
  const tex = Number(arg('tex', 1024));
  const blender = arg('blender', BLENDER);
  const raw = arg('raw', join(tmpdir(), 'saber-hilts'));
  mkdirSync(raw, { recursive: true });
  const only = arg('which', null);
  for (const which of only ? [only] : WHICH) {
    const rawFile = join(raw, `hilt-${which}.raw.glb`);
    if (!existsSync(blender)) throw new Error(`no Blender at ${blender} (--blender <exe>)`);
    const run = spawnSync(blender, ['-b', '--python-exit-code', '1', '-P', join(HERE, 'blender/saber-hilts.py'), '--', '--which', which, '--out', rawFile, '--tex', String(tex)], { encoding: 'utf8' });
    if (run.status !== 0) throw new Error(`Blender failed on ${which}:\n${run.stdout}\n${run.stderr}`);
    const packed = await pack(readFileSync(rawFile));
    const m = await measure(packed);
    const p = problems(m);
    if (p.length) throw new Error(`hilt-${which}: ${p.join('; ')}`);
    writeFileSync(join(OUT, `hilt-${which}.glb`), packed);
    console.log(`hilt-${which}.glb: ${(readFileSync(rawFile).byteLength / 1024).toFixed(0)} KB raw → ${(m.bytes / 1024).toFixed(0)} KB, ${m.triangles} triangles, ${m.length.toFixed(4)} m`);
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  await (process.argv[2] === 'check' ? check() : make());
}
