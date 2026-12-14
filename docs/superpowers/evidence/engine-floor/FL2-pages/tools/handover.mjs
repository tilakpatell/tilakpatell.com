/* global window, document */
// The pages' world handing the runtime over and taking it back (lane FL2,
// the page scenes): the contact page's paper plane drawn on the pages'
// world, then the Death Star's page, whose world takes the runtime, then
// the contact page again, where the pages' world must come up once more.
// Each stop waits for its picture's data-gl="on" (useScene's and
// useWorld's) and counts the canvases in the plane's box (two while it
// leads the world's canvas: its own and the world's) and the page's
// errors. Exit 1 when a stop never draws or the page logs an error.
//
// `--scene cartridges` does the same with the projects page's cartridges,
// `--scene motifs` with the experience page's first motif (scrolled to).
//
//   node handover.mjs [--root <checkout>] [--rounds 2] [--scene plane|cartridges|motifs|travel]
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../../../../../../', import.meta.url));
const argv = process.argv.slice(2);
const arg = (k, d) => (argv.includes(`--${k}`) ? argv[argv.indexOf(`--${k}`) + 1] : d);
const root = resolve(arg('root', ROOT));
const rounds = Number(arg('rounds', 2));

const { createServer } = await import('vite');
const server = await createServer({ root, configFile: join(root, 'vite.config.js'), cacheDir: join(root, 'node_modules/.vite-handover'), server: { host: '127.0.0.1', port: 0, hmr: false, watch: null, fs: { allow: [root, join(ROOT, 'node_modules')] } }, logLevel: 'error' });
await server.listen();
const base = `http://127.0.0.1:${server.httpServer.address().port}`;
const { chromium } = await import('playwright-core');
const { findChromium, angleFor, launchArgs } = await import(join(ROOT, 'scripts/lib/chromium.mjs'));
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM ?? findChromium(), args: launchArgs({ angle: angleFor(), webgpu: false }) });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message.split('\n')[0]));
// (the site's own: not the network this machine is refused)
page.on('console', (m) => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && errors.push(m.text().slice(0, 200)));
await page.addInitScript(() => {
  for (const [k, v] of [['tp-intro', '1'], ['tp-start', '"classic"'], ['tp-sound', 'off'], ['tp-tour', 'skipped'], ['tp-3d', 'on'], ['tp-worlds', '"load"']]) window.localStorage.setItem(k, v);
});

let bad = 0;
// a scene: its page, and its box (useScene's wrap, which carries data-gl)
const SCENES = { plane: { route: '/contact', box: '.paper-plane', name: 'the plane' }, cartridges: { route: '/projects', box: '.cartridges-stage', name: 'the cartridges' }, motifs: { route: '/experience', box: '.motif-3d', name: 'the first motif' }, travel: { route: '/travel', box: '.globe3d', name: 'the globe' } };
const scene = SCENES[arg('scene', 'plane')];
const stop = async (route, test, what) => {
  const t0 = Date.now();
  await page.evaluate((r) => (window.location.hash = r), route);
  const ok = await page.waitForFunction(test, null, { timeout: 180000, polling: 250 }).then(
    () => true,
    () => false,
  );
  const seen = await page.evaluate((box) => ({
    canvases: document.querySelectorAll(`${box} canvas`).length,
    world: Boolean(document.querySelector('.page-world')),
  }), scene.box);
  console.log(`${route.padEnd(12)} ${what} ${ok ? 'drawn' : 'NEVER DRAWN'} in ${Date.now() - t0} ms · canvases in the scene’s box ${seen.canvases} · pages’ world box ${seen.world ? 'up' : 'none'}`);
  if (!ok) bad++;
  await page.waitForTimeout(1500);
};

try {
  await page.goto(`${base}/#${scene.route}`, { waitUntil: 'domcontentloaded', timeout: 180000 });
  // (the box scrolled to as it's waited for: a scene is made near the viewport)
  const drawn = new Function(`const b = document.querySelector(${JSON.stringify(scene.box)}); b?.scrollIntoView({ block: 'center' }); return b?.dataset.gl === 'on';`);
  const ds = () => Boolean(document.querySelector('.ds-gl canvas[data-on]'));
  await stop(scene.route, drawn, scene.name);
  for (let i = 0; i < rounds; i++) {
    await stop('/deathstar', ds, 'the Death Star');
    await stop(scene.route, drawn, scene.name);
  }
} finally {
  if (errors.length) console.log('errors:', errors.slice(0, 10));
  await browser.close();
  await server.close();
}
process.exit(bad || errors.length ? 1 : 0);
