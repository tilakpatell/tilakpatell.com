/* global window, document */
// A galaxy ship in a real scene: the galaxy at Endor, the ship you fly (an
// X-wing) held still off the moon on its sun side (scripts/galaxy-check.mjs's
// pose), and one ship of `kind` put close in front of the camera through the
// galaxy's own slots (galaxy/models.js's `slot`, as a battle places one), lit
// by the system's sun, sky and environment. Two poses, a three-quarter view
// of its stern and one along its flank; a picture each, and a line of
// numbers: the ship's own draws, triangles and maps (each with its mips at
// four bytes a texel, the upload three makes of a WebP), and which of its
// LOD's levels the camera is at (0: the model). The ship you fly is in every
// picture too, from the chase camera.
//
// With the dev server up (npx vite --port 5188) and Chromium:
//   CHROME=/opt/pw-browsers/chromium node scripts/ship-shot.mjs <out dir> [--kind awing] [--quality ultra] [--name after]
//     [--side lit|unlit] (the camera's side of the ship toward the sun, or away: its shade)
//     [--w 1280 --h 720] [--format jpg] (JPEG at quality 88; PNG by default)
//     [--wire] (and each pose again with the ship's materials drawn as wire, `<…>-wire`)
// (BASE=http://127.0.0.1:5189 for a second tree's server: before and after)
//
// Docs: docs/assets/awing.md, docs/assets/hero-ships.md.

import { chromium } from 'playwright-core';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from './lib/args.mjs';

const args = parseArgs(process.argv.slice(2));
const [out = '.'] = args._;
const quality = args.quality ?? 'ultra';
const name = args.name ?? 'shot';
const kind = args.kind ?? 'awing';
const size = Number(args.size ?? 0.3);
const unlit = args.side === 'unlit';
const [w, h] = [Number(args.w ?? 960), Number(args.h ?? 600)];
const jpg = args.format === 'jpg';
const base = process.env.BASE ?? 'http://127.0.0.1:5188';
const chrome = process.env.CHROME ?? '/opt/pw-browsers/chromium';
const POSES = [
  { id: 'stern', yaw: 2.4, dist: 1.1, side: 0.15, rise: 0.05 },
  { id: 'flank', yaw: -0.7, dist: 1.0, side: -0.2, rise: 0.1 },
];

mkdirSync(out, { recursive: true });
// SHIP_SHOT_GPU=1: on the graphics chip (the desktop's proof: scripts/ship-pbr-shots.mjs), not in software
const gpu = process.env.SHIP_SHOT_GPU === '1';
const browser = await chromium.launch({ executablePath: chrome, args: gpu ? ['--ignore-gpu-blocklist'] : ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: w, height: h } });
// (galaxy-check.mjs's start: past the intro, the worlds' and the Star Wars
// worlds' GPU gates, an X-wing, no battle menu; and its seeded randomness and
// held clock, so before and after are the same system)
await page.addInitScript((gpu) => {
  const set = (k, v) => window.localStorage.setItem(k, JSON.stringify(v));
  window.localStorage.setItem('tp-intro', '1');
  set('tp-start', 'universe');
  set('tp-universe-ship', 'xwing');
  set('tp-galaxy-panel', 'tucked');
  window.sessionStorage.setItem('tp-galaxy-intro', '1');
  set('tp-worlds', 'load');
  if (!gpu) set('tp-software', 'on');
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
}, gpu);
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
await page.goto(`${base}/?quality=${quality}&calibrate=off#/galaxy/endor`, { waitUntil: 'domcontentloaded', timeout: gpu ? 300000 : 30000 });
const t0 = Date.now();
const stage = (what) => console.log(`(${Math.round((Date.now() - t0) / 1000)} s) ${what}`);
await page.waitForFunction(() => typeof window.__galaxy === 'function' && Boolean(window.__galaxy().system), null, { timeout: 600000, polling: 1000 });
stage('the system is up');
await page.waitForFunction(() => !window.__galaxy().jump, null, { timeout: 300000, polling: 1000 }).catch(() => {});
// (and the loading veil gone: it stays up while everything goes to the graphics chip)
await page.waitForFunction(() => (!window.__RUNTIME__ || window.__RUNTIME__.status === 'on') && !/Plotting a course/.test(document.body.innerText), null, { timeout: 1200000, polling: 2000 });
stage('the veil is gone');
await page.evaluate((unlit) => {
  const { state, pin } = window.__galaxyDebug;
  const r = state.world?.body?.radius ?? 30;
  const sun = state.sys.suns[0].dir;
  const l = Math.hypot(sun[0], sun[2]) || 1;
  const [sx, sz] = [sun[0] / l, sun[2] / l];
  const d = r * 3.2 + 26;
  // (turned a little off the sun behind it, so the ship in front is lit from
  // the camera's side and a little across; or round, into it: its shade)
  pin({ x: sx * d, y: d * 0.12, z: sz * d, heading: Math.atan2(sx, sz) + 0.45 + (unlit ? Math.PI : 0), pitch: -Math.atan(0.12), bank: 0 });
}, unlit);
// (the chase camera eases round to the pinned ship: placed while it moves, the A-wing lands off screen)
await page.waitForFunction(
  () => {
    const { camera, THREE } = window.__galaxyDebug;
    window.__RUNTIME__?.invalidate();
    const eye = camera.getWorldPosition(new THREE.Vector3());
    const was = window.__awingEye;
    window.__awingEye = eye;
    return Boolean(was) && eye.distanceTo(was) < 1e-4;
  },
  null,
  { timeout: 600000, polling: 3000 },
);
stage('the camera is still');

const rows = [];
for (const pose of POSES) {
  await page.evaluate(({ yaw, dist, side, rise, kind, size }) => {
    const { models, scene, camera, THREE } = window.__galaxyDebug;
    window.__awingSlot?.holder.removeFromParent();
    const slot = models.slot(kind, size);
    // (the camera rides the flight rig: where it is and which way it looks are its world ones)
    camera.updateMatrixWorld(true);
    const eye = camera.getWorldPosition(new THREE.Vector3());
    const turn = camera.getWorldQuaternion(new THREE.Quaternion());
    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(turn);
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(turn);
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(turn);
    slot.holder.position.copy(eye).addScaledVector(fwd, dist).addScaledVector(right, side).addScaledVector(up, rise);
    slot.holder.lookAt(eye);
    slot.holder.rotateY(yaw);
    scene.add(slot.holder);
    window.__awingSlot = slot;
  }, { ...pose, kind, size });
  await page.waitForFunction(() => window.__awingSlot.real, null, { timeout: 600000, polling: 1000 });
  stage(`${pose.id}: the ${kind} is here`);
  // (the frame guard holds a draw back till its shader links: frames till it holds nothing)
  for (let i = 0; i < 600 && (await page.evaluate(() => (window.__RUNTIME__?.invalidate(), window.__tpGuardPending?.() ?? 0))); i++) await page.waitForTimeout(1000);
  // (and a few frames drawn with it where it is, twelve renders, a frame being several: a software GL frame at ultra takes seconds)
  const from = await page.evaluate(() => window.__galaxyDebug.renderer.info.render.frame);
  await page.waitForFunction((f) => (window.__RUNTIME__?.invalidate(), window.__galaxyDebug.renderer.info.render.frame >= f + 12), from, { timeout: 600000, polling: 1000 });
  const ndc = await page.evaluate(() => window.__awingSlot.holder.getWorldPosition(new window.__galaxyDebug.THREE.Vector3()).project(window.__galaxyDebug.camera).toArray());
  stage(`${pose.id}: on screen at ${ndc.map((v) => v.toFixed(2)).join(', ')}`);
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
  const file = join(out, `${name}-${quality}-${pose.id}.${jpg ? 'jpg' : 'png'}`);
  const shot = (path) => page.screenshot(jpg ? { path, type: 'jpeg', quality: 88 } : { path });
  await shot(file);
  if (args.wire) {
    // (its materials as wire, a frame or so, then as they were)
    await page.evaluate(() => window.__awingSlot.holder.traverse((o) => o.isMesh && [o.material].flat().forEach((m) => (m.wireframe = true))));
    const at = await page.evaluate(() => window.__galaxyDebug.renderer.info.render.frame);
    await page.waitForFunction((f) => (window.__RUNTIME__?.invalidate(), window.__galaxyDebug.renderer.info.render.frame >= f + 12), at, { timeout: 600000, polling: 1000 });
    await shot(file.replace(/\.(jpg|png)$/, '-wire.$1'));
    await page.evaluate(() => window.__awingSlot.holder.traverse((o) => o.isMesh && [o.material].flat().forEach((m) => (m.wireframe = false))));
  }
  rows.push({ pose: pose.id, file, ...numbers });
  console.log(JSON.stringify(rows.at(-1)));
}
writeFileSync(join(out, `${name}-${quality}.json`), JSON.stringify({ kind, quality, side: unlit ? 'unlit' : 'lit', rows, errors: errors.slice(0, 5) }, null, 2));
if (errors.length) console.log(`page errors: ${errors.slice(0, 3).join(' | ')}`);
await browser.close();
