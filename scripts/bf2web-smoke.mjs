/* global window, document, crossOriginIsolated */
// A bf2-web build, opened the way a visitor's browser opens it, before the site adopts it
// (docs/decisions/2026-10-28-bf2web-pipeline.md): the Worker's own code (cloudflare/play.js) on a local server over
// the private bucket, and headless Chromium on the engine's page until the game's front end is up (window.__playFlow
// at 'menu'), cross-origin isolated, the way back in its corner. It proves the build is whole and served as the
// contract says, not that it plays: the round needs a real GPU, which the desktop's play-flow check is.
//
//   node --env-file=.env.local scripts/bf2web-smoke.mjs [--build <id>] [--port 8622] [--wait 240000]
//     --build: the build to open (default: the one src/data/bf2web/play.json names)
// Exit 1 on a failure: the menu not reached, the page not isolated, a request answered 4xx or 5xx that isn't one of
// the two the page asks for and does without (the player's /profile/ files, the front end's backdrop stills).

import { existsSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { ENGINE, servePlay } from '../cloudflare/play.js';
import { open, verifiedAtEdge } from './lib/bf2web-r2.mjs';
import { observeSmokePage } from './lib/bf2web-smoke.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const option = (k, d) => (args.includes(k) ? args[args.indexOf(k) + 1] : d);
const play = JSON.parse(readFileSync(join(ROOT, 'src/data/bf2web/play.json'), 'utf8'));
const build = option('--build', play.build);
// (run after the adopt step, play.json names the build and its rulebooks already)
const config = { ...play, build, site: `sites/${build}/`, uiData: option('--ui-data', play.uiData) };
const port = Number(option('--port', 8622));
const wait = Number(option('--wait', 240000));

const r2 = open();
// (the Worker answers any failed R2 read with its 503, whose cause it does not say: the read's own error, the S3 status the shim
// refused or a time limit, is printed here, so a failed adopt names it; r1075-b88a2bd5's 503 on Class_Vehicle_Speeder.svg did not.
// Nothing is retried or let through, and nothing new fails the step: they are listed only beside a failure, else printed as recovered.)
const readFailures = [];
const binding = {
  ...r2.binding,
  async get(key, opts) {
    const t0 = Date.now();
    try {
      const object = await r2.binding.get(key, opts);
      // (a read past the Worker's time limit fails the request though the read itself ends well: its time is the cause)
      if (Date.now() - t0 > 9000) readFailures.push(`R2 read ${key}: slow, ${((Date.now() - t0) / 1000).toFixed(1)} s`);
      return object;
    } catch (error) {
      // (a read that died in transport on every try, fresh connections included: the visitor's file is checked at the build's
      // public address instead, passed only on a 200 with the object's stored ETag; any S3 status, any other answer, fails as before)
      if (error?.transport && !opts?.range?.get?.('range')) {
        const edge = await verifiedAtEdge(key, { config, build, etagOf: r2.etagOf }).catch(() => null);
        if (edge) {
          console.log(`  R2 shim transport failure, verified at the edge: ${key} = ${edge.path} (${edge.httpEtag})`);
          return edge;
        }
      }
      readFailures.push(`R2 read ${key}: ${String(error?.message ?? error).slice(0, 300)} (after ${((Date.now() - t0) / 1000).toFixed(1)} s)`);
      throw error;
    }
  },
};
const manifests = new Map();
// The site's own top-level static files (public/), which a Battlefront page imports from the site root: the entry page's
// phone gate imports /phone.js (docs/decisions/2026-12-05-phones-stay-on-the-classic-site.md). On the real site the
// site's files answer these; without them here the entry module fails and the front end never starts.
const PUBLIC = join(ROOT, 'public');
function siteFile(url) {
  const path = new URL(url, 'http://127.0.0.1').pathname;
  if (!/^\/[A-Za-z0-9_-]+\.m?js$/.test(path)) return null;
  const full = join(PUBLIC, path.slice(1));
  return existsSync(full) ? readFileSync(full) : null;
}
const server = createServer(async (req, res) => {
  const request = new Request(`http://127.0.0.1:${port}${req.url}`, { method: req.method, headers: req.headers });
  const out = await servePlay(request, { PLAY: binding }, config, manifests).catch((e) => new Response(String(e), { status: 500 }));
  if (!out) {
    const body = siteFile(req.url);
    if (body) {
      res.writeHead(200, { 'content-type': 'text/javascript; charset=utf-8', 'cross-origin-resource-policy': 'same-origin', 'cache-control': 'no-store' });
      res.end(req.method === 'HEAD' ? undefined : body);
      return;
    }
    res.writeHead(404);
    res.end();
    return;
  }
  res.writeHead(out.status, Object.fromEntries(out.headers));
  res.end(Buffer.from(await out.arrayBuffer()));
});
await new Promise((r) => server.listen(port, '127.0.0.1', r));

// Linux headless WebGPU canvas images need the Vulkan SwiftShader backend as well as ANGLE.
const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--enable-unsafe-webgpu', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--use-vulkan=swiftshader', '--enable-features=Vulkan'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const observation = observeSmokePage(page);
const problems = [];
const t0 = Date.now();
try {
  await page.goto(`http://127.0.0.1:${port}${ENGINE}${build}/?from=%2Fgalaxy%2Fhoth`, { waitUntil: 'load', timeout: 120000 });
  const up = await page.waitForFunction(() => window.__playFlow?.state === 'menu', null, { timeout: wait, polling: 500 }).then(() => true, () => false);
  const facts = await page.evaluate(() => ({ isolated: crossOriginIsolated, gpu: !!navigator.gpu, back: document.querySelector('.tp-return')?.getAttribute('href') ?? null }));
  if (!up) problems.push(`the front end did not reach its menu in ${wait / 1000} s (state ${await page.evaluate(() => window.__playFlow?.state ?? 'none')})`);
  if (!facts.isolated) problems.push('the page is not cross-origin isolated');
  if (facts.back !== '/#/galaxy/hoth') problems.push(`the way back is ${JSON.stringify(facts.back)}, not /#/galaxy/hoth`);
} catch (error) {
  problems.push(`the page: ${error.message.split('\n')[0]}`);
} finally {
  await observation.close(browser);
  server.close();
}
problems.push(...observation.failures);
// Retain event phase, timing and stack so a teardown diagnosis is reviewable.
for (const diagnostic of observation.diagnostics) console.log(`  smoke diagnostic: ${JSON.stringify(diagnostic)}`);
// (the R2 reads only explain a failure: one the Worker survived, by its retry or inside its time limit, never fails the step)
if (problems.length) problems.push(...readFailures);
else for (const r of readFailures) console.log(`  (recovered) ${r}`);
console.log(`${build}: ${problems.length ? `failed\n  - ${problems.join('\n  - ')}` : `the front end is up in ${Math.round((Date.now() - t0) / 1000)} s, isolated, the way back in its corner`}`);
process.exit(problems.length ? 1 : 0);
