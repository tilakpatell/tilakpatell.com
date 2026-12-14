/* global window, document */
// The A-wing in a real scene: the galaxy at Endor, the ship held still off
// the moon on its sun side (scripts/galaxy-check.mjs's pose), and one A-wing
// put close in front of the camera through the galaxy's own slots
// (galaxy/models.js's `slot`, as a battle places one), lit by the system's
// sun, sky and environment. Two poses, a three-quarter view from the front
// and one from behind; one PNG each, and a line of numbers: the ship's own
// draws, triangles and maps (its colour, normal and metal-roughness, each
// with its mips at four bytes a texel, the upload three makes of a WebP),
// and which of its LOD's levels the camera is at (0: the model).
//
// With the dev server up (npx vite --port 5188) and Chromium:
//   CHROME=/opt/pw-browsers/chromium node scripts/awing-shot.mjs <out dir> [--quality ultra] [--name after]
// (BASE=http://127.0.0.1:5189 for a second tree's server: before and after)
//
// Docs: docs/assets/awing.md.

import { chromium } from 'playwright-core';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from './lib/args.mjs';

const args = parseArgs(process.argv.slice(2));
const [out = '.'] = args._;
const quality = args.quality ?? 'ultra';
const name = args.name ?? 'shot';
const base = process.env.BASE ?? 'http://127.0.0.1:5188';
const chrome = process.env.CHROME ?? '/opt/pw-browsers/chromium';
const POSES = [
  { id: 'front', yaw: 2.4, dist: 1.1, side: 0.15, rise: 0.05 },
  { id: 'back', yaw: -0.7, dist: 1.0, side: -0.2, rise: 0.1 },
];

mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: chrome, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 960, height: 600 } });
// (galaxy-check.mjs's start: past the intro, the worlds' and the Star Wars
// worlds' GPU gates, an X-wing, no battle menu; and its seeded randomness and
// held clock, so before and after are the same system)
await page.addInitScript(() => {
  const set = (k, v) => window.localStorage.setItem(k, JSON.stringify(v));
  window.localStorage.setItem('tp-intro', '1');
  set('tp-start', 'universe');
  set('tp-universe-ship', 'xwing');
  set('tp-galaxy-panel', 'tucked');
  window.sessionStorage.setItem('tp-galaxy-intro', '1');
  set('tp-worlds', 'load');
  set('tp-software', 'on');
  set('tp-galaxy-mode-ask', 'never');
  let a = 0x2f6b9c1d;
  Math.random = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const held = Date.UTC(2026, 9, 5, 12);
  Date.now = () => held;
});
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
await page.goto(`${base}/?quality=${quality}&calibrate=off#/galaxy/endor`, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => typeof window.__galaxy === 'function' && Boolean(window.__galaxy().system), null, { timeout: 600000, polling: 1000 });
await page.waitForFunction(() => !window.__galaxy().jump, null, { timeout: 300000, polling: 1000 }).catch(() => {});
// (and the loading veil gone: it stays up while everything goes to the graphics chip)
await page.waitForFunction(() => (!window.__RUNTIME__ || window.__RUNTIME__.status === 'on') && !/Plotting a course/.test(document.body.innerText), null, { timeout: 1200000, polling: 2000 });
await page.evaluate(() => {
  const { state, pin } = window.__galaxyDebug;
  const r = state.world?.body?.radius ?? 30;
  const sun = state.sys.suns[0].dir;
  const l = Math.hypot(sun[0], sun[2]) || 1;
  const [sx, sz] = [sun[0] / l, sun[2] / l];
  const d = r * 3.2 + 26;
  // (turned a quarter off the sun, so the A-wing in front is lit from its side)
  pin({ x: sx * d, y: d * 0.12, z: sz * d, heading: Math.atan2(sx, sz) + 1.2, pitch: -Math.atan(0.12), bank: 0 });
});
await page.waitForTimeout(3000);

const rows = [];
for (const pose of POSES) {
  await page.evaluate(({ yaw, dist, side, rise }) => {
    const { models, scene, camera, THREE } = window.__galaxyDebug;
    window.__awingSlot?.holder.removeFromParent();
    const slot = models.slot('awing', 0.3);
    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion);
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion);
    slot.holder.position.copy(camera.position).addScaledVector(fwd, dist).addScaledVector(right, side).addScaledVector(up, rise);
    slot.holder.lookAt(camera.position);
    slot.holder.rotateY(yaw);
    scene.add(slot.holder);
    window.__awingSlot = slot;
  }, pose);
  await page.waitForFunction(() => window.__awingSlot.real, null, { timeout: 600000, polling: 1000 });
  // (the frame guard holds a draw back till its shader links: frames till it holds nothing)
  for (let i = 0; i < 600 && (await page.evaluate(() => (window.__RUNTIME__?.invalidate(), window.__tpGuardPending?.() ?? 0))); i++) await page.waitForTimeout(1000);
  await page.waitForTimeout(4000);
  const numbers = await page.evaluate(() => {
    const slot = window.__awingSlot;
    const near = slot.inner.children.find((c) => c.isLOD)?.levels[0].object ?? slot.inner;
    let draws = 0;
    let tris = 0;
    const maps = new Map();
    near.traverse((o) => {
      if (!o.isMesh) return;
      draws++;
      tris += (o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3;
      for (const [k, v] of Object.entries(o.material)) if (v?.isTexture && v.image) maps.set(v, k);
    });
    const textures = [...maps].map(([t, k]) => ({ map: k, size: `${t.image.width}×${t.image.height}`, colourSpace: t.colorSpace, anisotropy: t.anisotropy, mb: +((t.image.width * t.image.height * 4 * 4) / 3 / 1e6).toFixed(1) }));
    const m = (() => {
      let mat = null;
      near.traverse((o) => o.isMesh && !mat && (mat = o.material));
      return { type: mat.type, roughness: mat.roughness, metalness: mat.metalness, normalScale: mat.normalScale?.toArray(), envMap: Boolean(mat.envMap), sceneEnvironment: Boolean(window.__galaxyDebug.scene.environment), side: mat.side };
    })();
    return { draws, tris, textures, textureMB: +textures.reduce((n, t) => n + t.mb, 0).toFixed(1), material: m, level: slot.inner.children.find((c) => c.isLOD)?.getCurrentLevel?.() ?? null };
  });
  const file = join(out, `${name}-${quality}-${pose.id}.png`);
  await page.screenshot({ path: file });
  rows.push({ pose: pose.id, file, ...numbers });
  console.log(JSON.stringify(rows.at(-1)));
}
writeFileSync(join(out, `${name}-${quality}.json`), JSON.stringify({ quality, rows, errors: errors.slice(0, 5) }, null, 2));
if (errors.length) console.log(`page errors: ${errors.slice(0, 3).join(' | ')}`);
await browser.close();
