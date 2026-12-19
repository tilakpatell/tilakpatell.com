/* global window */
// Far ships' glints, crawling or still: the universe map's small ships held
// small on the frame, measured with the finish's specular anti-aliasing off
// and on in the same page (lib/three/light/finish.js's FINISH.uSlSpecAA, a
// uniform: nothing compiles between the two), so the two numbers are one
// view's, one build's, one chip's.
//
//   node scripts/glint-shimmer.mjs [--quality high] [--ships falcon,xwing,cruiser] [--widths 0.12,0.04]
//     [--size 1280x720] [--out lab/glint-shimmer/<quality>] [--url http://127.0.0.1:5173]
//
// Each ship is flown to the Home station (poses.js's `station`), held at the
// pace's whole picture (level 0), and looked at three-quarter on to the key
// from where it spans each of `widths` of the frame. At each width and
// setting: a frame, the same camera a few frames later (what changes with
// nothing moved) and the camera turned TURN radians where it stands; lib/
// photoreal.mjs's shimmerExcess lays them over each other and gives the fine
// detail that changed from the move alone, counted over the ship's own
// pixels (the frame with it hidden takes the stars and the sky out). Writes
// <out>/report.json and a crop of each ship at each width, off and on.
//
// It starts the dev server on a free port unless --url names one, and drives
// the machine's own chip (lib/chromium.mjs).
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { createServer } from 'node:net';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import sharp from 'sharp';
import { parseArgs } from './lib/args.mjs';
import { angleFor, findChromium, launchArgs } from './lib/chromium.mjs';
import { shimmerExcess } from './lib/photoreal.mjs';

export const TURN = 0.004;
const ROOT = fileURLToPath(new URL('..', import.meta.url));
const args = parseArgs(process.argv.slice(2));
const quality = args.quality ?? 'high';
const ships = String(args.ships ?? 'falcon,xwing,cruiser').split(',').filter(Boolean);
const widths = String(args.widths ?? '0.12,0.04').split(',').map(Number).filter((w) => w > 0 && w < 1);
const [W, H] = String(args.size ?? '1280x720').split('x').map(Number);
const out = resolve(ROOT, args.out ?? join('lab/glint-shimmer', quality));
mkdirSync(out, { recursive: true });

const freePort = () =>
  new Promise((res) => {
    const s = createServer();
    s.listen(0, '127.0.0.1', () => {
      const p = s.address().port;
      s.close(() => res(p));
    });
  });
let server = null;
let base = typeof args.url === 'string' ? args.url.replace(/\/$/, '') : null;
if (!base) {
  const port = await freePort();
  const vite = join(dirname(createRequire(import.meta.url).resolve('vite/package.json')), 'bin/vite.js');
  server = spawn(process.execPath, [vite, '--port', String(port), '--strictPort', '--host', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' });
  base = `http://127.0.0.1:${port}`;
  const up = Date.now();
  for (;;) {
    try {
      if ((await fetch(base)).ok) break;
    } catch {
      /* not yet */
    }
    if (Date.now() - up > 90000) throw new Error('the dev server never answered');
    await new Promise((r) => setTimeout(r, 300));
  }
}

// the ship's pixels: those that changed when it was hidden, widened by `rim` so the move's few pixels stay in
function maskOf(a, b, { moved = 12, rim = 6 } = {}) {
  const { width, height } = a;
  const m = new Uint8Array(width * height);
  let x0 = width, y0 = height, x1 = -1, y1 = -1;
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const i = 3 * (y * width + x);
      if (Math.abs(a.data[i] - b.data[i]) + Math.abs(a.data[i + 1] - b.data[i + 1]) + Math.abs(a.data[i + 2] - b.data[i + 2]) < moved) continue;
      for (let j = Math.max(0, y - rim); j <= Math.min(height - 1, y + rim); j++) for (let k = Math.max(0, x - rim); k <= Math.min(width - 1, x + rim); k++) m[j * width + k] = 1;
      x0 = Math.min(x0, x);
      y0 = Math.min(y0, y);
      x1 = Math.max(x1, x);
      y1 = Math.max(y1, y);
    }
  return { mask: m, box: x1 < 0 ? null : [x0, y0, x1, y1] };
}
// the frame cropped to the ship's box (and a margin for the alignment), black outside its mask
function crop(frame, mask, [x0, y0, x1, y1], pad = 24) {
  const { width, height } = frame;
  const l = Math.max(0, x0 - pad), t = Math.max(0, y0 - pad), r = Math.min(width - 1, x1 + pad), b = Math.min(height - 1, y1 + pad);
  const w = r - l + 1, h = b - t + 1;
  const data = new Uint8Array(w * h * 3);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const s = (t + y) * width + l + x;
      if (!mask[s]) continue;
      for (let c = 0; c < 3; c++) data[3 * (y * w + x) + c] = frame.data[3 * s + c];
    }
  return { width: w, height: h, data };
}

const browser = await chromium.launch({ executablePath: findChromium() ?? undefined, args: [...launchArgs({ angle: angleFor() }), '--js-flags=--max-old-space-size=8192'] });
const errors = [];
const report = { quality, viewport: [W, H], turn: TURN, ships: {} };
try {
  for (const ship of ships) {
    const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
    try {
      await ctx.addInitScript(
        ([q, s]) => {
          window.localStorage.setItem('tp-intro', '1');
          window.localStorage.setItem('tp-start', '"universe"');
          window.localStorage.setItem('tp-tour', '"skipped"');
          window.localStorage.setItem('tp-quality', q);
          window.localStorage.setItem('tp-universe-online', JSON.stringify('off'));
          window.localStorage.setItem('tp-universe-ship', JSON.stringify(s));
          window.localStorage.setItem('tp-worlds', JSON.stringify('load'));
          window.sessionStorage.setItem('tp-gl-anyway', 'true');
          window.__tpKeepFrames = true;
        },
        [quality, ship],
      );
      const page = await ctx.newPage();
      page.setDefaultTimeout(600000);
      page.on('pageerror', (e) => errors.push(`${ship}: ${String(e.message ?? e)}`));
      page.on('console', (m) => m.type() === 'error' && /shader|WebGL|GLSL|program/i.test(m.text()) && errors.push(`${ship}: ${m.text().slice(0, 300)}`));
      await page.goto(`${base}/?quality=${quality}#/universe`, { waitUntil: 'domcontentloaded', timeout: 180000 });
      await page.waitForFunction(() => typeof window.__universe === 'function' && window.__universe().ship && window.__universeDebug?.state?.model, null, { timeout: 600000, polling: 500 });
      await page.waitForFunction(() => window.__universeDebug?.renderer?.domElement?.parentElement?.dataset.gl === 'on', null, { timeout: 600000, polling: 500 });
      await page.waitForTimeout(3000);
      await page.evaluate(() => window.__universe().pose('station'));
      for (let i = 0; i < 2; i++) {
        await page.evaluate(() => {
          window.__RUNTIME__?.quality?.setLevel?.(0);
          window.__RUNTIME__?.current?.world?.lowerQuality?.(0);
        });
        await page.evaluate(() => window.__universe().frames(2));
      }
      await page.evaluate(() => window.__universeDebug.post?.grain?.(0));
      await page.addStyleTag({ content: 'body *:not(canvas):not(:has(canvas)){visibility:hidden!important}' });
      await page.evaluate(async () => {
        window.__glintFinish = (await import('/src/lib/three/light/finish.js')).FINISH;
      });
      await page.waitForTimeout(6000);
      const has = await page.evaluate(() => Boolean(window.__glintFinish?.uSlSpecAA));
      report.ships[ship] = { switch: has, widths: {} };

      const hold = (width, yaw = 0) =>
        page.evaluate(
          async ([width, yaw]) => {
            const d = window.__universeDebug, T = d.THREE, g = d.state.model.group, map = g.parent;
            map.updateWorldMatrix(true, true);
            const loc = (p) => map.worldToLocal(p.clone());
            const box = new T.Box3().setFromObject(g);
            const mid = loc(box.getCenter(new T.Vector3()));
            const L = box.getSize(new T.Vector3()).length() / map.getWorldScale(new T.Vector3()).x;
            let key = null;
            d.scene.traverse((o) => o.isDirectionalLight && o.castShadow && (key ??= o));
            if (!key) d.scene.traverse((o) => o.isDirectionalLight && (key ??= o));
            const sun = loc(key.getWorldPosition(new T.Vector3())).sub(loc(key.target.getWorldPosition(new T.Vector3()))).normalize();
            const up = new T.Vector3(0, 1, 0);
            const upS = up.clone().addScaledVector(sun, -up.dot(sun)).normalize();
            const side = new T.Vector3().crossVectors(sun, upS).normalize();
            const fov = ((d.camera.fov ?? 45) * Math.PI) / 180;
            const across = 2 * Math.tan(fov / 2) * d.camera.aspect;
            const dist = (0.8 * L) / (across * width);
            const dir = sun.clone().multiplyScalar(0.55).addScaledVector(side, 0.85).addScaledVector(upS, 0.3).normalize();
            const at = mid.clone();
            const eye = at.clone().addScaledVector(dir, dist);
            at.sub(eye).applyAxisAngle(up, yaw).add(eye);
            const quat = new T.Quaternion().setFromRotationMatrix(new T.Matrix4().lookAt(eye, at, up));
            d.state.held = { name: 'glint', view: { target: at, quat, dist: eye.distanceTo(at) }, t: 0 };
            await window.__universe().frames(4);
          },
          [width, yaw],
        );
      const shown = (on) =>
        page.evaluate((on) => {
          window.__universeDebug.state.model.group.traverse((o) => {
            if (!o.isMesh) return;
            if (!on) {
              o.userData.glintWas ??= o.visible;
              o.visible = false;
            } else if ('glintWas' in o.userData) {
              o.visible = o.userData.glintWas;
              delete o.userData.glintWas;
            }
          });
        }, on);
      const shot = async () => {
        const png = await page.screenshot({ type: 'png', timeout: 300000 });
        const { data, info } = await sharp(png).removeAlpha().raw().toBuffer({ resolveWithObject: true });
        return { width: info.width, height: info.height, data, png };
      };
      const settle = (n = 24) =>
        page.evaluate(async (n) => {
          window.__universeDebug.post?.resetHistory?.();
          await window.__universe().frames(n);
        }, n);

      for (const width of widths) {
        await hold(width);
        await page.waitForTimeout(1500);
        await settle();
        const withIt = await shot();
        await shown(false);
        await settle(12);
        const without = await shot();
        await shown(true);
        const { mask, box } = maskOf(withIt, without);
        if (!box) {
          report.ships[ship].widths[width] = { error: 'the ship is not on the frame' };
          continue;
        }
        const row = { box, pixels: mask.reduce((n, v) => n + v, 0) };
        for (const aa of has ? [0, 1] : [1]) {
          await page.evaluate((v) => window.__glintFinish?.uSlSpecAA && (window.__glintFinish.uSlSpecAA.value = v), aa);
          await hold(width);
          await settle();
          const a = await shot();
          await page.evaluate(() => window.__universe().frames(3));
          const still = await shot();
          await hold(width, TURN);
          await settle(12);
          const moved = await shot();
          const s = shimmerExcess(crop(a, mask, box), crop(still, mask, box), crop(moved, mask, box));
          row[aa ? 'on' : 'off'] = { excess: +s.excess.toFixed(4), still: +s.still.ratio.toFixed(4), moved: +s.moved.ratio.toFixed(4), visible: +s.moved.visible.toFixed(3), measurable: s.measurable };
          const [x0, y0, x1, y1] = box;
          const l = Math.max(0, x0 - 24), t = Math.max(0, y0 - 24);
          await sharp(a.png)
            .extract({ left: l, top: t, width: Math.min(W - l, x1 - x0 + 49), height: Math.min(H - t, y1 - y0 + 49) })
            .png()
            .toFile(join(out, `${ship}-${width}-aa-${aa ? 'on' : 'off'}.png`));
        }
        await page.evaluate(() => window.__glintFinish?.uSlSpecAA && (window.__glintFinish.uSlSpecAA.value = 1));
        report.ships[ship].widths[width] = row;
        console.log(`${ship.padEnd(8)} ${String(width).padEnd(5)} ${row.pixels} px  off ${row.off ? `${(row.off.excess * 100).toFixed(1)}%` : '-'}  on ${(row.on.excess * 100).toFixed(1)}%  (still ${(row.on.still * 100).toFixed(1)}%, visible ${row.on.visible})`);
        writeFileSync(join(out, 'report.json'), `${JSON.stringify(report, null, 1)}\n`);
      }
    } catch (e) {
      const said = String(e.message ?? e).split('\n')[0];
      errors.push(`${ship}: ${said}`);
      console.log(`FAIL ${ship}: ${said}`);
    }
    await ctx.close();
  }
} finally {
  await browser.close();
  server?.kill();
}
report.errors = [...new Set(errors)].slice(0, 10);
writeFileSync(join(out, 'report.json'), `${JSON.stringify(report, null, 1)}\n`);
console.log(errors.length ? `errors: ${report.errors.slice(0, 5).join('\n')}` : 'no page errors');
console.log(`wrote ${out}`);
