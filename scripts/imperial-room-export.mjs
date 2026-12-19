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
//   node scripts/imperial-room-export.mjs --rows [--out …]   the JSON with its signatures and no glTF (what --check needs)
//   node scripts/imperial-room-export.mjs --check <dir> [--browser chromium|firefox|webkit] [--rooms …]
//
// Each room gives <out>/<room>.glb and <out>/<room>.json. The files are the bake's input, made where the bake
// runs: large, and never committed. Each kept mesh is signed from the tour's own numbers in the JSON's
// `signatures` (src/lib/light/roomSignature.js) and tagged in the glTF with its row (`roomMesh`).
//
// --check proves a bake of those rows is taken: it serves the page's own loader (src/runtime/imperial/roomBake.js)
// a sheet made from <dir>/<room>.json's rows, opens each room as the export does and reads which of the bake's
// meshes the loader refused, at the moment it lays the light. Exit 1 when any is refused, or a room takes no
// sheet. It needs no chip: any engine Playwright has, so CI runs it in Chromium, Firefox and WebKit.
import { realpathSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as engines from 'playwright-core';
import sharp from 'sharp';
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
const rowsOnly = args.rows === true;
await mkdir(out, { recursive: true });

const check = args.check ? resolve(HERE, String(args.check)) : null;
const served = new Map();
const { createServer } = await import(pathToFileURL(join(HERE, 'node_modules/vite/dist/node/index.js')).href);
process.chdir(HERE);
const server = await createServer({
  root: HERE,
  // (served from Vite itself rather than Playwright's ctx.route, whose global network interception in WebKit stalls blob: decoder workers)
  plugins: [
    {
      name: 'room-light-check',
      configureServer(srv) {
        srv.middlewares.use('/__room-light-check/', (req, res) => {
          const file = (req.url ?? '').split(/[?#]/)[0].replace(/^\/+/, '');
          const hit = served.get(file);
          if (!hit) {
            res.statusCode = 404;
            res.end('');
            return;
          }
          res.statusCode = 200;
          res.setHeader('content-type', hit.contentType);
          res.end(hit.body);
        });
      },
    },
  ],
  server: { host: '127.0.0.1', port, strictPort: true, hmr: false, watch: null, fs: { allow: [HERE, realpathSync(join(HERE, 'node_modules'))] } },
  logLevel: 'error',
});
await server.listen();
const engine = String(args.browser ?? 'chromium');
if (!['chromium', 'firefox', 'webkit'].includes(engine)) throw new Error(`--browser chromium, firefox or webkit: not ${engine}`);
const browser =
  engine === 'chromium'
    ? await engines.chromium.launch({ executablePath: findChromium(), args: launchArgs({ angle: angleFor(), webgpu: false, adapter: adapterFor(), uncapped: false }) })
    : engine === 'firefox'
      ? await engines.firefox.launch({
        headless: !process.env.DISPLAY,
        firefoxUserPrefs: {
          'webgl.force-enabled': true,
          'webgl.disabled': false,
          'webgl.enable-webgl2': true,
          'webgl.disable-fail-if-major-performance-caveat': false,
        },
      })
      : await engines[engine].launch();
const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
// (as scripts/imperial-tour-check.mjs opens the tour: past the intro and the guide, and drawn in software GL where there is no chip;
// --rows and --check read geometry and signatures alone, so html[data-tour-still] holds the free-running frame loop back in software GL)
await ctx.addInitScript(({ still, checking }) => {
  const set = (k, v) => window.localStorage.setItem(k, v);
  set('tp-intro', '1');
  set('tp-sound', 'off');
  set('tp-worlds', JSON.stringify('load'));
  set('tp-software', JSON.stringify('on'));
  set('tp-tour', 'skipped');
  window.__tpNoShaderChecks = true;
  if (still) {
    if (document.documentElement) document.documentElement.dataset.tourStill = '';
    else window.addEventListener('DOMContentLoaded', () => { document.documentElement.dataset.tourStill = ''; }, { once: true });
  }
  if (checking) {
    const realFetch = window.fetch.bind(window);
    window.fetch = (input, init) => {
      const url = typeof input === 'string' ? input : input?.url ?? '';
      const m = /(?:^|\/)ship-light\/rooms\/([^/?#]+)$/.exec(url);
      return m ? realFetch(`/__room-light-check/${m[1]}`, init) : realFetch(input, init);
    };
  }
}, { still: Boolean(rowsOnly || check), checking: Boolean(check) });
const page = await ctx.newPage();
page.setDefaultTimeout(600000);
const errors = [];
let consoleLogged = 0;
page.on('pageerror', (e) => {
  const s = String(e);
  errors.push(s);
  if (errors.length <= 10) console.error(`[pageerror] ${s}`);
});
page.on('console', (msg) => {
  if (msg.type() === 'error' && consoleLogged < 10) {
    consoleLogged++;
    console.error(`[console.error] ${msg.text()}`);
  }
});

// (the glTF comes back in pieces: one string of the whole room is more than a page hands over at once)
const pieces = [];
await page.exposeFunction('__roomPiece', (s) => void pieces.push(s));

const ready = async (view) => {
  const handle = await page.waitForFunction(
    (v) => {
      const alert = document.querySelector('.imperial-status[role="alert"]');
      if (alert) return { alert: alert.textContent?.trim() || 'alert' };
      if (document.querySelector(`.imperial-tour[data-room="${v}"][data-ready="true"]`) && !document.querySelector('.imperial-status') && window.__imperialTour?.room?.()?.id === v) return { ok: true };
      return false;
    },
    view,
    { timeout: 600000, polling: 250 },
  );
  const res = await handle.jsonValue();
  if (res?.alert) throw new Error(`${view}: tour failed to load: ${res.alert}`);
};

// Into the car from the passage, as scripts/imperial-walk-check.mjs walks it: stood by its aft door, facing it, W held.
async function intoTheLift() {
  await page.waitForFunction(() => window.__imperialTour.built().includes('lift'), null, { timeout: 120000, polling: 250 });
  return page.evaluate(async () => {
    const still = 'tourStill' in document.documentElement.dataset;
    if (still) {
      delete document.documentElement.dataset.tourStill;
      window.dispatchEvent(new Event('tp:uncover'));
    }
    try {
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
    } finally {
      if (still) document.documentElement.dataset.tourStill = '';
    }
  });
}

// The room drawn now: its geometry (what is the room's own, shown, and lit) and its lights as numbers.
const exportRoom = (maxTextureSize, rowsOnly) =>
  page.evaluate(async ([maxTextureSize, rowsOnly]) => {
    const { GLTFExporter } = await import('/node_modules/three/examples/jsm/exporters/GLTFExporter.js');
    // (a room's scanned plates come as compressed maps: the exporter reads them back through the GPU first)
    const textureUtils = await import('/node_modules/three/examples/jsm/utils/WebGLTextureUtils.js');
    const room = window.__imperialTour.room();
    const scene = room.scene;
    scene.updateMatrixWorld(true);
    const { built, isExcluded } = await import('/src/lib/three/roomLight.js');
    const leaves = Object.values(room.doors ?? {}).flatMap((d) => d.leaves?.map((l) => l.group) ?? []);
    // (what moves is no part of the room's baked light: a room marks its moving props, the crew, the
    // Emperor's hologram and the tactical plot, with userData.roomLightExclude, and they are left out
    // here by that mark alone, so the rows are the same whatever has loaded in whichever engine)
    const moving = [];
    scene.traverse((o) => { if (o.userData?.roomLightExclude) moving.push(o); });
    const outside = new Set([room.bow?.root, room.bow?.space, ...leaves, ...moving].filter(Boolean));
    const keptSet = new Set(built(scene, { exclude: outside }).map((b) => b.mesh));
    const hidden = [];
    const kept = [];
    const counts = { meshes: 0, instanced: 0, left: 0 };
    // (shown all the way up: the exporter leaves out a mesh under a hidden parent)
    const shown = (o) => { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; };
    scene.traverse((o) => {
      if (!(o.isMesh || o.isPoints || o.isLine || o.isSprite) || !shown(o)) return;
      if (keptSet.has(o)) return void (kept.push(o), counts.meshes++, o.isInstancedMesh && counts.instanced++);
      hidden.push(o);
      counts.left++;
    });
    for (const o of hidden) o.visible = false;
    // (a kept mesh under one just hidden is not exported either)
    for (let i = kept.length - 1; i >= 0; i--) if (!shown(kept[i])) kept.splice(i, 1);
    counts.meshes = kept.length;
    counts.instanced = kept.filter((o) => o.isInstancedMesh).length;
    // Each kept mesh signed from the tour's own numbers (src/lib/light/roomSignature.js, the page's loader signs
    // the same way), and tagged with its row: the glTF keeps the tag as the node's extras, so the bake can join a
    // mesh the glTF splits by material again.
    const { meshOf, signWithHints } = await import('/src/lib/light/roomSignature.js');
    const signatures = kept.map((o) => ({
      name: o.name,
      vertices: o.geometry.attributes.position.count,
      indices: o.geometry.index ? o.geometry.index.count : 0,
      copies: o.isInstancedMesh ? o.count : 1,
      ...signWithHints(meshOf(o)),
    }));
    const tags = kept.map((o) => o.userData.roomMesh);
    kept.forEach((o, i) => (o.userData.roomMesh = i));
    let glb = new ArrayBuffer(0);
    try {
      if (!rowsOnly) glb = await new GLTFExporter().setTextureUtils(textureUtils).parseAsync(scene, { binary: true, onlyVisible: true, maxTextureSize });
    } finally {
      for (const o of hidden) o.visible = true;
      kept.forEach((o, i) => (tags[i] === undefined ? delete o.userData.roomMesh : (o.userData.roomMesh = tags[i])));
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
      if (!l.isLight || isExcluded(l, outside)) return;
      const p = at(l);
      let facing = null;
      if (l.target) { const q = at(l.target); const d = [q.x - p.x, q.y - p.y, q.z - p.z]; const n = Math.hypot(...d) || 1; facing = d.map((v) => v / n); }
      if (l.isRectAreaLight) { const e = l.matrixWorld.elements; const d = [-e[8], -e[9], -e[10]]; const n = Math.hypot(...d) || 1; facing = d.map((v) => v / n); }
      lights.push({ isPointLight: l.isPointLight, isSpotLight: l.isSpotLight, isRectAreaLight: l.isRectAreaLight, isDirectionalLight: l.isDirectionalLight, isAmbientLight: l.isAmbientLight, name: l.name, visible: l.visible, intensity: l.intensity, color: { r: l.color.r, g: l.color.g, b: l.color.b }, position: p, distance: l.distance, decay: l.decay, angle: l.angle, penumbra: l.penumbra, width: l.width, height: l.height, facing, castShadow: l.castShadow });
    });
    let fixtures = [];
    try { fixtures = JSON.parse(JSON.stringify(room.fixtures ?? [])); } catch { fixtures = []; }
    return { id: room.id ?? null, bounds: room.bounds ?? null, lights, fixtures, counts, signatures, bytes: bytes.length };
  }, [maxTextureSize, rowsOnly]);

// --check: each room's sheet as the bake would publish it from the export's rows, every row lit; its second UV set
// and a map of the right shape and no meaning (the loader signs before it looks at either)
if (check) {
  const map = await sharp({ create: { width: 4, height: 4, channels: 3, background: { r: 128, g: 128, b: 128 } } }).webp({ lossless: true }).toBuffer();
  for (const room of rooms) {
    const rows = JSON.parse(await readFile(join(check, `${room}.json`), 'utf8')).signatures;
    if (!Array.isArray(rows)) throw new Error(`${room}: ${join(check, `${room}.json`)} has no signatures: export it again`);
    let first = 0;
    const meshes = rows.map((r) => {
      const row = { ...r, takes: 'lightmap', first };
      first += r.copies * r.vertices;
      return row;
    });
    served.set(`${room}-light.json`, { body: JSON.stringify({ room, range: 1, sizes: [1024], metresPerTexel: 0.02, corners: first, meshes }), contentType: 'application/json' });
    served.set(`${room}-uv1.bin`, { body: Buffer.alloc(4 * first), contentType: 'application/octet-stream' });
    served.set(`${room}-light-1024.webp`, { body: map, contentType: 'image/webp' });
  }
}

// what the loader made of the room's sheet: { size, meshes, refused }, null when it took none
const taken = (room) =>
  page
    .waitForFunction((r) => window.__roomLight && r in window.__roomLight, room, { timeout: 120000, polling: 250 })
    .then(() => page.evaluate((r) => window.__roomLight[r], room));

const report = {};
let failed = false;
try {
  for (const room of rooms) {
    const view = room === 'lift' ? 'corridor' : room;
    await page.goto(`http://127.0.0.1:${port}/?quality=${quality}#/deathstar/inside?ship=destroyer&view=${view}`, { waitUntil: 'domcontentloaded' });
    await ready(view);
    if (room === 'lift' && (await intoTheLift()) !== 'lift') {
      failed = true;
      console.error('FAIL the car was not reached from the passage');
      continue;
    }
    if (check) {
      const got = await taken(room);
      const rows = JSON.parse(served.get(`${room}-light.json`).body).meshes.length;
      report[room] = got ? { rows, lit: got.meshes, refused: got.refused } : { rows, lit: 0, refused: null };
      if (!got || got.refused.length) failed = true;
      console.log(`${got && !got.refused.length ? 'ok  ' : 'FAIL'} ${room.padEnd(9)} ${got ? `${got.meshes} of ${rows} meshes lit${got.refused.length ? `; refused: ${got.refused.join(', ')}` : ''}` : 'the loader took no sheet'}`);
      continue;
    }
    await page.waitForTimeout(1500);
    pieces.length = 0;
    const got = await exportRoom(maxTexture, rowsOnly);
    const glb = Buffer.concat(pieces.map((s) => Buffer.from(s, 'base64')));
    if (glb.length !== got.bytes) throw new Error(`${room}: ${glb.length} bytes came back of ${got.bytes}`);
    const file = `${room}.glb`;
    if (!rowsOnly) await writeFile(join(out, file), glb);
    const sheet = { ...bakeSheet({ room, bounds: got.bounds, lights: got.lights, fixtures: got.fixtures, geometry: file }), signatures: got.signatures };
    await writeFile(join(out, `${room}.json`), JSON.stringify(sheet, null, 1));
    report[room] = { ...got.counts, lights: sheet.lights.length, megabytes: Math.round(glb.length / 1e5) / 10 };
    console.log(room.padEnd(9), JSON.stringify(report[room]));
  }
} finally {
  if (check) await writeFile(join(out, `check-${engine}.json`), JSON.stringify({ engine, version: browser.version(), quality, rooms: report, errors: errors.slice(0, 10) }, null, 1));
  else await writeFile(join(out, 'export.json'), JSON.stringify({ quality, maxTexture, rooms: report, errors: errors.slice(0, 10) }, null, 1));
  await browser.close();
  await server.close();
}
if (errors.length) console.error(errors.slice(0, 5).join('\n'));
process.exit(failed || errors.length ? 1 : 0);
