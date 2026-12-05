/* global window, document */
// The site on every kind of device, in one command: it serves the built site,
// opens a matrix of screens (two phones and one on its side, a tablet by
// touch both ways up, a short laptop, a desktop, a wide screen and an
// ultrawide; light and dark) against the classic pages, the universe and a
// world, and in each state (the page at rest, scrolled, the nav's menu, the
// guide, ⌘K, the settings) fails on what a person would call broken:
//
//   overflow-x   the page scrolls sideways
//   hit-size     a control whose hit area is under 44×44 by touch, 36×36 otherwise
//   overlap      two fixed things crossing (the bar, the ? button, a toast, a card)
//   safe-area    words or a button of a fixed thing under the notch or the home bar
//   clipped      text cut off with nothing to say so, or run off the screen
//   small-text   prose under 14px on a phone
//   long-line    a line of prose past --measure on a wide screen
//   error        a console or a page error that isn't known noise
//
//   node scripts/devices-check.mjs [--report] [--devices phone,desktop] [--routes /home,/travel]
//     [--modes light] [--states rest,guide] [--jobs 4] [--out lab/devices] [--dist dist] [--shots all] [--chromium /path]
//
// It writes report.json, summary.md and a screenshot of each failing state
// under lab/devices/ (not committed), and exits 1 on a finding in this
// lane's files unless --report. A finding on another lane's surface (the
// bar, the settings, the front door, the universe) is listed under “For the
// other lanes” and fails nothing here. Build first (npm run build). The
// rules are scripts/lib/devices.mjs (tested); what the page is asked is
// scripts/lib/devices-probe.mjs.
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { cpus } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from './lib/args.mjs';
import { findChromium } from './lib/chromium.mjs';
import { DEVICES, MODES, ROUTES, STATES, gather, judge, markdown, ownerOf, plan, tally } from './lib/devices.mjs';
import { probe } from './lib/devices-probe.mjs';
import { freePort, noisy } from './lib/noise.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const args = parseArgs(process.argv.slice(2));
const list = (s) => (typeof s === 'string' ? s.split(',').map((x) => x.trim()).filter(Boolean) : []);
const pick = (all, asked, key) => (asked.length ? all.filter((x) => asked.includes(key(x))) : all);
const devices = pick(DEVICES, list(args.devices), (d) => d.id);
const routes = pick(ROUTES, list(args.routes), (r) => r.path);
const modes = pick(MODES, list(args.modes), (m) => m);
const states = pick(STATES, list(args.states), (s) => s);
const jobs = Math.max(1, Number(args.jobs) || Math.min(6, Math.max(2, cpus().length - 1)));
const out = join(ROOT, typeof args.out === 'string' ? args.out : 'lab/devices');
const shootAll = args.shots === 'all';
// (--dist: a build somewhere else, vite build --outDir, to check one while another is being served)
const dist = typeof args.dist === 'string' ? args.dist : 'dist';

if (!existsSync(join(ROOT, dist, 'index.html'))) {
  console.log(`FAIL no ${dist}/ to serve (npm run build first)`);
  process.exit(1);
}
const exe = (typeof args.chromium === 'string' && args.chromium) || findChromium();
if (!exe) {
  console.log('FAIL no Chromium (set CHROMIUM=/path/to/chrome)');
  process.exit(1);
}

const { chromium } = await import('playwright-core');
const port = await freePort();
// vite found as node finds it: a worktree has no node_modules of its own
const vite = join(dirname(createRequire(import.meta.url).resolve('vite/package.json')), 'bin/vite.js');
const server = spawn(process.execPath, [vite, 'preview', '--outDir', dist, '--port', String(port), '--strictPort', '--host', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' });
const base = `http://127.0.0.1:${port}`;
for (const up = Date.now(); ; ) {
  try {
    if ((await fetch(base)).ok) break;
  } catch {
    /* not yet */
  }
  if (Date.now() - up > 30000) {
    server.kill();
    console.log('FAIL vite preview never answered');
    process.exit(1);
  }
  await new Promise((r) => setTimeout(r, 300));
}

await rm(out, { recursive: true, force: true });
await mkdir(join(out, 'shots'), { recursive: true });
const browser = await chromium.launch({ executablePath: exe, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });

const wait = (page, ms) => page.waitForTimeout(ms);
const dialogs = (page) => page.evaluate(() => [...document.querySelectorAll('[role=dialog]')].filter((d) => d.checkVisibility()).length);

// Each way of opening something over the page: true once it is up.
const OPEN = {
  rest: async () => true,
  scrolled: async (page) => {
    const moved = await page.evaluate(() => {
      window.scrollTo(0, document.documentElement.scrollHeight);
      return window.scrollY > 40;
    });
    await wait(page, 500);
    return moved;
  },
  menu: async (page) => {
    const button = page.locator('button[aria-controls="mobile-menu"]');
    if (!(await button.isVisible().catch(() => false))) return false;
    await button.click({ timeout: 3000 }).catch(() => {});
    await wait(page, 500);
    return (await button.getAttribute('aria-expanded').catch(() => null)) === 'true';
  },
  guide: async (page) => {
    const before = await dialogs(page);
    await page.keyboard.press('?');
    await wait(page, 600);
    return (await dialogs(page)) > before;
  },
  palette: async (page) => {
    const before = await dialogs(page);
    await page.keyboard.press('Control+k');
    await wait(page, 700);
    return (await dialogs(page)) > before;
  },
  settings: async (page) => {
    const before = await dialogs(page);
    await page.evaluate(() => window.dispatchEvent(new Event('tp:settings')));
    await wait(page, 900);
    return (await dialogs(page)) > before;
  },
};

async function visit({ device, mode, route }) {
  const rows = [];
  const notes = [];
  const ctx = await browser.newContext({ viewport: { width: device.width, height: device.height }, screen: { width: device.width, height: device.height }, hasTouch: !!device.touch, userAgent: device.ua, deviceScaleFactor: 1, colorScheme: mode, reducedMotion: 'no-preference' });
  await ctx.addInitScript((m) => {
    window.localStorage.setItem('tp-intro', '1');
    window.localStorage.setItem('tp-start', '"home"');
    window.localStorage.setItem('tp-mode', m);
    window.localStorage.setItem('tp-quality', 'low');
  }, mode);
  const page = await ctx.newPage();
  if (device.safe) {
    // (where this Chromium can't, the notch is simply not there: the check is then of the page without one)
    const cdp = await ctx.newCDPSession(page);
    await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: device.safe }).catch(() => notes.push('no safe-area emulation in this Chromium'));
  }
  let errors = [];
  page.on('pageerror', (e) => errors.push(`page error: ${e.message}`));
  page.on('console', (m) => m.type() === 'error' && !noisy(m.text()) && errors.push(`console: ${m.text()}`));
  const tag = `${device.id} ${mode} ${route.path}`;
  let gotUniverse = false;
  const load = async () => {
    await page.goto(`${base}/#${route.path}`, { waitUntil: 'load', timeout: 120000 });
    await page.evaluate(() => document.fonts?.ready).catch(() => {});
    if (route.threeD) gotUniverse = await page.waitForSelector('canvas', { timeout: device.kind === 'phone' ? 2500 : 60000, state: 'attached' }).then(() => true, () => false);
    await wait(page, gotUniverse ? 5000 : 1800);
  };
  try {
    await load();
    for (const state of states) {
      let opened = false;
      try {
        opened = await OPEN[state](page);
      } catch (e) {
        notes.push(`${state}: ${String(e.message ?? e).split('\n')[0]}`);
      }
      if (opened) {
        const m = await page.evaluate(probe, { rest: state === 'rest' });
        m.safe = device.safe ?? null;
        m.errors = [...new Set(errors)];
        errors = [];
        const found = judge(m, device).map((f) => ({ device: device.id, mode, route: route.path, state, kind: f.kind, selector: f.selector, what: f.what, owner: ownerOf(f, { route: route.path, state, gotUniverse }) }));
        rows.push(...found);
        if (found.length || shootAll) {
          const name = `${device.id}-${mode}-${route.path.replace(/\W+/g, '_')}-${state}.png`;
          await page.screenshot({ path: join(out, 'shots', name), timeout: 60000 }).catch(() => {});
        }
      }
      if (state === 'rest') continue;
      if (state === 'scrolled') {
        await page.evaluate(() => window.scrollTo(0, 0));
        await wait(page, 400);
        continue;
      }
      // shut it again; a thing that won't shut gets a fresh page
      if (opened) {
        if (state === 'menu') await page.locator('button[aria-controls="mobile-menu"]').click({ timeout: 2000 }).catch(() => {});
        else await page.keyboard.press('Escape');
        await wait(page, 400);
        const still = state === 'menu' ? (await page.locator('button[aria-controls="mobile-menu"]').getAttribute('aria-expanded').catch(() => null)) === 'true' : (await dialogs(page)) > (route.threeD && !gotUniverse ? 1 : 0);
        if (still) await load();
      }
    }
  } catch (e) {
    rows.push({ device: device.id, mode, route: route.path, state: 'load', kind: 'error', selector: 'page', what: `didn’t load: ${String(e.message ?? e).split('\n')[0]}`, owner: ownerOf({ kind: 'error' }, { route: route.path, gotUniverse: route.threeD && device.kind !== 'phone' }) });
  }
  await ctx.close();
  const mine = rows.filter((r) => r.owner === 'mine').length;
  console.log(`${mine ? 'FAIL' : rows.length ? 'note' : 'ok  '} ${tag}${rows.length ? ` · ${mine} here, ${rows.length - mine} for other lanes` : ''}${notes.length ? ` · ${notes.join('; ')}` : ''}`);
  return rows;
}

const t0 = Date.now();
const visits = plan({ devices, routes, modes });
const rows = [];
let next = 0;
await Promise.all(
  Array.from({ length: Math.min(jobs, visits.length) }, async () => {
    while (next < visits.length) rows.push(...(await visit(visits[next++])));
  }),
);
await browser.close();
server.kill();

const took = (Date.now() - t0) / 1000;
const order = (r) => `${String(devices.findIndex((d) => d.id === r.device)).padStart(2, '0')}|${r.route}|${r.mode}|${r.state}|${r.kind}|${r.selector}`;
rows.sort((a, b) => order(a).localeCompare(order(b)));
await writeFile(join(out, 'report.json'), `${JSON.stringify({ at: new Date().toISOString(), visits: visits.length, took: Math.round(took), counts: tally(rows), gathered: gather(rows), rows }, null, 2)}\n`);
const summary = markdown({ rows, devices, visits: visits.length, took });
await writeFile(join(out, 'summary.md'), summary);
console.log(`\n${summary}`);
const mine = gather(rows).filter((g) => g.owner === 'mine').length;
console.log(mine ? `FAIL ${mine} thing${mine === 1 ? '' : 's'} to fix here (lab/devices/summary.md, lab/devices/shots/)` : 'ok   nothing to fix here');
process.exit(mine && !args.report ? 1 : 0);
