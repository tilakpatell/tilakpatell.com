/* global window, document */
// The six home stations seen from outside on the universe map, each whole, from
// its lit three-quarter (the key's side and round), with the frame's luminance:
// a picture and its numbers before a change to how a station is lit, and the
// same after.
//
//   node scripts/home-stations-outside.mjs [--station home,experience,…|all] [--quality high]
//     [--out lab/stations-outside] [--tag before] [--size 3840x2160] [--port 5331]
//
// For each station the ship is put behind where the camera will stand (so its hull and the station near it are
// built: homeHull.js builds within sixty hull lengths), the build is waited for, then the map's camera is held
// each frame on the station's middle from its bounding sphere's distance (`scene.onBeforeRender`, as
// home-system-perf.mjs's `outside` holds it) and the canvas alone is shot: <out>/<station>-outside-<quality>-<tag>.png.
// The luminance of each (scripts/lib/luminance.mjs: mean, median, the share under 0.02 linear, the share clipped)
// and the frame's draw calls and triangles go to <out>/outside-<quality>-<tag>.json.
// Its own Vite and Chromium on the platform's graphics (D3D11 on Windows: the card; software in the Linux cloud).
import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { chromium } from 'playwright-core';
import { adapterFor, angleFor, findChromium, launchArgs } from './lib/chromium.mjs';
import { sizeOf } from './lib/capture.mjs';
import { luminanceStats } from './lib/luminance.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const HOMES = ['home', 'experience', 'projects', 'resume', 'contact', 'terminal'];
const args = {};
const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i++) if (argv[i].startsWith('--')) args[argv[i].slice(2)] = argv[i + 1] === undefined || argv[i + 1].startsWith('--') ? true : argv[++i];
const which = String(args.station ?? 'all');
const stations = which === 'all' ? HOMES : which.split(',');
const quality = String(args.quality ?? 'high');
const tag = String(args.tag ?? 'before');
const out = resolve(ROOT, String(args.out ?? 'lab/stations-outside'));
const port = Number(args.port ?? 5331);
const [W, H] = sizeOf(args.size ?? '3840x2160');
await mkdir(out, { recursive: true });

const { createServer } = await import('vite');
process.chdir(ROOT);
const vite = await createServer({ root: ROOT, server: { port, strictPort: true, host: '127.0.0.1', hmr: false, watch: null }, logLevel: 'error' });
await vite.listen();
const rows = [];
let bad = 0;
const browser = await chromium.launch({ executablePath: findChromium() ?? undefined, args: launchArgs({ angle: angleFor(), adapter: adapterFor() }) });
try {
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  await ctx.addInitScript(() => {
    const set = (k, v) => window.localStorage.setItem(k, v);
    set('tp-intro', '1');
    set('tp-start', '"universe"');
    set('tp-sound', 'off');
    set('tp-worlds', JSON.stringify('load'));
    set('tp-tour', 'skipped');
    set('tp-map3d', 'force');
    set('tp-universe-ship', JSON.stringify('falcon'));
    set('tp-video', JSON.stringify({ v: 1, universeResolution: 'fixed' }));
    window.__tpNoShaderChecks = true;
  });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.error(`pageerror ${e.message.slice(0, 300)}`));
  await page.goto(`http://127.0.0.1:${port}/?quality=${quality}#/universe`, { waitUntil: 'domcontentloaded', timeout: 180000 });
  await page.waitForFunction(() => typeof window.__universe === 'function' && window.__universe().ship && window.__universeDebug?.renderer && document.querySelector('.universe-map')?.dataset.gl === 'on', null, { timeout: 600000 });
  await page.addStyleTag({ content: 'body * { visibility: hidden !important; } canvas { visibility: visible !important; }' });
  for (const id of stations) {
    try {
      // where it stands in the frame the ship flies in, how big it is, and the side the key lights
      const place = await page.evaluate((id) => {
        const d = window.__universeDebug;
        const V = d.THREE.Vector3;
        const at = d.home.at(id);
        const bay = d.home.bay(id);
        const station = bay?.group?.parent;
        if (!at || !station) return null;
        const frame = station.parent;
        frame.updateWorldMatrix(true, true);
        const box = new d.THREE.Box3().setFromObject(station);
        const sphere = box.getBoundingSphere(new d.THREE.Sphere());
        const scale = frame.getWorldScale(new V()).x;
        let key = null;
        d.scene.traverse((o) => {
          if (o.isDirectionalLight && (!key || o.intensity > key.intensity)) key = o;
        });
        const inv = frame.getWorldQuaternion(new d.THREE.Quaternion()).invert();
        const toKey = key ? key.getWorldPosition(new V()).sub(key.target.getWorldPosition(new V())).normalize().applyQuaternion(inv) : new V(1, 0, 0);
        const mid = frame.worldToLocal(sphere.center.clone());
        return { at, mid: mid.toArray(), r: sphere.radius / scale, toKey: toKey.toArray() };
      }, id);
      if (!place) throw new Error('not on the map');
      const view = await page.evaluate(
        ({ place, W, H }) => {
          const d = window.__universeDebug;
          const V = d.THREE.Vector3;
          const k = new V(...place.toKey).setY(0).normalize();
          const side = new V(-k.z, 0, k.x);
          const dir = k.clone().addScaledVector(side, 0.9).add(new V(0, 0.35, 0)).normalize();
          const fov = (d.camera.fov * Math.PI) / 180;
          const half = Math.min(fov, 2 * Math.atan(Math.tan(fov / 2) * (W / H))) / 2;
          const far = (place.r / Math.sin(half)) * 0.9;
          const mid = new V(...place.mid);
          const eye = mid.clone().addScaledVector(dir, far);
          const ship = mid.clone().addScaledVector(dir, far * 1.25);
          d.teleport(ship.x, ship.y, ship.z, Math.atan2(-dir.x, -dir.z), 0);
          return { eye: eye.toArray(), mid: mid.toArray(), far };
        },
        { place, W, H },
      );
      await page.waitForTimeout(9000); // (the station and its hull built round the ship: hullSteps.js, a step a frame)
      await page.evaluate(
        ({ id, view }) => {
          const d = window.__universeDebug;
          const V = d.THREE.Vector3;
          const frame = d.home.bay(id).group.parent.parent;
          const was = d.scene.__heldWas ?? d.scene.onBeforeRender;
          d.scene.__heldWas = was;
          d.scene.onBeforeRender = function (r, s, cam, ...rest) {
            if (cam === d.camera) {
              frame.updateWorldMatrix(true, false);
              const e = frame.localToWorld(new V(...view.eye));
              cam.position.copy(cam.parent ? cam.parent.worldToLocal(e) : e);
              cam.lookAt(frame.localToWorld(new V(...view.mid)));
              cam.updateMatrixWorld(true);
            }
            return was?.call(this, r, s, cam, ...rest);
          };
        },
        { id, view },
      );
      await page.waitForTimeout(3000);
      const counts = await page.evaluate(() => {
        const i = window.__universeDebug.renderer.info;
        return { calls: i.render.calls, triangles: i.render.triangles };
      });
      const file = join(out, `${id}-outside-${quality}-${tag}.png`);
      await page.locator('canvas').first().screenshot({ path: file });
      const { data, info } = await sharp(file).removeAlpha().raw().toBuffer({ resolveWithObject: true });
      const row = { station: id, quality, ...luminanceStats(data, info.channels), ...counts, radius: Math.round(place.r / 0.027), shot: file };
      rows.push(row);
      console.log(JSON.stringify(row));
    } catch (e) {
      bad++;
      console.error(`${id}: ${e.message}`);
    }
  }
} finally {
  await writeFile(join(out, `outside-${quality}-${tag}.json`), `${JSON.stringify(rows, null, 2)}\n`);
  await browser.close();
  await vite.close();
}
process.exit(bad ? 1 : 0);
