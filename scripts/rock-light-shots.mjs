/* global window, document */
// The rocks round home, looked at from where their far side shows: the picture the rocks' light
// is judged by, before and after (docs/superpowers/evidence/rock-light/README.md).
//
//   node scripts/rock-light-shots.mjs [--out lab/universe/rock-light/after] [--quality low|mid|high|ultra] [--url http://127.0.0.1:5173]
//   WIDTH and HEIGHT in the environment set the viewport (1280 x 720 without them)
//
// Repeatable (2026-12-16): the page's clock is held at AT (`page.clock.setFixedTime`), so the worlds,
// their suns and the belt's turn stand where they did on every run and every machine, and the ship is
// put at its pose from them; and a rock's colour is read through a mask of the rock itself (its field
// drawn once in flat magenta, the pixels that turn magenta within its disc), not a box that falls on
// black when the rock is small or off centre. A view whose mask is under MASK_LEAST pixels says so.
//
// It puts the ship off a big rock of each field, nose on to it: the home belt with the key behind
// the rock (its unlit side, `away`), behind the ship (its lit side, `lit`) and across (`edge`), and
// the rim, the deep debris stream and the Invincible world's debris ring with the key behind the
// rock. The key's way is lighting.js's lightAt at the rock, in the map's axes, so the far side is
// the far side whichever star keys it. Each shot is <field>-<view>.jpg, and its row is
// printed: the mean colour of the rock where it is on the screen (sRGB, a box half its size round
// its middle), and the frame's draw calls and triangles. Headless Chromium draws in software
// here: the colours are the picture's, the times say nothing.
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import sharp from 'sharp';
import { findChromium } from './lib/chromium.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const QUALITY = arg('quality', 'mid');
const OUT = resolve(ROOT, arg('out', `lab/universe/rock-light/${QUALITY}`));
const WIDTH = Number(process.env.WIDTH) || 1280;
const HEIGHT = Number(process.env.HEIGHT) || 720;
const AT = new Date('2026-12-16T00:00:00Z'); // (the clock every run is held at)
const MASK_LEAST = 40;

// a field, a rock of it (the n-th biggest), how far off in its radii, and the key's side
export const VIEWS = [
  { field: 'belt', view: 'away', n: 3, off: 7 },
  { field: 'belt', view: 'lit', n: 3, off: 7 },
  { field: 'belt', view: 'edge', n: 3, off: 7 },
  { field: 'rim', view: 'away', n: 2, off: 14 },
  { field: 'debris', view: 'away', n: 0, off: 7 },
  { field: 'invincible-ring', view: 'away', n: 1, off: 9 },
];

let server = null;
let base = arg('url', null)?.replace(/\/$/, '') ?? null;
if (!base) {
  const { createServer } = await import('vite');
  server = await createServer({ root: ROOT, logLevel: 'error', server: { host: '127.0.0.1', port: 0, hmr: false, watch: null, fs: { strict: false } } });
  await server.listen();
  base = `http://127.0.0.1:${server.httpServer.address().port}`;
}
const exe = findChromium() ?? ['/opt/pw-browsers/chromium'].find(existsSync);
if (!exe) throw new Error('no Chromium (set CHROMIUM=/path/to/chrome)');
const browser = await chromium.launch({ executablePath: exe, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl', '--js-flags=--max-old-space-size=4096'] });
const ctx = await browser.newContext({ viewport: { width: WIDTH, height: HEIGHT } });
await ctx.addInitScript(() => {
  window.localStorage.setItem('tp-intro', '1');
  window.localStorage.setItem('tp-start', '"universe"');
  window.localStorage.setItem('tp-universe-ship', '"falcon"');
  window.__tpKeepFrames = true;
});
const page = await ctx.newPage();
await page.clock.setFixedTime(AT);
const errors = [];
page.on('pageerror', (e) => errors.push(String(e.message ?? e)));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
await page.goto(`${base}/?quality=${QUALITY}#/universe`, { timeout: 600000 });
await page.waitForFunction(() => window.__universeDebug?.state?.ship && window.__universe && !document.body.innerText.includes('Charting the universe'), null, { timeout: 1200000, polling: 1000 });
await page.waitForTimeout(3000);

// The rock, found the same way each time it's wanted: where it is in the world now (the map is
// drawn round the camera, so a place in the world is stale once the ship has moved), in the map's
// axes (the belt's parent: the frame the ship's place is in) and how big. Installed in the page once.
await page.evaluate(async () => {
  const { lightAt } = await import('/src/components/universe/lighting.js');
  const d = window.__universeDebug;
  const T = d.THREE;
  window.__rockLight = (v) => {
    const map = d.rockFields.find((o) => o.id === 'belt').field.group.parent;
    const f = d.rockFields.find((o) => o.id === v.field);
    if (!f) return null;
    d.scene.updateMatrixWorld(true);
    const world = new T.Vector3();
    let r = 0;
    if (f.field.group) {
      // (a field with a group of its own: its rocks are in its frame, as rockHits reads them)
      const big = f.grid.rocks.map((o, i) => [o.r, i]).sort((a, b) => b[0] - a[0]);
      const o = f.grid.rocks[big[Math.min(v.n, big.length - 1)][1]];
      world.copy(f.field.group.localToWorld(new T.Vector3(o.x, o.y, o.z)));
      r = o.r;
    } else {
      // (a world's ring: its rocks an instanced mesh of the ring's count, the Meshy rock from mid up)
      let mesh = null;
      d.scene.traverse((n) => {
        if (!mesh && n.isInstancedMesh && n.count === f.grid.rocks.length && n.visible) mesh = n;
      });
      if (!mesh) return null;
      const m = new T.Matrix4();
      mesh.getMatrixAt(v.n, m);
      const s = new T.Vector3();
      new T.Matrix4().multiplyMatrices(mesh.matrixWorld, m).decompose(world, new T.Quaternion(), s);
      mesh.geometry.computeBoundingSphere();
      r = mesh.geometry.boundingSphere.radius * Math.max(s.x, s.y, s.z);
    }
    const at = map.worldToLocal(world.clone());
    // (the way toward the star that keys it, in the map's axes, as the scene reads it)
    const toKey = new T.Vector3(...lightAt(at.toArray()).key.dir).negate();
    return { world, r, at, toKey };
  };
});

// the field of the view drawn in flat magenta (on) or as it was (off): the mask's frame
const paint = (v, on) =>
  page.evaluate(
    ({ v, on }) => {
      const d = window.__universeDebug;
      const T = d.THREE;
      const f = d.rockFields.find((o) => o.id === v.field);
      const roots = [];
      if (f?.field.group) roots.push(f.field.group);
      else
        d.scene.traverse((n) => {
          if (n.isInstancedMesh && n.count === f?.grid.rocks.length && n.visible) roots.push(n);
        });
      window.__rockPaint ??= new T.MeshBasicMaterial({ color: 0xff00ff, toneMapped: false, fog: false });
      for (const root of roots)
        root.traverse((m) => {
          if (!m.isMesh) return;
          if (on) {
            m.userData.rockWas ??= m.material;
            m.material = window.__rockPaint;
          } else if (m.userData.rockWas) {
            m.material = m.userData.rockWas;
            delete m.userData.rockWas;
          }
        });
      return roots.length;
    },
    { v, on },
  );

// the ship put off the rock, nose on to it; → { r } or null
const put = (v) =>
  page.evaluate((v) => {
    const d = window.__universeDebug;
    const T = d.THREE;
    const got = window.__rockLight(v);
    if (!got) return null;
    const { r, at, toKey } = got;
    const dir = v.view === 'away' ? toKey.clone().negate() : v.view === 'lit' ? toKey : new T.Vector3().crossVectors(toKey, new T.Vector3(0, 1, 0)).normalize();
    const g = r * v.off;
    const s = { x: at.x + dir.x * g, y: at.y + dir.y * g + r * 1.5, z: at.z + dir.z * g };
    d.state.auto = null;
    d.state.safeUntil = 1e12;
    d.state.shield = 100;
    d.teleport(s.x, s.y, s.z, Math.atan2(-(at.x - s.x), -(at.z - s.z)), -Math.atan2(s.y - at.y, Math.hypot(at.x - s.x, at.z - s.z)));
    return { r };
  }, v);
// where the rock is on the screen now, in pixels, and how big
const seen = (v) =>
  page.evaluate((v) => {
    const d = window.__universeDebug;
    const T = d.THREE;
    const { world: w, r } = window.__rockLight(v);
    const c = d.camera;
    c.updateMatrixWorld(true);
    const ndc = w.clone().project(c);
    const edge = w.clone().add(new T.Vector3().setFromMatrixColumn(c.matrixWorld, 1).multiplyScalar(r)).project(c);
    const W = window.innerWidth;
    const H = window.innerHeight;
    return { x: ((ndc.x + 1) / 2) * W, y: ((1 - ndc.y) / 2) * H, px: Math.abs(edge.y - ndc.y) * H * 0.5, calls: d.renderer.info.render.calls, tris: d.renderer.info.render.triangles };
  }, v);

mkdirSync(OUT, { recursive: true });
const rows = [];
for (const v of VIEWS) {
  const first = await put(v);
  if (!first) {
    console.log(`FAIL ${v.field} ${v.view}: not there`);
    continue;
  }
  await page.evaluate(() => window.__universe().frames(6));
  await put(v); // (the belt turns, a world goes round its star: put there again just before)
  await page.evaluate(() => window.__universe().frames(1));
  const where = await seen(v);
  const name = `${v.field}-${v.view}`;
  const buf = await page.screenshot({ type: 'jpeg', quality: 86 });
  writeFileSync(join(OUT, `${name}.jpg`), buf);
  // the mask: the same frame with the field in flat magenta (the clock held, nothing else moves)
  await paint(v, true);
  await page.evaluate(() => window.__universe().frames(1));
  const maskBuf = await page.screenshot({ type: 'png' });
  await paint(v, false);
  const { data, info } = await sharp(buf).raw().toBuffer({ resolveWithObject: true });
  const { data: mk, info: mi } = await sharp(maskBuf).raw().toBuffer({ resolveWithObject: true });
  const reach = Math.max(6, where.px * 1.15); // (the rock's own disc: its neighbours in the field left out)
  const sum = [0, 0, 0];
  let n = 0;
  for (let y = Math.max(0, Math.round(where.y - reach)); y < Math.min(info.height, where.y + reach); y++)
    for (let x = Math.max(0, Math.round(where.x - reach)); x < Math.min(info.width, where.x + reach); x++) {
      if ((x - where.x) ** 2 + (y - where.y) ** 2 > reach * reach) continue;
      const q = (y * mi.width + x) * mi.channels;
      if (!(mk[q] > 150 && mk[q + 2] > 150 && mk[q + 1] < 110)) continue;
      const k = (y * info.width + x) * info.channels;
      sum[0] += data[k];
      sum[1] += data[k + 1];
      sum[2] += data[k + 2];
      n++;
    }
  const rock = sum.map((c) => Math.round(c / Math.max(1, n)));
  const row = { name, rock, luma: Math.round(0.2126 * rock[0] + 0.7152 * rock[1] + 0.0722 * rock[2]), px: Math.round(where.px), mask: n, ...(n < MASK_LEAST ? { thin: true } : {}), calls: where.calls, tris: where.tris };
  rows.push(row);
  console.log(`${name.padEnd(22)} ${JSON.stringify(row)}`);
}
writeFileSync(join(OUT, 'rows.json'), `${JSON.stringify({ quality: QUALITY, size: [WIDTH, HEIGHT], at: AT.toISOString(), rows, errors: [...new Set(errors)].slice(0, 20) }, null, 1)}\n`);
if (errors.length) console.log(`errors: ${[...new Set(errors)].slice(0, 8).join(' | ')}`);
await browser.close();
await server?.close();
