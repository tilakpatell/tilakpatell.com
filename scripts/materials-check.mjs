/* global window, document */
// The materials in a browser: the Cargo tab's hold, a hull patch used from
// it, and a dock's Market tab with its works (src/components/universe/market/
// looks.js, manifest.js and works.js).
//
//   node scripts/materials-check.mjs [--url http://127.0.0.1:5173] [--out lab/materials] [--chromium /path] [--before]
//
// It starts the dev server unless --url names one, opens /universe flying the
// RV at a desktop's size and a phone's, puts a mixed hold aboard (raw, salvage,
// refined, a hull patch, a hauled specialty, a pure rare, contraband) and a worn
// hull, and checks: the Cargo tab draws a card a good with its icon and its
// story; its patch takes the wear down; docked at the Core's exchange, the
// Market tab's goods have their icons and its works turn the scrap into
// components. --before only takes the pictures (main, before the change).
// Shots in lab/materials. Exit 1 on any miss.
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
const OUT = join(ROOT, typeof args.out === 'string' ? args.out : 'lab/materials');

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

const exe = args.chromium ?? process.env.CHROMIUM ?? (await readdir('/opt/pw-browsers').catch(() => [])).filter((n) => /^chromium-\d+$/.test(n)).map((n) => [`/opt/pw-browsers/${n}/chrome-linux/chrome`, `/opt/pw-browsers/${n}/chrome-linux64/chrome`]).flat().find(existsSync);
if (!exe) throw new Error('no Chromium (set CHROMIUM=/path/to/chrome)');
const browser = await chromium.launch({ executablePath: exe, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl'] });
await mkdir(OUT, { recursive: true });
let failed = 0;
const fail = (what) => {
  failed++;
  console.log(`FAIL ${what}`);
};
const pass = (what) => console.log(`ok   ${what}`);



const BEFORE = Boolean(args.before);
const until = (page, fn, arg, ms) => page.waitForFunction(fn, arg, { timeout: ms, polling: 500 }).then(() => true, () => false);
const check = (ok, what) => (ok ? pass(what) : BEFORE ? console.log(`--   ${what} (before)`) : fail(what));

const SIZES = [
  { name: 'desktop', viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 },
  { name: 'phone', viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
];

try {
  for (const size of SIZES) {
    const ctx = await browser.newContext({ viewport: size.viewport, deviceScaleFactor: size.deviceScaleFactor, isMobile: size.isMobile, hasTouch: size.hasTouch });
    await ctx.addInitScript(() => {
      localStorage.setItem('tp-intro', '1');
      localStorage.setItem('tp-start', '"universe"');
      localStorage.setItem('tp-quality', 'low');
      localStorage.setItem('tp-universe-ship', '"rv"');
      localStorage.setItem('tp-worlds', '"load"'); // (a phone's 3D on, as home-check.mjs has it)
      localStorage.setItem('tp-software', '"on"'); // (past the GPU gate: a software GL is the point here)
      window.__tpKeepFrames = true;
    });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e.message ?? e)));
    await page.goto(`${base}/?quality=low&universe=on#/universe`, { waitUntil: 'domcontentloaded', timeout: 180000 });
    await page.waitForFunction(() => window.__universeDebug?.state?.model && window.__universeDebug.market?.(), null, { timeout: 900000, polling: 250 });
    await until(page, () => Boolean(window.__universeDebug.economy), null, 60000);
    await page.evaluate(() => {
      const d = window.__universeDebug;
      const m = d.market();
      const hold = m.hold('rv', d.state.core.hold);
      const add = (g, n, sector, pocket = null) => hold.add(g, n, { sector, pocket });
      add('iron', 4, [2, 0, 1]);
      add('scrap', 4, [6, -1, 3]);
      add('alloys', 1, [0, 0, 0]);
      add('components', 1, [0, 0, 0]);
      add('patches', 2, [0, 0, 0]);
      add('spice', 3, [0, 0, 0], 'starwars');
      add('voidcrystal-pure', 1, [31, -4, 2]);
      add('contraband', 1, [12, 3, -2]);
      m.know({ stationId: 'home', label: 'The Core’s exchange', sector: [0, 0, 0], pocket: null, type: 'industry', area: { id: 'core', kind: 'core', danger: 0, richness: 0, d: 0 } });
      m.setWear('rv', 0.6);
      d.economy?.credit?.(2000, 'check');
    });
    await page.locator('canvas').first().click({ position: { x: 5, y: 5 }, force: true }).catch(() => {});
    await page.waitForTimeout(1000);
    // the Cargo tab: I opens the menu on it
    const tab = page.locator('.fm-cargo');
    for (let i = 0; i < 3 && !(await tab.isVisible().catch(() => false)); i++) {
      await page.keyboard.press('i');
      if (await tab.waitFor({ timeout: 15000 }).then(() => true, () => false)) break;
      await page.locator('canvas').first().click({ position: { x: 5, y: 5 }, force: true }).catch(() => {});
    }
    await page.waitForTimeout(600);
    await page.screenshot({ path: join(OUT, `cargo-${size.name}${BEFORE ? '-before' : ''}.png`) });
    const cards = await page.locator('.fm-good').count();
    check(cards >= 6, `${size.name}: the Cargo tab draws ${cards} cards`);
    const story = await page.locator('.fm-good[data-good="voidcrystal-pure"] .fm-good-story').innerText().catch(() => '');
    check(/31 sectors out/.test(story), `${size.name}: the pure void crystal’s story: ${story}`);
    const wide = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
    check(wide, `${size.name}: no sideways scroll`);
    // the hold's head at rest: the body opens at its top, no fade over it
    const rest = await page.evaluate(() => ({ top: document.querySelector('.hud-pause-body')?.scrollTop ?? -1, less: document.querySelector('.hud-pause-view')?.hasAttribute('data-less') }));
    check(rest.top === 0 && !rest.less, `${size.name}: the tab opens at its top with no fade over the head (scrollTop ${rest.top})`);
    if (!BEFORE) {
      // scrolled, the hold's head stays pinned at the body's top, over the fade
      const pinned = await page.evaluate(() => {
        const body = document.querySelector('.hud-pause-body');
        const top = document.querySelector('.fm-hold-top');
        body.scrollTop = 200;
        const b = body.getBoundingClientRect().top;
        const t = top.getBoundingClientRect().top;
        const z = window.getComputedStyle(top).zIndex;
        body.scrollTop = 0;
        return { gap: Math.round(t - b), z };
      });
      check(Math.abs(pinned.gap) <= 2 && Number(pinned.z) > 1, `${size.name}: scrolled, the hold's head stays pinned over the fade (${pinned.gap} px from the top, z ${pinned.z})`);
      await page.locator('.fm-good-use').click();
      const wear = await page.evaluate(() => window.__universeDebug.market().wearOf('rv'));
      check(Math.abs(wear - 0.3) < 1e-6, `${size.name}: a hull patch took the wear from 60% to ${Math.round(wear * 100)}%`);
      await page.waitForTimeout(300);
      await page.screenshot({ path: join(OUT, `cargo-${size.name}-patched.png`) });
    }
    await page.keyboard.press('Escape');
    // docked at the Core's exchange: its Market tab, and its works
    await page.evaluate(() => window.__universeDebug.travel('home'));
    const market = page.locator('.universe-market');
    // (on a phone the place's panel is tucked behind its chip: shown once the ship's there)
    await until(page, () => window.__universeDebug.state.at === 'home', null, 120000);
    const show = page.getByRole('button', { name: /Show the panel/ });
    if (size.isMobile && (await show.waitFor({ timeout: 30000 }).then(() => true, () => false))) await show.click();
    const docked = await market.waitFor({ state: 'attached', timeout: 120000 }).then(() => true, () => false);
    check(docked, `${size.name}: docked at the Core’s exchange, its Market tab open`);
    if (docked) {
      await market.scrollIntoViewIfNeeded();
      await page.waitForTimeout(800);
      await page.screenshot({ path: join(OUT, `market-${size.name}${BEFORE ? '-before' : ''}.png`) });
      const icons = await market.locator('.universe-market-rows .good-icon').count();
      check(icons > 5, `${size.name}: ${icons} goods on the board with their icons`);
      if (!BEFORE) {
        const works = market.locator('.universe-market-works');
        await works.scrollIntoViewIfNeeded();
        await page.screenshot({ path: join(OUT, `works-${size.name}.png`) });
        await works.locator('li[data-recipe="scrap-components"] button').click();
        const comps = await page.evaluate(() => window.__universeDebug.market().hold('rv', window.__universeDebug.state.core.hold).count('components'));
        check(comps === 3, `${size.name}: the works made 4 scrap into 2 components (${comps} aboard)`);
        await page.waitForTimeout(300);
        await page.screenshot({ path: join(OUT, `works-${size.name}-made.png`) });
      }
    }
    check(!errors.length, `${size.name}: no page errors${errors.length ? `: ${errors.join(' | ')}` : ''}`);
    await ctx.close();
  }
} catch (e) {
  fail(String(e.message ?? e));
} finally {
  await browser.close();
  server?.kill();
}
process.exit(failed ? 1 : 0);
