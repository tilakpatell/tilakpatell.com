/* global window */
// A belt rock's colour stage by stage through the universe map's own picture, read only: red over blue on the rock's
// lit pixels (linear light, the brightest fifth in a box round it) (1) in the scene drawn alone into a float target,
// before any post; (2) through the whole chain with the lens's bloom and veil pass off; (3) through the whole chain as
// it draws; and the three again with the key light white. With scripts/rock-colour-probe.mjs (the material alone),
// what each stage adds to the rock's colour: the star light lane's `rock-colour` case.
//
//   node scripts/rock-colour-stages.mjs [--url http://127.0.0.1:5199] [--quality low] [--view belt-rock]
//
// Needs a dev server and the main belt's rock views (scripts/lib/rock-views.mjs). Nothing in the page is changed
// but for the draws it makes: the bloom pass switched off for one draw and on again, the key's colour set white for
// the three that say so and put back.
import { readdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { ROCK_VIEWS, rockViewScript } from './lib/rock-views.mjs';

const arg = (k, d) => {
  const i = process.argv.indexOf(`--${k}`);
  return i > 0 ? process.argv[i + 1] : d;
};
const base = arg('url', 'http://127.0.0.1:5199');
const view = arg('view', 'belt-rock');
const exe = (await readdir('/opt/pw-browsers').catch(() => [])).filter((n) => /^chromium-\d+$/.test(n)).flatMap((n) => [`/opt/pw-browsers/${n}/chrome-linux/chrome`, `/opt/pw-browsers/${n}/chrome-linux64/chrome`]).find(existsSync);
const browser = await chromium.launch({ executablePath: exe, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl', '--js-flags=--max-old-space-size=4096'] });
const ctx = await browser.newContext({ viewport: { width: 960, height: 540 } });
await ctx.addInitScript(() => {
  localStorage.setItem('tp-intro', '1');
  localStorage.setItem('tp-start', '"universe"');
  localStorage.setItem('tp-universe-ship', '"falcon"');
});
const page = await ctx.newPage();
await page.goto(`${base}/?quality=${arg('quality', 'low')}#/universe`, { waitUntil: 'domcontentloaded', timeout: 300000 });
await page.waitForFunction(() => window.__universeDebug?.renderer?.domElement?.parentElement?.dataset.gl === 'on', null, { timeout: 600000, polling: 500 });
await page.waitForFunction(() => {
  let worn = false;
  window.__universeDebug.rockFields.find((f) => f.id === 'main-belt').field.group.traverse((o) => (worn ||= Boolean(o.material?.normalMap)));
  return worn;
}, null, { timeout: 300000, polling: 500 });
await page.addScriptTag({ content: rockViewScript() });
await page.evaluate(async () => {
  window.__universe().pose('belt');
  await window.__universe().frames(3);
});
await page.waitForFunction(() => {
  const f = window.__universeDebug.rockFields.find((x) => x.id === 'main-belt');
  return f.field.rocks.some((_, i) => !f.frame.culled(i));
}, null, { timeout: 120000, polling: 500 });
await page.evaluate((v) => window.__rockView(v), ROCK_VIEWS[view]);
await page.waitForTimeout(1500);

const out = await page.evaluate(async () => {
  const d = window.__universeDebug;
  const { renderer, scene, camera, post, THREE } = d;
  const gl = renderer.getContext();
  const size = renderer.getDrawingBufferSize(new THREE.Vector2());
  // (the box round the rock, in the drawing buffer's pixels: its middle half, where rock-views puts it)
  const bw = Math.round(size.x * 0.3);
  const bh = Math.round(size.y * 0.45);
  const bx = Math.round(size.x * 0.35);
  const by = Math.round(size.y * 0.3);
  const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  // red over blue on the brightest fifth by luminance; `px` linear rgb triples
  const ratio = (px) => {
    px.sort((p, q) => 0.2126 * q[0] + 0.7152 * q[1] + 0.0722 * q[2] - (0.2126 * p[0] + 0.7152 * p[1] + 0.0722 * p[2]));
    const top = px.slice(0, Math.max(1, Math.floor(px.length / 5)));
    return +(top.reduce((s, p) => s + p[0], 0) / top.reduce((s, p) => s + p[2], 0)).toFixed(3);
  };
  // (1) the scene alone, linear, into a float target
  const target = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.FloatType });
  const sceneAlone = () => {
    const keepTM = renderer.toneMapping;
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.setRenderTarget(target);
    renderer.render(scene, camera);
    const buf = new Float32Array(bw * bh * 4);
    renderer.readRenderTargetPixels(target, bx, by, bw, bh, buf);
    renderer.setRenderTarget(null);
    renderer.toneMapping = keepTM;
    const px = [];
    for (let i = 0; i < buf.length; i += 4) px.push([buf[i], buf[i + 1], buf[i + 2]]);
    return ratio(px);
  };
  // (2, 3) the whole chain to the canvas, read back at once, sRGB made linear
  const bloom = post.composer.passes.find((p) => /Bloom/.test(p.constructor.name));
  const chain = (withBloom) => {
    const was = bloom ? bloom.enabled : null;
    if (bloom) bloom.enabled = withBloom;
    post.composer.render();
    renderer.setRenderTarget(null);
    const buf = new Uint8Array(bw * bh * 4);
    gl.readPixels(bx, by, bw, bh, gl.RGBA, gl.UNSIGNED_BYTE, buf);
    if (bloom) bloom.enabled = was;
    const px = [];
    for (let i = 0; i < buf.length; i += 4) px.push([lin(buf[i] / 255), lin(buf[i + 1] / 255), lin(buf[i + 2] / 255)]);
    return ratio(px);
  };
  let key = null;
  scene.traverse((o) => {
    if (o.isDirectionalLight && o.visible && (!key || o.intensity > key.intensity)) key = o;
  });
  const keyColour = key.color.toArray().map((v) => +v.toFixed(3));
  const read = () => ({ sceneAlone: sceneAlone(), chainNoBloom: chain(false), chain: chain(true) });
  const asDrawn = read();
  const kept = key.color.clone();
  key.color.setRGB(1, 1, 1);
  const keyWhite = read();
  key.color.copy(kept);
  target.dispose();
  return { keyColour, keyRedOverBlue: +(keyColour[0] / keyColour[2]).toFixed(3), bloomPass: bloom?.constructor.name ?? null, asDrawn, keyWhite };
});
console.log(JSON.stringify({ view, ...out }, null, 1));
await browser.close();
