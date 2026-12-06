/* global window */
// Exploring in a browser: a sector charted on the way in, the scan on Z,
// direct and multi-hop jumps, stopping a route, and the data sold at a station.
//
//   node scripts/explore-check.mjs [--url http://127.0.0.1:5173] [--out lab/explore] [--chromium /path]
//
// It starts the dev server unless --url names one, opens /universe flying the
// cruiser, goes out past the Core and scans the nearest system. It jumps to
// a distant system in one go, chooses Hops in Flight settings, then stops
// a second route by its HUD button. Docking sells the banked data.
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, readdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { createServer } from 'node:net';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const args = {};
const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i++) {
  if (!argv[i].startsWith('--')) continue;
  const next = argv[i + 1];
  args[argv[i].slice(2)] = next === undefined || next.startsWith('--') ? true : argv[++i];
}
const OUT = join(ROOT, typeof args.out === 'string' ? args.out : 'lab/explore');

// ── the server: the dev server, as universe-check.mjs starts it ──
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
  let down = null;
  server.on('exit', (code) => (down ??= `vite exited with ${code}`));
  base = `http://127.0.0.1:${port}`;
  const up = Date.now();
  for (;;) {
    try {
      if ((await fetch(base)).ok) break;
    } catch {
      /* not yet */
    }
    if (down || Date.now() - up > 60000) {
      server.kill();
      throw new Error(down ?? 'the dev server never answered');
    }
    await new Promise((r) => setTimeout(r, 300));
  }
}

const exe = args.chromium ?? process.env.CHROMIUM ?? (await readdir('/opt/pw-browsers').catch(() => [])).filter((n) => /^chromium-\d+$/.test(n)).map((n) => `/opt/pw-browsers/${n}/chrome-linux/chrome`).find(existsSync);
if (!exe) throw new Error('no Chromium (set CHROMIUM=/path/to/chrome)');
const browser = await chromium.launch({ executablePath: exe, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl'] });
await mkdir(OUT, { recursive: true });
let failed = 0;
const fail = (what) => {
  failed++;
  console.log(`FAIL ${what}`);
};
const pass = (what) => console.log(`ok   ${what}`);


const until = (page, fn, arg, ms) => page.waitForFunction(fn, arg, { timeout: ms, polling: 500 }).then(() => true, () => false);
const record = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('tp-explore') ?? '{}').data ?? null);
try {
  const ctx = await browser.newContext({ viewport: { width: 800, height: 500 }, deviceScaleFactor: 0.5 });
  await ctx.addInitScript(() => {
    localStorage.setItem('tp-intro', '1');
    localStorage.setItem('tp-start', '"universe"');
    localStorage.setItem('tp-tour', '"skipped"');
    localStorage.setItem('tp-worlds', '"load"');
    localStorage.setItem('tp-software', '"on"');
    sessionStorage.setItem('tp-gl-anyway', 'true');
    localStorage.setItem('tp-quality', 'low');
    localStorage.setItem('tp-sharpness', '0.5');
    localStorage.setItem('tp-universe-ship', '"cruiser"');
    window.__tpKeepFrames = true;
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e.message ?? e)));
  await page.goto(`${base}/?quality=low#/universe`, { waitUntil: 'domcontentloaded', timeout: 180000 });
  await page.waitForFunction(() => window.__universeDebug?.state?.model && window.__universeDebug.economy, null, { timeout: 300000, polling: 250 });
  await page.evaluate(() => window.__universeDebug.teleport(181000, 0, 0, -Math.PI / 2, 0));
  if (await until(page, () => Object.keys(JSON.parse(localStorage.getItem('tp-explore') ?? '{}').data?.charted ?? {}).length > 0, null, 300000)) pass(`charted: ${Object.keys((await record(page))?.charted ?? {}).join(' ')}`);
  else fail('no sector charted on the way in');
  if (!(await until(page, () => window.__universeDebug.places.stations().length > 0, null, 300000))) throw new Error('no station loaded');
  const st = await page.evaluate(() => window.__universeDebug.places.stations()[0]);
  await page.locator('canvas').first().click({ position: { x: 5, y: 5 }, force: true }).catch(() => {});
  // Scan a system beyond the first word of the original exploration save.
  const contact = { sector: 'E:2,0', index: 40 };
  await page.waitForFunction(({ sector, index }) => window.__universeDebug.expanse.sectors().get(sector)?.systems[index], contact, { timeout: 120000 });
  await page.evaluate(({ sector, index }) => {
    const d = window.__universeDebug;
    const [x, y, z] = d.expanse.sectors().get(sector).systems[index].at;
    d.teleport(x, y + 7000, z);
  }, contact);
  const before = (await record(page))?.data ?? 0;
  await page.keyboard.press('z');
  if (await until(page, (b) => (JSON.parse(localStorage.getItem('tp-explore') ?? '{}').data?.data ?? 0) > b, before, 20000)) pass(`the scan banked ${(await record(page)).data - before} data`);
  else fail(`the scan banked nothing (note: ${await page.evaluate(() => window.__universeDebug.state.note?.text)})`);
  if (await page.evaluate((index) => window.__universeDebug.record().isScanned([2, 0, 0], index), contact.index)) pass('system 40 is recorded');
  else fail('scanner missed system 40');
  await page.screenshot({ path: join(OUT, 'scan.png') });
  // The default jumps straight to the destination, past the Mk I's two-sector range.
  const far = 'E:10,0:0';
  await page.evaluate((id) => window.__universeDebug.travel(id, 'hyper'), far);
  await page.waitForFunction((id) => {
    const { jump, hop } = window.__universeDebug.state;
    return jump?.id === id && !hop;
  }, far, { timeout: 120000 });
  await page.waitForFunction((id) => window.__universeDebug.state.arrived?.id === id, far, { timeout: 180000 });
  pass('the default long jump reached its destination in one leg');

  await page.keyboard.press('o');
  const settings = page.getByRole('group', { name: 'Long jumps' });
  if (await settings.getByRole('button', { name: 'Direct' }).getAttribute('aria-pressed') !== 'true') fail('Direct was not selected by default');
  await settings.getByRole('button', { name: 'Hops' }).click();
  await page.keyboard.press('Escape');
  const charged = () => {
    const { hyperAt, stats, interdicted } = window.__universeDebug.state;
    return !interdicted && (hyperAt === null || performance.now() / 1000 - hyperAt >= 5 * (stats.jump ?? 1));
  };
  await page.waitForFunction(charged, null, { timeout: 60000 });
  // Uncharted even after the first jump: the cruiser's portal shortcuts charted sectors.
  await page.evaluate(() => window.__universeDebug.travel('E:20,0:0', 'hyper'));
  await page.waitForFunction(() => window.__universeDebug.state.hop?.k === 1, null, { timeout: 120000 });
  const legs = await page.evaluate(() => window.__universeDebug.state.hop.n);
  if (legs >= 4) pass(`the optional route starts at hop 1 of ${legs}`);
  else fail(`expected at least four legs, got ${legs}`);
  await page.getByRole('button', { name: 'Stop hops', exact: true }).click();
  await page.waitForFunction(() => !window.__universeDebug.state.hop && !window.__universeDebug.state.jump, null, { timeout: 180000 });
  await page.waitForFunction(charged, null, { timeout: 60000 });
  const stopped = await page.evaluate(() => {
    const { hop, jump, auto, pending } = window.__universeDebug.state;
    return !hop && !jump && !auto && !pending;
  });
  if (stopped) pass('Stop hops leaves the ship idle after recharge');
  else fail('a stopped route resumed');
  await page.evaluate(() => window.__universeDebug.teleport(181000, 0, 0, -Math.PI / 2, 0));
  await page.waitForFunction((id) => window.__universeDebug.places.resolve(id), st.id, { timeout: 300000 });
  const credits = await page.evaluate(() => window.__universeDebug.economy.credits);
  const banked = (await record(page))?.data ?? 0;
  await page.evaluate((id) => window.__universeDebug.travel(id, 'hyper'), st.id);
  if (await until(page, (id) => window.__universe().docked === id, st.id, 300000)) pass(`docked at ${st.name}`);
  else fail(`never docked at ${st.id}`);
  await until(page, (c) => window.__universeDebug.economy.credits > c, credits, 30000);
  const after = await page.evaluate(() => window.__universeDebug.economy.credits);
  const left = (await record(page))?.data ?? 0;
  if (banked > 0 && after > credits && left === 0) pass(`the bank's ${banked} data sold for ${after - credits} credits`);
  else fail(`bank ${banked} → ${left}, credits ${credits} → ${after}`);
  await page.screenshot({ path: join(OUT, 'sold.png') });
  if (errors.length) fail(`page errors: ${errors.join(' | ')}`);
  else pass('no page errors');
  await ctx.close();
} catch (e) {
  fail(String(e.message ?? e));
} finally {
  await browser.close();
  server?.kill();
}
process.exit(failed ? 1 : 0);
