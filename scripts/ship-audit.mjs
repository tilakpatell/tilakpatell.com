// One row per ship file the site serves: which PBR maps it binds and at what
// size, their encoding, its vertex colours and UVs, and what it lacks.
// The ships are the galaxy's table (docs/superpowers/evidence/bucket-best/rows.json,
// from scripts/bucket-best-rows.mjs) and the ships you fly (lib/heroFile.js's,
// the Imperial set). Files only published to the bucket are read from
// lab/assets/ when fetched there, else listed as not read.
//
//   node scripts/ship-audit.mjs [--out docs/superpowers/evidence/ship-pbr/audit.tsv]
//   shipFiles() → [{ kind, level, url }]; auditFile(path) → the row's numbers (ship-audit.test.mjs)

import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import { existsSync, readdirSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SLOTS = { baseColor: 'getBaseColorTexture', normal: 'getNormalTexture', metalRough: 'getMetallicRoughnessTexture', occlusion: 'getOcclusionTexture', emissive: 'getEmissiveTexture' };
// glTF's own rule: colour and emissive are sRGB, the rest linear (three's GLTFLoader sets them so)
const SPACE = { baseColor: 'sRGB', emissive: 'sRGB', normal: 'linear', metalRough: 'linear', occlusion: 'linear' };

export function shipFiles(root = ROOT) {
  const rows = JSON.parse(readFileSync(join(root, 'docs/superpowers/evidence/bucket-best/rows.json'), 'utf8')).filter((r) => r.group === 'galaxy');
  const out = [];
  const seen = new Set();
  const add = (kind, level, url) => {
    if (!url || seen.has(url)) return;
    seen.add(url);
    out.push({ kind, level, url });
  };
  for (const r of rows) for (const l of ['max', 'ultra', 'high', 'mid', 'low']) add(r.kind, l, r[l]);
  add('falcon', 'high', '/models/universe/arrivals/falcon.glb');
  add('falcon', 'low', '/models/universe/arrivals/falcon-sm.glb');
  for (const f of readdirSync(join(root, 'public/models/imperial')).filter((f) => /\.glb$/.test(f))) add(f.split('.')[0], /\.far\./.test(f) ? 'far' : /\.lo\./.test(f) ? 'low' : 'high', `/models/imperial/${f}`);
  add('rv', 'ultra', '/models/universe/rv-wings.hq.glb');
  add('rv', 'high', '/models/universe/rv-wings.glb');
  return out;
}

let io;
async function reader() {
  await MeshoptDecoder.ready;
  io ??= new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
  return io;
}

export async function auditFile(path) {
  const root = (await (await reader()).read(path)).getRoot();
  const maps = {};
  const mime = new Set();
  for (const m of root.listMaterials()) {
    for (const [slot, get] of Object.entries(SLOTS)) {
      const t = m[get]();
      if (!t) continue;
      const [w, h] = t.getSize() ?? [0, 0];
      maps[slot] = Math.max(maps[slot] ?? 0, w, h);
      mime.add(t.getMimeType().replace('image/', ''));
    }
  }
  let prims = 0;
  let color = 0;
  let uv = 0;
  for (const mesh of root.listMeshes()) {
    for (const p of mesh.listPrimitives()) {
      prims++;
      if (p.getAttribute('COLOR_0')) color++;
      if (p.getAttribute('TEXCOORD_0')) uv++;
    }
  }
  const pbr = ['baseColor', 'normal', 'metalRough'];
  return {
    maps,
    spaces: Object.keys(maps).map((s) => `${s}:${SPACE[s]}`).join(' '),
    encoding: [...mime].join('+') || 'none',
    ktx2: mime.has('ktx2'),
    materials: root.listMaterials().length,
    vertexColors: `${color}/${prims}`,
    uv: `${uv}/${prims}`,
    missing: [...pbr.filter((s) => !maps[s]), ...(uv < prims ? ['uv'] : [])],
  };
}

const where = (url) => [join(ROOT, 'public', url), join(ROOT, 'lab/assets', url)].find(existsSync);

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const i = process.argv.indexOf('--out');
  const out = i > 0 ? process.argv[i + 1] : join(ROOT, 'docs/superpowers/evidence/ship-pbr/audit.tsv');
  const lines = [['kind', 'level', 'url', 'baseColor', 'normal', 'metalRough', 'occlusion', 'emissive', 'spaces', 'encoding', 'vertexColors', 'uv', 'missing'].join('\t')];
  for (const { kind, level, url } of shipFiles()) {
    const path = where(url);
    if (!path) {
      lines.push([kind, level, url, '', '', '', '', '', '', 'published only (bucket-best after.tsv)', '', '', 'not read here'].join('\t'));
      continue;
    }
    try {
      const a = await auditFile(path);
      lines.push([kind, level, url, ...['baseColor', 'normal', 'metalRough', 'occlusion', 'emissive'].map((s) => a.maps[s] ?? '—'), a.spaces, a.encoding, a.vertexColors, a.uv, a.missing.join(' ') || 'none'].join('\t'));
    } catch (e) {
      lines.push([kind, level, url, '', '', '', '', '', '', `unreadable: ${e.message.slice(0, 60)}`, '', '', ''].join('\t'));
    }
  }
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, `${lines.join('\n')}\n`);
  console.log(`${lines.length - 1} ship files → ${out}`);
}
