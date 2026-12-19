/* global window */
// A home station's still light baked ahead, a lightmap a room (src/lib/three/built/lightmap.js reads them):
//
//   node scripts/station-bake.mjs --station home [--steps export,blender,pack] [--zones hangar,lobby]
//     [--samples 1024] [--direct 128] [--texel 0.06] [--most 2048] [--blender <path to blender.exe>] [--port 5351]
//
// export   the station built alone in Chromium on the platform's graphics (scripts/fixtures/station-bake.html), as the
//          dock builds it, and every mesh of every room written to lab/bake/<station>/scene.bin and scene.json, with
//          which take a lightmap (lightmap.js's lightmapKind), what each is made of and every lamp; each room's atlas
//          is sized by its still surfaces' area, `--texel` metres a texel, a power of two from 256 to `--most`
// blender  Blender's Cycles on the card (scripts/station-bake.py): a second UV set a room, and its diffuse light baked
//          twice (everything; and what stays live there: its own rig and the sun, direct)
// pack     a room's lightmap is pi x (A - B), the irradiance its live lamps do not give, stored RGBM (lightmap.js) as a
//          lossless WebP, public/bake/stations/<station>/<room>.webp; its UVs as uint16 in uv.bin; manifest.json says
//          which mesh is where (its key, its vertex count, its UVs' offset)
//
// Heavy: run it through the desktop's queue as a `solve` (C:\houdini-space\QUEUE.md).
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { chromium } from 'playwright-core';
import { adapterFor, angleFor, findChromium, launchArgs } from './lib/chromium.mjs';
import { RGBM, encodeRGBM } from '../src/lib/three/built/lightmap.js';
import { atlasSide, dilate } from './lib/bakePack.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const args = {};
const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i++) if (argv[i].startsWith('--')) args[argv[i].slice(2)] = argv[i + 1] === undefined || argv[i + 1].startsWith('--') ? true : argv[++i];
const station = String(args.station ?? 'home');
const steps = String(args.steps ?? 'export,blender,pack').split(',');
const zonesOnly = args.zones ? String(args.zones).split(',') : null;
const DIR = resolve(ROOT, 'lab/bake', station);
const OUT = resolve(ROOT, 'public/bake/stations', station);
const BLENDER = String(args.blender ?? 'C:/Program Files/Blender Foundation/Blender 5.2/blender.exe');
const TEXEL = Number(args.texel ?? 0.06);
const MOST = Number(args.most ?? 2048);
mkdirSync(DIR, { recursive: true });
// (a Buffer may be a window on a larger pool: its own bytes, as float32)
const f32 = (b) => new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));

async function exportScene() {
  const port = Number(args.port ?? 5351);
  const { createServer } = await import('vite');
  process.chdir(ROOT);
  const vite = await createServer({ root: ROOT, server: { port, strictPort: true, host: '127.0.0.1', hmr: false, watch: null }, logLevel: 'error' });
  await vite.listen();
  const browser = await chromium.launch({ executablePath: findChromium() ?? undefined, args: launchArgs({ angle: angleFor(), adapter: adapterFor() }) });
  try {
    const page = await browser.newPage();
    page.on('pageerror', (e) => console.error(`pageerror ${String(e).slice(0, 400)}`));
    page.on('console', (m) => m.type() === 'error' && console.error(`[page] ${m.text().slice(0, 300)}`));
    await page.goto(`http://127.0.0.1:${port}/scripts/fixtures/station-bake.html?station=${station}`);
    await page.waitForFunction(() => window.__BAKE__?.ready, null, { timeout: 900000 });
    const info = await page.evaluate(() => window.__BAKE__);
    if (info.failed) throw new Error(info.failed);
    const meshes = [];
    const parts = [];
    let at = 0;
    const sizes = {};
    for (const zone of info.zones) {
      if (zone === 'ext') continue;
      const rows = await page.evaluate((z) => window.__bakeZone(z), zone);
      let area = 0;
      for (const r of rows) {
        const pos = f32(Buffer.from(r.pos, 'base64'));
        const row = { key: r.key, zone, i: r.i, kind: r.kind, count: r.count, albedo: r.albedo, emission: r.emission, rough: r.rough, metal: r.metal, pos: at };
        parts.push(pos);
        at += pos.length;
        if (r.nrm) {
          const nrm = f32(Buffer.from(r.nrm, 'base64'));
          row.nrm = at;
          parts.push(nrm);
          at += nrm.length;
        }
        if (r.kind === 'lm') for (let k = 0; k < pos.length; k += 9) area += triArea(pos, k);
        meshes.push(row);
      }
      sizes[zone] = atlasSide(area, TEXEL, MOST);
      console.log(`export: ${zone}: ${rows.length} meshes, ${rows.filter((r) => r.kind === 'lm').length} take a lightmap, ${Math.round(area)} m2 still, atlas ${sizes[zone]}`);
    }
    const bin = new Float32Array(at);
    let o = 0;
    for (const p of parts) bin.set(p, (o += p.length) - p.length);
    writeFileSync(join(DIR, 'scene.bin'), Buffer.from(bin.buffer));
    writeFileSync(join(DIR, 'scene.json'), JSON.stringify({ station, lights: info.lights, sizes, meshes }));
    console.log(`export: ${meshes.length} meshes, ${info.moved} that move, ${(bin.byteLength / 1048576).toFixed(1)} MB`);
  } finally {
    await browser.close();
    await vite.close();
  }
}

function triArea(p, k) {
  const ax = p[k + 3] - p[k];
  const ay = p[k + 4] - p[k + 1];
  const az = p[k + 5] - p[k + 2];
  const bx = p[k + 6] - p[k];
  const by = p[k + 7] - p[k + 1];
  const bz = p[k + 8] - p[k + 2];
  return 0.5 * Math.hypot(ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx);
}

function runBlender() {
  const a = ['-b', '--factory-startup', '-P', join(ROOT, 'scripts/station-bake.py'), '--', DIR, '--samples', String(args.samples ?? 1024), '--direct', String(args.direct ?? 128)];
  if (zonesOnly) a.push('--zones', zonesOnly.join(','));
  return new Promise((ok, no) => {
    const p = spawn(BLENDER, a, { stdio: ['ignore', 'pipe', 'inherit'] });
    p.stdout.on('data', (d) => {
      for (const line of String(d).split('\n')) if (/^bake:|Error|error/.test(line)) console.log(line.trim());
    });
    p.on('exit', (c) => (c === 0 ? ok() : no(new Error(`blender exited ${c}`))));
  });
}

async function pack() {
  const scene = JSON.parse(readFileSync(join(DIR, 'scene.json'), 'utf8'));
  mkdirSync(OUT, { recursive: true });
  const manifest = { station, range: RGBM, zones: {} };
  const uvParts = [];
  let uvAt = 0;
  for (const [zone, size] of Object.entries(scene.sizes)) {
    if (zonesOnly && !zonesOnly.includes(zone)) continue;
    const fa = join(DIR, `${zone}.A.f32`);
    if (!existsSync(fa)) continue;
    const A = f32(readFileSync(fa));
    const B = f32(readFileSync(join(DIR, `${zone}.B.f32`)));
    const E = new Float32Array(size * size * 4);
    for (let i = 0; i < size * size; i++) {
      for (let k = 0; k < 3; k++) E[i * 4 + k] = Math.max(0, Math.PI * (A[i * 4 + k] - B[i * 4 + k]));
      E[i * 4 + 3] = A[i * 4 + 3];
    }
    dilate(E, size, 6);
    // (Blender keeps an image bottom row first; the texture is read with flipY off, so the rows go as they are and the
    // UVs keep Blender's v)
    const px = Buffer.alloc(size * size * 4);
    let peak = 0;
    let sum = 0;
    for (let i = 0; i < size * size; i++) {
      const [r, g, b, m] = encodeRGBM(E[i * 4], E[i * 4 + 1], E[i * 4 + 2]);
      px[i * 4] = r;
      px[i * 4 + 1] = g;
      px[i * 4 + 2] = b;
      px[i * 4 + 3] = m;
      const y = 0.2126 * E[i * 4] + 0.7152 * E[i * 4 + 1] + 0.0722 * E[i * 4 + 2];
      peak = Math.max(peak, y);
      sum += y;
    }
    const file = `${zone}.webp`;
    await sharp(px, { raw: { width: size, height: size, channels: 4 } })
      .webp({ lossless: true, effort: 6 })
      .toFile(join(OUT, file));
    const rows = scene.meshes.filter((m) => m.zone === zone && m.kind === 'lm');
    const uv = f32(readFileSync(join(DIR, `${zone}.uv.f32`)));
    const meshes = [];
    let o = 0;
    for (const m of rows) {
      const n = m.count * 2;
      const q = new Uint16Array(n);
      for (let k = 0; k < n; k++) q[k] = Math.round(Math.min(1, Math.max(0, uv[o + k])) * 65535);
      o += n;
      uvParts.push(q);
      meshes.push({ key: m.key, count: m.count, at: uvAt });
      uvAt += n;
    }
    manifest.zones[zone] = { size, file, meshes, mean: Number((sum / (size * size)).toFixed(4)), peak: Number(peak.toFixed(2)) };
    console.log(`pack: ${zone}: ${size}, ${meshes.length} meshes, mean irradiance ${manifest.zones[zone].mean}, peak ${manifest.zones[zone].peak}`);
  }
  const all = new Uint16Array(uvAt);
  let o = 0;
  for (const p of uvParts) all.set(p, (o += p.length) - p.length);
  writeFileSync(join(OUT, 'uv.bin'), Buffer.from(all.buffer));
  writeFileSync(join(OUT, 'manifest.json'), `${JSON.stringify(manifest, null, 1)}\n`);
  console.log(`pack: uv.bin ${(all.byteLength / 1048576).toFixed(2)} MB`);
}

if (steps.includes('export')) await exportScene();
if (steps.includes('blender')) await runBlender();
if (steps.includes('pack')) await pack();
