/* global window */
// A generated comet shot from fixed cameras set by its head, its tail and its
// star, in the game's own light, on the graphics chip: the "before" of the
// comet work, and its after with --query.
//
//   node scripts/houdini/space/rings/comet-shots.mjs [--sector 0,0] [--nth 0] [--size 3840x2160]
//     [--quality ultra] [--shots side,head,sunward,inside] [--query ''] [--name before]
//     [--out C:/houdini-space/rings/comets] [--url http://127.0.0.1:5300 (else its own dev server)]
//
// The cameras: side (square to the tail, far enough for all of it), head (a
// few comas off the nucleus, the tail running away), sunward (from the star's
// side, the head against the tail behind it), inside (in the tail, a third of
// the way down it, looking back at the head).
import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import sharp from 'sharp';
import { gpuArgs, isSoftware } from '../../../desktop/proof-gpu.mjs';
import { parseArgs } from '../../../lib/args.mjs';
import { findChromium } from '../../../lib/chromium.mjs';
import { hideAround } from '../../../lib/nebula-shots.mjs';

const ROOT = fileURLToPath(new URL('../../../../', import.meta.url));
const args = parseArgs(process.argv.slice(2));
const text = (name, or) => (typeof args[name] === 'string' ? args[name] : or);
const [sx, sz] = text('sector', '0,0').split(',').map(Number);
const nth = Number(text('nth', '0'));
const tier = text('quality', 'ultra');
const [W, H] = text('size', '3840x2160').split('x').map(Number);
const out = resolve(text('out', 'C:/houdini-space/rings/comets'));
const shots = text('shots', 'side,head,sunward,inside').split(',').filter(Boolean);
const query = text('query', '');
const label = text('name', 'before');

// (this checkout's own dev server, closed when the shots end; --url to use one already running)
async function serve() {
  const { createServer } = await import('vite');
  const given = text('url', null);
  if (given) {
    const ssr = await createServer({ root: ROOT, logLevel: 'error', server: { middlewareMode: true, hmr: false, watch: null } });
    return { base: given.replace(/\/$/, ''), server: ssr, stop: () => ssr.close() };
  }
  const server = await createServer({ root: ROOT, logLevel: 'error', server: { host: '127.0.0.1', port: 0, hmr: false, watch: null, fs: { strict: false } } });
  await server.listen();
  return { base: `http://127.0.0.1:${server.httpServer.address().port}`, server, stop: () => server.close() };
}

// (the comet the generator makes nth in the sector, and where its head is now)
async function findComet(server) {
  const gen = await server.ssrLoadModule('/src/components/expanse/shared/gen.js');
  const { rowAt } = await server.ssrLoadModule('/src/components/expanse/gen/paths.js');
  const sector = gen.fullSector(gen.UNIVERSE, sx, 0, sz);
  const rows = sector.extras?.comet ?? [];
  if (!rows[nth]) throw new Error(`sector ${sx},${sz} has ${rows.length} comets`);
  const row = rows[nth];
  return { name: row.name, seed: String(row.seed), size: row.size, tail: row.tail, at: rowAt(row, gen.spaceTime(Date.now())) };
}

// (in the page: the camera held at `cam` round the comet; null while its sector isn't in)
const aim = async ([seed, cam]) => {
  const d = window.__universeDebug;
  const { THREE, state } = d;
  const { rowAt } = await import('/src/components/expanse/gen/paths.js');
  const { tailOf } = await import('/src/components/expanse/gen/extras/systems.js');
  let row = null;
  for (const s of d.expanse.sectors?.()?.values?.() ?? []) for (const r of s.extras?.comet ?? []) if (String(r.seed) === seed) row = r;
  if (!row) return null;
  const t = state.spaceT;
  const head = new THREE.Vector3(...rowAt(row, t));
  const tail = tailOf(row, t);
  const dir = new THREE.Vector3(...tail.dir).normalize();
  const L = tail.length * row.size;
  const star = new THREE.Vector3(...row.star);
  const up = new THREE.Vector3(0, 1, 0);
  const side = new THREE.Vector3().crossVectors(dir, up).normalize();
  let eye;
  let look;
  if (cam === 'side') {
    look = head.clone().addScaledVector(dir, L * 0.45);
    eye = look.clone().addScaledVector(side, L * 1.1).addScaledVector(up, L * 0.15);
  } else if (cam === 'head') {
    look = head.clone().addScaledVector(dir, row.size * 2);
    eye = head.clone().addScaledVector(side, row.size * 14).addScaledVector(dir, -row.size * 6).addScaledVector(up, row.size * 3);
  } else if (cam === 'sunward') {
    const toStar = star.clone().sub(head).normalize();
    eye = head.clone().addScaledVector(toStar, row.size * 30).addScaledVector(side, row.size * 8);
    look = head.clone();
  } else {
    eye = head.clone().addScaledVector(dir, L * 0.33).addScaledVector(side, row.size * 0.5);
    look = head.clone();
  }
  const quat = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(eye, look, up));
  const dist = Math.min(eye.distanceTo(look), 2);
  const target = eye.clone().addScaledVector(look.clone().sub(eye).normalize(), dist);
  const back = eye.clone().addScaledVector(look.clone().sub(eye).normalize(), -30);
  d.teleport(back.x, back.y, back.z);
  state.held = { name: 'comet', view: { target, quat, dist }, t: state.held?.t ?? 0 };
  return { name: row.name, size: row.size, tailLength: +L.toFixed(1), head: head.toArray().map(Math.round) };
};

async function main() {
  const served = await serve();
  const comet = await findComet(served.server);
  console.log('comet', JSON.stringify(comet));
  const { base } = served;
  const browser = await chromium.launch({ executablePath: findChromium(), args: gpuArgs([], { uncapped: true }) });
  const errors = [];
  const report = { comet, tier, size: [W, H], query, shots: {} };
  try {
    const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1, reducedMotion: 'reduce' });
    await ctx.addInitScript((q) => {
      window.localStorage.setItem('tp-intro', '1');
      window.localStorage.setItem('tp-start', '"universe"');
      window.localStorage.setItem('tp-quality', q);
      window.localStorage.setItem('tp-universe-ship', '"falcon"');
      window.__tpKeepFrames = true;
    }, tier);
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(String(e.message ?? e)));
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text().slice(0, 1500)));
    await page.goto(`${base}/?quality=${tier}&calibrate=off${query ? `&${query}` : ''}#/universe`, { waitUntil: 'domcontentloaded', timeout: 1200000 });
    await page.waitForFunction(() => typeof window.__universe === 'function' && window.__universe().ship && window.__universeDebug?.state?.model, null, { timeout: 1200000, polling: 500 });
    report.renderer = await page.evaluate(() => {
      const gl = window.__universeDebug.renderer.getContext();
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      return gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER);
    });
    if (isSoftware(report.renderer)) console.log(`(drawn in software: ${report.renderer})`);
    await hideAround(page);
    await page.evaluate(() => window.__universeDebug.post?.grain?.(0));
    await page.evaluate((at) => window.__universeDebug.teleport(at[0] + 300, at[1] + 100, at[2] + 300, 0, 0), comet.at);
    for (let i = 0; !(await page.evaluate(aim, [comet.seed, 'side'])); i++) {
      if (i % 15 === 0) console.log('waiting for the comet');
      if (i > 450) throw new Error(`${comet.name} never came in`);
      await page.waitForTimeout(2000);
    }
    for (const name of shots) {
      await page.evaluate(aim, [comet.seed, name]);
      await page.evaluate(() => window.__universe().frames(10));
      const where = await page.evaluate(aim, [comet.seed, name]);
      const ms = await page.evaluate(async () => {
        const { post } = window.__universeDebug;
        if (post) post.sharpness = 1;
        await window.__universe().frames(6);
        const t0 = performance.now();
        await window.__universe().frames(20);
        return Math.round(((performance.now() - t0) / 20) * 10) / 10;
      });
      await page.evaluate(aim, [comet.seed, name]);
      await page.evaluate(() => window.__universe().frames(2));
      const png = await page.screenshot({ type: 'png', timeout: 600000 });
      const meta = await sharp(png).metadata();
      await mkdir(out, { recursive: true });
      const file = `comet-${label}-${name}`;
      await writeFile(join(out, `${file}.png`), png);
      report.shots[file] = { ms, picture: [meta.width, meta.height], where };
      console.log(file, JSON.stringify(report.shots[file]));
    }
  } catch (e) {
    errors.push(String(e?.stack ?? e));
  }
  report.errors = [...new Set(errors)].slice(0, 30);
  await mkdir(out, { recursive: true });
  await writeFile(join(out, `${label}.json`), `${JSON.stringify(report, null, 2)}\n`);
  await browser.close();
  await served.stop();
  if (report.errors.length) console.log(`ERRORS ${report.errors.join(' | ').slice(0, 4000)}`);
  process.exit(report.errors.length ? 1 : 0);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
