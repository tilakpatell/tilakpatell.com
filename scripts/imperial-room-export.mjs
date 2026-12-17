/* global window, document, requestAnimationFrame */
// The Star Destroyer tour's rooms for the lightmap bake: each room as the tour builds it, its geometry as one
// glTF and its lights as a sheet the baker reads (./lib/room-bake.mjs), for the desktop's bake (Blender's
// Cycles or Houdini's Karma) to light the room from its own fittings ahead of time. Nothing the tour draws is
// changed. What is not the room is left out: its people (anything skinned: the crew, Vader, Piett), the hull
// and the space beyond its glass (bow.js's root and space), a sky, and the pane a doorway shows another room on.
// The lift is reached as a walker reaches it: down the passage and into the car.
//
//   node scripts/imperial-room-export.mjs [--rooms bridge,corridor,hangar,gunnery,control,lift] [--out lab/imperial-export]
//     [--quality high] [--port 5296] [--max-texture 1024]
//
// Each room gives <out>/<room>.glb and <out>/<room>.json. The files are the bake's input, made where the bake
// runs: large, and never committed.
import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';
import { adapterFor, angleFor, findChromium, launchArgs } from './lib/chromium.mjs';
import { bakeSheet } from './lib/room-bake.mjs';

const HERE = fileURLToPath(new URL('..', import.meta.url));
const args = {};
const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i++) if (argv[i].startsWith('--')) args[argv[i].slice(2)] = argv[i + 1] === undefined || argv[i + 1].startsWith('--') ? true : argv[++i];
const rooms = String(args.rooms ?? 'bridge,corridor,hangar,gunnery,control,lift').split(',');
const out = resolve(HERE, String(args.out ?? process.env.OUT ?? 'lab/imperial-export'));
const quality = String(args.quality ?? 'high');
const port = Number(args.port ?? 5296);
const maxTexture = Number(args['max-texture'] ?? 1024);
await mkdir(out, { recursive: true });

const { createServer } = await import(pathToFileURL(join(HERE, 'node_modules/vite/dist/node/index.js')).href);
process.chdir(HERE);
const server = await createServer({ root: HERE, server: { host: '127.0.0.1', port, strictPort: true, hmr: false, watch: null }, logLevel: 'error' });
await server.listen();
const browser = await chromium.launch({ executablePath: findChromium(), args: launchArgs({ angle: angleFor(), webgpu: false, adapter: adapterFor(), uncapped: false }) });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
// (as scripts/imperial-tour-check.mjs opens the tour: past the intro and the guide, and drawn in software GL where there is no chip)
await ctx.addInitScript(() => {
  const set = (k, v) => window.localStorage.setItem(k, v);
  set('tp-intro', '1');
  set('tp-sound', 'off');
  set('tp-worlds', JSON.stringify('load'));
  set('tp-software', JSON.stringify('on'));
  set('tp-tour', 'skipped');
  window.__tpNoShaderChecks = true;
});
const page = await ctx.newPage();
page.setDefaultTimeout(600000);
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));

// (the glTF comes back in pieces: one string of the whole room is more than a page hands over at once)
const pieces = [];
await page.exposeFunction('__roomPiece', (s) => void pieces.push(s));

const ready = () =>
  page.waitForFunction(() => (document.querySelector('.imperial-tour[data-ready="true"]') || document.querySelector('.imperial-views button')) && !document.querySelector('.imperial-status') && window.__imperialTour?.room?.(), null, { timeout: 600000, polling: 250 });

// Into the car from the passage, as scripts/imperial-walk-check.mjs walks it: stood by its aft door, facing it, W held.
async function intoTheLift() {
  await page.waitForFunction(() => window.__imperialTour.built().includes('lift'), null, { timeout: 120000, polling: 250 });
  return page.evaluate(async () => {
    const t = window.__imperialTour, c = t.camera();
    c.position.x = 0.2;
    c.position.z = 17.1;
    c.rotation.set(0, Math.PI, 0);
    const frame = () => new Promise((r) => requestAnimationFrame(() => r()));
    const t0 = performance.now();
    t.key('KeyW', true);
    while (t.room()?.id !== 'lift' && performance.now() - t0 < 60000) await frame();
    t.key('KeyW', false);
    return t.room()?.id;
  });
}

// The room drawn now: its geometry (what is the room's own, shown, and lit) and its lights as numbers.
const exportRoom = (maxTextureSize) =>
  page.evaluate(async (maxTextureSize) => {
    const { GLTFExporter } = await import('/node_modules/three/examples/jsm/exporters/GLTFExporter.js');
    // (a room's scanned plates come as compressed maps: the exporter reads them back through the GPU first)
    const textureUtils = await import('/node_modules/three/examples/jsm/utils/WebGLTextureUtils.js');
    const room = window.__imperialTour.room();
    const scene = room.scene;
    scene.updateMatrixWorld(true);
    const outside = new Set([room.bow?.root, room.bow?.space].filter(Boolean));
    const under = (o, set) => { for (let p = o; p; p = p.parent) if (set.has(p)) return true; return false; };
    const skinned = new Set();
    scene.traverse((o) => o.isSkinnedMesh && skinned.add(o.parent ?? o));
    const pane = (m) => [].concat(m.material).some((x) => x?.map?.isRenderTargetTexture || x?.uniforms?.tDiffuse);
    const big = (o) => {
      if (!o.geometry?.boundingSphere) o.geometry?.computeBoundingSphere?.();
      return (o.geometry?.boundingSphere?.radius ?? 0) * o.matrixWorld.getMaxScaleOnAxis() > 200;
    };
    const keep = (o) => o.isMesh && !o.isSkinnedMesh && !under(o, outside) && !under(o, skinned) && !pane(o) && !big(o) && [].concat(o.material).some((m) => m?.isMeshStandardMaterial || m?.isMeshBasicMaterial);
    const hidden = [];
    const counts = { meshes: 0, instanced: 0, left: 0 };
    scene.traverse((o) => {
      if (!(o.isMesh || o.isPoints || o.isLine || o.isSprite) || !o.visible) return;
      if (keep(o)) return void (counts.meshes++, o.isInstancedMesh && counts.instanced++);
      hidden.push(o);
      o.visible = false;
      counts.left++;
    });
    let glb;
    try {
      glb = await new GLTFExporter().setTextureUtils(textureUtils).parseAsync(scene, { binary: true, onlyVisible: true, maxTextureSize });
    } finally {
      for (const o of hidden) o.visible = true;
    }
    const bytes = new Uint8Array(glb);
    const step = 3 << 20;
    for (let i = 0; i < bytes.length; i += step) {
      let s = '';
      const part = bytes.subarray(i, i + step);
      for (let j = 0; j < part.length; j += 0x8000) s += String.fromCharCode.apply(null, part.subarray(j, j + 0x8000));
      await window.__roomPiece(btoa(s));
    }
    const lights = [];
    const at = (o) => { const e = o.matrixWorld.elements; return { x: e[12], y: e[13], z: e[14] }; };
    scene.traverse((l) => {
      if (!l.isLight || under(l, outside)) return;
      const p = at(l);
      let facing = null;
      if (l.target) { const q = at(l.target); const d = [q.x - p.x, q.y - p.y, q.z - p.z]; const n = Math.hypot(...d) || 1; facing = d.map((v) => v / n); }
      if (l.isRectAreaLight) { const e = l.matrixWorld.elements; const d = [-e[8], -e[9], -e[10]]; const n = Math.hypot(...d) || 1; facing = d.map((v) => v / n); }
      lights.push({ isPointLight: l.isPointLight, isSpotLight: l.isSpotLight, isRectAreaLight: l.isRectAreaLight, isDirectionalLight: l.isDirectionalLight, isAmbientLight: l.isAmbientLight, name: l.name, visible: l.visible, intensity: l.intensity, color: { r: l.color.r, g: l.color.g, b: l.color.b }, position: p, distance: l.distance, decay: l.decay, angle: l.angle, penumbra: l.penumbra, width: l.width, height: l.height, facing, castShadow: l.castShadow });
    });
    let fixtures = [];
    try { fixtures = JSON.parse(JSON.stringify(room.fixtures ?? [])); } catch { fixtures = []; }
    return { id: room.id ?? null, bounds: room.bounds ?? null, lights, fixtures, counts, bytes: bytes.length };
  }, maxTextureSize);

const report = {};
let failed = false;
try {
  for (const room of rooms) {
    const view = room === 'lift' ? 'corridor' : room;
    await page.goto(`http://127.0.0.1:${port}/?quality=${quality}#/deathstar/inside?ship=destroyer&view=${view}`, { waitUntil: 'domcontentloaded' });
    await ready();
    if (room === 'lift' && (await intoTheLift()) !== 'lift') {
      failed = true;
      console.error('FAIL the car was not reached from the passage');
      continue;
    }
    await page.waitForTimeout(1500);
    pieces.length = 0;
    const got = await exportRoom(maxTexture);
    const glb = Buffer.concat(pieces.map((s) => Buffer.from(s, 'base64')));
    if (glb.length !== got.bytes) throw new Error(`${room}: ${glb.length} bytes came back of ${got.bytes}`);
    const file = `${room}.glb`;
    await writeFile(join(out, file), glb);
    const sheet = bakeSheet({ room, bounds: got.bounds, lights: got.lights, fixtures: got.fixtures, geometry: file });
    await writeFile(join(out, `${room}.json`), JSON.stringify(sheet, null, 1));
    report[room] = { ...got.counts, lights: sheet.lights.length, megabytes: Math.round(glb.length / 1e5) / 10 };
    console.log(room.padEnd(9), JSON.stringify(report[room]));
  }
} finally {
  await writeFile(join(out, 'export.json'), JSON.stringify({ quality, maxTexture, rooms: report, errors: errors.slice(0, 10) }, null, 1));
  await browser.close();
  await server.close();
}
if (errors.length) console.error(errors.slice(0, 5).join('\n'));
process.exit(failed || errors.length ? 1 : 0);
