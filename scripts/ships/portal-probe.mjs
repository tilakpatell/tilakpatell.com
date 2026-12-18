/* global window, document */
// What fills the screen: the map set up as portal-shot.mjs sets it up, then every visible thing in the scene
// whose drawn size on screen is a large share of the view, listed with its name, its parents, its kind, its
// material's blending and colour, and its distance from the camera; one picture beside it.
//
//   node scripts/ships/portal-probe.mjs <gun|rift> <out prefix> [--url http://127.0.0.1:5199] [--level low]
//     [--hide name,name]   (hides objects by name before the picture, to prove which one it is)

import { chromium } from 'playwright-core';
import { existsSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const [scene, prefix] = process.argv.slice(2).filter((a, i, all) => !a.startsWith('--') && !all[i - 1]?.startsWith('--'));
const BASE = String(arg('url', 'http://127.0.0.1:5199')).replace(/\/$/, '');
const LEVEL = arg('level', 'low');
const HIDE = String(arg('hide', '')).split(',').filter(Boolean);
const SETTLE = Number(arg('settle', 20000));

const local = join(homedir(), 'AppData/Local/ms-playwright/chromium-1248/chrome-win64/chrome.exe');
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? (existsSync(local) ? local : undefined), args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] });
try {
  const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
  await ctx.addInitScript(
    ([q]) => {
      window.localStorage.setItem('tp-intro', '1');
      window.localStorage.setItem('tp-start', '"universe"');
      window.localStorage.setItem('tp-tour', '"skipped"');
      window.localStorage.setItem('tp-universe-ship', '"cruiser"');
      window.localStorage.setItem('tp-worlds', '"load"');
      window.localStorage.setItem('tp-sound', 'off');
      window.localStorage.setItem('tp-universe-online', '"off"');
      window.localStorage.setItem('tp-quality', JSON.stringify(q));
    },
    [LEVEL],
  );
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.error('[page]', String(e.message ?? e).slice(0, 300)));
  await page.goto(`${BASE}/?quality=${LEVEL}&calibrate=off#/universe`, { waitUntil: 'domcontentloaded', timeout: 900000 });
  await page.waitForFunction(() => Boolean(window.__universeDebug?.state?.ship), null, { timeout: 900000, polling: 1000 });
  if (scene === 'rift') {
    await page.evaluate(() => {
      const d = window.__universeDebug;
      const w = d.wonders.find((x) => x.id === 'rmportal');
      d.teleport(w.at[0] + 260, w.at[1] + 10, w.at[2] + 200, 0, 0);
    });
  } else {
    await page.evaluate(() => window.__universe().pose('rickmorty'));
  }
  await page.waitForTimeout(SETTLE);
  let went = null;
  if (scene === 'jump') {
    // the jump portal-shot.mjs takes: to the furthest wonder within 30 000, on the real clock, and 12 s after
    await page.evaluate(() => (window.__universeDebug.state.held = null));
    await page.waitForTimeout(3000);
    went = await page.evaluate(() => {
      const d = window.__universeDebug;
      const s = d.state.ship;
      const far = d.wonders.map((w) => ({ id: w.id, at: w.at, d: Math.hypot(w.at[0] - s.x, w.at[1] - s.y, w.at[2] - s.z) })).sort((a, b) => b.d - a.d);
      const to = far.find((w) => w.d < 30000) ?? far.at(-1);
      d.travel(to.id, 'hyper');
      return to;
    });
    await page.waitForTimeout(12000);
  }
  const found = await page.evaluate((hide) => {
    const d = window.__universeDebug;
    const cam = d.camera;
    const out = [];
    const V = cam.position.constructor;
    const p = new V();
    const s = new V();
    const tan = Math.tan(((cam.fov ?? 60) * Math.PI) / 360);
    d.scene.traverseVisible((o) => {
      if (!o.isMesh && !o.isSprite && !o.isPoints) return;
      if (hide.includes(o.name)) o.visible = false;
      o.getWorldPosition(p);
      o.getWorldScale(s);
      const dist = p.distanceTo(cam.position);
      if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
      const r = (o.geometry.boundingSphere?.radius ?? 1) * Math.max(s.x, s.y, s.z);
      const share = dist > r ? r / (dist * tan) : 99; // (the radius over the half-height of the view at that distance)
      const ahead = p.clone().sub(cam.position).normalize().dot(cam.getWorldDirection(new V())) > 0 || dist <= r;
      if (share < 0.25 || !ahead) return;
      const path = [];
      for (let q = o; q && path.length < 6; q = q.parent) path.push(q.name || q.type);
      const m = Array.isArray(o.material) ? o.material[0] : o.material;
      out.push({ path: path.join(' < '), kind: o.type, share: +share.toFixed(2), dist: +dist.toFixed(3), r: +r.toFixed(3), blending: m?.blending, colour: m?.color?.getHexString?.(), map: Boolean(m?.map), toneMapped: m?.toneMapped, opacity: m?.opacity, shader: m?.type });
    });
    // the ship's own materials, and what lights it (the cruiser draws white on Low: what is past white?)
    const sp = new V(d.state.ship.x, d.state.ship.y, d.state.ship.z);
    const mats = new Map();
    const lights = [];
    d.scene.traverse((o) => {
      if (o.isLight && o.visible && o.intensity > 0) {
        o.getWorldPosition(p);
        lights.push({ name: o.name || o.type, kind: o.type, intensity: +o.intensity.toFixed(3), dist: +p.distanceTo(sp).toFixed(3), colour: o.color.getHexString(), range: o.distance ?? null });
      }
    });
    // (the ship's own model: the scene is moved round the camera, so its map place is not where it is drawn)
    d.state.model?.group?.traverse((o) => {
      if (!o.isMesh || !o.visible) return;
      for (const m of [o.material].flat()) {
        if (!m || mats.has(m.uuid)) continue;
        mats.set(m.uuid, { mesh: o.name, type: m.type, colour: m.color?.getHexString?.(), emissive: m.emissive?.getHexString?.(), emissiveIntensity: m.emissiveIntensity, envMapIntensity: m.envMapIntensity, env: Boolean(m.envMap), toneMapped: m.toneMapped, roughness: m.roughness, metalness: m.metalness, blending: m.blending, defines: Object.keys(m.defines ?? {}).join(' ') });
      }
    });
    const r = d.renderer;
    const look = { toneMapping: r.toneMapping, exposure: r.toneMappingExposure, outputColorSpace: r.outputColorSpace, lights: lights.sort((a, b) => a.dist - b.dist).slice(0, 12), shipMats: [...mats.values()].slice(0, 30) };
    return { look, cam: cam.position.toArray().map((x) => +x.toFixed(2)), ship: [d.state.ship.x, d.state.ship.y, d.state.ship.z].map((x) => +x.toFixed(2)), hud: document.body.innerText.includes('shaken off'), out: out.sort((a, b) => b.share - a.share).slice(0, 40) };
  }, HIDE);
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${prefix}-${scene}-${LEVEL}${HIDE.length ? '-hid' : ''}.png` });
  found.went = went;
  writeFileSync(`${prefix}-${scene}-${LEVEL}${HIDE.length ? '-hid' : ''}.json`, JSON.stringify(found, null, 1));
  console.log(JSON.stringify(found, null, 1).slice(0, 6000));
} finally {
  await browser.close();
}
