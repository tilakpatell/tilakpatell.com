/* global window */
// The new planet engine's ground material, seen before the engine draws: the test slab
// (scripts/astra-surface-slab/slab.js: a stepped cliff, its scree apron, a gully with a flow path, a ridge,
// hummocky flats) drawn with src/astra/surface/ground.js from 200 m, 20 m and 2 m, dry, wet after rain and
// under lying snow, on Ultra and on Low. For the owner's desktop:
//   node scripts/desktop/proof.mjs script --ref <branch> --script astra-surface-slab --serve none
// and anywhere (software GL draws it slowly):
//   node scripts/astra-surface-slab.mjs [SIZE=3840x2160] [ONLY=cliff-from-20m] [WHEN=dry,wet,snow] [LEVELS=ultra,low]
//     [SUN=-0.742,0.423,-0.520] (the sun at 25° over the cliff's faces, so its ledges throw their shadows)
// Writes OUT/<shot>.<when>.<level>.png (OUT defaults to lab/astra-surface-slab) and result.json.
import { mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { findChromium } from './lib/chromium.mjs';
import { heightAt } from './astra-surface-slab/slab.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const over = (x, z, up) => [x, heightAt(x, z) + up, z];
export const SHOTS = {
  'cliff-from-200m': { eye: over(-160, 120, 200), at: [150, 40, 0] },
  'cliff-from-20m': { eye: over(60, 40, 20), at: [140, 25, 0] },
  'cliff-foot-from-2m': { eye: over(96, 8, 1.7), at: [130, 12, -4] },
  'gully-from-20m': { eye: over(-190, 40, 20), at: [-120, heightAt(-120, 0), 0] },
  'gully-on-foot': { eye: over(-140, 9, 1.7), at: [-110, heightAt(-110, 0) - 1, 0] },
  'ridge-from-200m': { eye: over(-200, 20, 200), at: [0, 25, -250] },
};
export const WHEN = {
  dry: null,
  wet: { wet: 1, puddle: 0.8, snow: 0, fresh: 0 },
  snow: { wet: 0.3, puddle: 0, snow: 0.6, fresh: 1 },
};
export const LEVELS = { ultra: 1, low: 0.3 };

/** The frames a run draws: every shot in every weather, on each level. */
export function plan(env = {}) {
  const list = (v, all) => (v ? v.split(',').filter(Boolean) : Object.keys(all));
  const shots = list(env.ONLY, SHOTS), when = list(env.WHEN, WHEN), levels = list(env.LEVELS, LEVELS);
  for (const s of shots) if (!SHOTS[s]) throw new Error(`no such shot: ${s}`);
  return levels.flatMap((level) => shots.flatMap((shot) => when.map((w) => ({ shot, when: w, level, file: `${shot}.${w}.${level}.png` }))));
}

async function main() {
  const rows = plan(process.env);
  const [W, H] = (process.env.SIZE ?? '3840x2160').split('x').map(Number);
  const OUT = process.env.OUT ?? join(ROOT, 'lab/astra-surface-slab');
  mkdirSync(OUT, { recursive: true });
  const { createServer } = await import('vite');
  const server = await createServer({ root: ROOT, logLevel: 'error', server: { host: '127.0.0.1', port: 0, hmr: false, watch: null, fs: { strict: false } } });
  await server.listen();
  const base = `http://127.0.0.1:${server.httpServer.address().port}`;
  const exe = process.env.CHROME ?? findChromium() ?? ['/opt/pw-browsers/chromium'].find(existsSync);
  const browser = await chromium.launch({ executablePath: exe, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl'] });
  const result = { size: [W, H], pictures: [], errors: [], warnings: [] };
  for (const level of [...new Set(rows.map((r) => r.level))]) {
    const page = await (await browser.newContext({ viewport: { width: W, height: H } })).newPage();
    // a program that did not compile, or a page error, fails the run; a resource the browser asked for and did
    // not get (its favicon) is only kept (a scan that does not load fails through slab.errors)
    page.on('console', (m) => { if (m.type() === 'error') (/Failed to load resource/.test(m.text()) ? result.warnings : result.errors).push(m.text().slice(0, 800)); });
    page.on('pageerror', (e) => result.errors.push(String(e.message ?? e)));
    await page.goto(`${base}/scripts/astra-surface-slab/index.html?quality=${LEVELS[level]}`);
    const up = await page.waitForFunction(() => window.slab?.ready || window.slab?.errors?.length, null, { timeout: 1200000, polling: 500 }).then(() => true).catch(() => false);
    if (!up) { result.errors.push(`${level}: the page never came up`); await page.context().close(); continue; }
    for (const r of rows.filter((x) => x.level === level)) {
      const t0 = Date.now();
      await page.evaluate((a) => window.slab.shoot(a), { ...SHOTS[r.shot], clock: WEATHER(r.when), quality: LEVELS[level], ...sunOf(process.env) });
      const png = await page.screenshot({ type: 'png' });
      writeFileSync(join(OUT, r.file), png);
      result.pictures.push({ ...r, ms: Date.now() - t0 });
      console.log(r.file, `${Date.now() - t0} ms`);
    }
    await page.context().close();
  }
  writeFileSync(join(OUT, 'result.json'), `${JSON.stringify(result, null, 1)}\n`);
  await browser.close();
  await server.close();
  if (result.errors.length) { console.error(result.errors.slice(0, 3).join('\n')); process.exit(1); }
}
const WEATHER = (w) => WHEN[w];
/** SUN=x,y,z: the direction to the sun, for a low sun that throws the ledges' shadows (default: the host's own). */
export const sunOf = (env = {}) => (env.SUN ? { sun: env.SUN.split(',').map(Number) } : {});

if (!process.env.VITEST) await main();
