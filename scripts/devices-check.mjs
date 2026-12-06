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
//   overlap-hit  two controls' hit areas crossing (each is then cut at the midpoint)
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
// under lab/devices/ (not committed; --out must stay under lab/), and exits
// 1 on any finding unless --report: the whole shell is checked, and each
// finding is labelled with whose files draw it. An id it does not know, a
// run with nothing to visit, a guide, ⌘K or settings that will not open and
// a map or world that never draws on a device that is given it all fail
// too. Build first (npm run build). The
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
import { DEVICES, MODES, ROUTES, STATES, byOwner, gather, judge, markdown, outDir, ownerOf, pick, plan, tally } from './lib/devices.mjs';
import { probe } from './lib/devices-probe.mjs';
import { freePort, noisy } from './lib/noise.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const args = parseArgs(process.argv.slice(2));
const list = (s) => (typeof s === 'string' ? s.split(',').map((x) => x.trim()).filter(Boolean) : []);
const fail = (why) => {
  console.log(`FAIL ${why}`);
  process.exit(1);
};
let devices, routes, modes, states, out;
try {
  devices = pick(DEVICES, list(args.devices), (d) => d.id, 'device');
  routes = pick(ROUTES, list(args.routes), (r) => r.path, 'route');
  modes = pick(MODES, list(args.modes), (m) => m, 'mode');
  states = pick(STATES, list(args.states), (s) => s, 'state');
  out = outDir(ROOT.replace(/\/$/, ''), args.out);
} catch (e) {
  fail(e.message);
}
for (const flag of ['devices', 'routes', 'modes', 'states']) if (args[flag] === true) fail(`--${flag} takes a list (--${flag} a,b)`);
const jobs = Math.max(1, Number(args.jobs) || Math.min(6, Math.max(2, cpus().length - 1)));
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
// (whatever happens after this, the server goes when the script does)
process.on('exit', () => server.kill());
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => process.exit(1));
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
const browser = await chromium.launch({ executablePath: exe, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }).catch((e) => fail(`Chromium did not start: ${String(e.message ?? e).split('\n')[0]}`));

const wait = (page, ms) => page.waitForTimeout(ms);
const dialogs = (page) => page.evaluate(() => [...document.querySelectorAll('[role=dialog]')].filter((d) => d.checkVisibility()).length);
const modal = (page) => page.evaluate(() => [...document.querySelectorAll('[role=dialog][aria-modal=true]')].some((d) => d.checkVisibility()));
// (a panel loads the first time it is asked for: it is given a few seconds to come up, then a moment to settle)
// On the map the wait is long: drawn in software at 2560×1080 the map holds
// the main thread, and ⌘K was timed opening 13 seconds after the key
// arrived (the key is not lost; a graphics chip answers at once).
// (each visit says how slow its page is: the visits run side by side)
const slowBy = new WeakMap();
const rises = async (page, before, ms = 8000) => {
  ms *= slowBy.get(page) ?? 1;
  for (const t0 = Date.now(); Date.now() - t0 < ms; await wait(page, 150)) {
    if ((await dialogs(page)) > before) {
      await wait(page, 600);
      return true;
    }
  }
  return false;
};

// Whose a state is, for a finding that it never opened (lib/devices.mjs's ownerOf reads it as a trail).
const STATE_TRAIL = { menu: 'div#mobile-menu', guide: 'div#guide-panel.guide-panel', palette: 'div.palette', settings: 'div.settings-sheet' };

// Each way of opening something over the page: true once it is up, false
// when it should have opened and did not, null when this screen has none.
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
    if (!(await button.isVisible().catch(() => false))) return null; // (no menu on this screen: nothing to open)
    if (await modal(page)) return null; // (a card asking a question is over the bar: a phone's, for a world)
    await button.click({ timeout: 3000 }).catch(() => {});
    await wait(page, 500);
    return (await button.getAttribute('aria-expanded').catch(() => null)) === 'true';
  },
  guide: async (page) => {
    const before = await dialogs(page);
    await page.keyboard.press('?');
    // (the panel is fetched the first time, and a map drawn in software is slow to answer a key)
    if (await rises(page, before, 6000)) return true;
    // (a page whose field has the keys, the terminal: the button instead)
    await page.locator('.guide-btn').click({ timeout: 2000 }).catch(() => {});
    return rises(page, before, 6000);
  },
  palette: async (page) => {
    const before = await dialogs(page);
    await page.keyboard.press('Control+k');
    return rises(page, before);
  },
  settings: async (page) => {
    const before = await dialogs(page);
    await page.evaluate(() => window.dispatchEvent(new Event('tp:settings')));
    if (!(await rises(page, before))) return false;
    // On the map and in a world the menu takes the request (lib/palette's
    // settingsForDialog): it must have landed on its Settings tab, or what is
    // measured is another tab's.
    const tab = await page.evaluate(() => {
      const tabs = [...document.querySelectorAll('[role=tab][data-tab]')].filter((t) => t.checkVisibility());
      return tabs.length ? (tabs.find((t) => t.getAttribute('aria-selected') === 'true')?.dataset.tab ?? 'none') : null;
    });
    return tab == null || tab === 'settings' ? true : { wrong: `the settings opened the menu on its ${tab} tab, not Settings` };
  },
};

async function visit({ device, mode, route }) {
  const rows = [];
  const notes = [];
  const row = (state, f, gotUniverse) => ({ device: device.id, mode, route: route.path, state, kind: f.kind, selector: f.selector, what: f.what, owner: ownerOf(f, { route: route.path, state, gotUniverse }) });
  const ctx = await browser.newContext({ viewport: { width: device.width, height: device.height }, screen: { width: device.width, height: device.height }, hasTouch: !!device.touch, userAgent: device.ua, deviceScaleFactor: 1, colorScheme: mode, reducedMotion: 'no-preference' });
  await ctx.addInitScript((m) => {
    window.localStorage.setItem('tp-intro', '1');
    window.localStorage.setItem('tp-start', '"home"');
    window.localStorage.setItem('tp-mode', m);
    window.localStorage.setItem('tp-quality', 'low');
  }, mode);
  let gotUniverse = false;
  try {
  const page = await ctx.newPage();
  if (device.safe) {
    // (where this Chromium can't, the notch is simply not there: the check is then of the page without one)
    const cdp = await ctx.newCDPSession(page);
    await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: device.safe }).catch(() => notes.push('no safe-area emulation in this Chromium'));
  }
  let errors = [];
  page.on('pageerror', (e) => errors.push(`page error: ${e.message}`));
  page.on('console', (m) => m.type() === 'error' && !noisy(m.text()) && errors.push(`console: ${m.text()}`));
  const load = async () => {
    await page.goto(`${base}/#${route.path}`, { waitUntil: 'load', timeout: 120000 });
    await page.evaluate(() => document.fonts?.ready).catch(() => {});
    if (route.threeD && device.kind === 'phone') {
      await page.getByRole('dialog', { name: /needs a bigger screen/i }).waitFor();
    } else if (route.threeD) {
      gotUniverse = await page.waitForSelector('canvas', { timeout: 60000, state: 'attached' }).then(() => true, () => false);
    }
    await wait(page, gotUniverse ? 5000 : 1800);
    atRest = await dialogs(page);
    // (and any page drawing in 3D, the projects' cartridges: its frames hold the keys up too)
    slowBy.set(page, gotUniverse || (await page.evaluate(() => !!document.querySelector('canvas'))) ? 5 : 1);
  };
  // what is up with nothing opened by the check (a phone's card for a world, a world's ask)
  let atRest = 0;
  const shut = async (ms = 3000) => {
    ms *= slowBy.get(page) ?? 1;
    for (const t0 = Date.now(); Date.now() - t0 < ms; await wait(page, 150)) if ((await dialogs(page)) <= atRest) return true;
    return false;
  };
  try {
    await load();
    // (a map or a world that never drew, on a device that is given it, is not a light page to measure)
    if (route.threeD && device.kind !== 'phone' && !gotUniverse) rows.push(row('load', { kind: 'error', selector: 'canvas', what: 'no canvas: the 3D never started' }, true));
    for (const state of states) {
      let opened = false;
      try {
        opened = await OPEN[state](page);
      } catch (e) {
        notes.push(`${state}: ${String(e.message ?? e).split('\n')[0]}`);
      }
      // (up, but not what was asked for: measured as it is, and said)
      if (opened && opened !== true) {
        rows.push(row(state, { kind: 'error', selector: state, what: opened.wrong, trail: [gotUniverse ? 'div.hud' : (STATE_TRAIL[state] ?? '')] }, gotUniverse));
        opened = true;
      }
      if (opened) {
        const m = await page.evaluate(probe, { rest: state === 'rest' });
        m.safe = device.safe ?? null;
        m.errors = [...new Set(errors)];
        errors = [];
        const found = judge(m, device).map((f) => row(state, f, gotUniverse));
        rows.push(...found);
        if (found.length || shootAll) {
          const name = `${device.id}-${mode}-${route.path.replace(/\W+/g, '_')}-${state}.png`;
          await page.screenshot({ path: join(out, 'shots', name), timeout: 60000 }).catch(() => {});
        }
      }
      // a thing that should open and did not is a finding, not a state to skip
      // (the page's foot is not one: a page shorter than the screen has none)
      if (opened === false && state !== 'scrolled') rows.push(row(state, { kind: 'error', selector: state, what: `the ${state} did not open`, trail: [STATE_TRAIL[state] ?? ''] }, gotUniverse));
      if (state === 'rest') continue;
      if (state === 'scrolled') {
        await page.evaluate(() => window.scrollTo(0, 0));
        await wait(page, 400);
        continue;
      }
      // Shut it again, and see that it is shut, before the next state opens:
      // one left up would be measured under the next (the guide over the
      // settings). A thing Esc will not shut is a finding, and the page is
      // loaded afresh so the next state still starts clean.
      if (state === 'menu') {
        const button = page.locator('button[aria-controls="mobile-menu"]');
        const up = async () => (await button.getAttribute('aria-expanded').catch(() => null)) === 'true';
        if (opened) await button.click({ timeout: 5000 }).catch(() => {});
        await wait(page, 600);
        // (a slow frame can swallow the first press: once more before it is called stuck)
        if (await up()) {
          await button.click({ timeout: 5000 }).catch(() => {});
          await wait(page, 1200);
        }
        if (await up()) {
          rows.push(row(state, { kind: 'error', selector: state, what: 'the menu did not shut on its button', trail: [STATE_TRAIL.menu] }, gotUniverse));
          await load();
        }
        continue;
      }
      if (opened) await page.keyboard.press('Escape');
      if (!(await shut())) {
        await page.keyboard.press('Escape'); // (a menu with a page open inside it takes two)
        if (!(await shut(1500))) {
          if (opened) rows.push(row(state, { kind: 'error', selector: state, what: `the ${state} did not shut on Esc`, trail: [STATE_TRAIL[state] ?? ''] }, gotUniverse));
          await load();
        }
      }
    }
  } catch (e) {
    rows.push(row('load', { kind: 'error', selector: 'page', what: `didn’t load: ${String(e.message ?? e).split('\n')[0]}` }, route.threeD && device.kind !== 'phone'));
  }
  } finally {
    await ctx.close().catch(() => {});
  }
  const tag = `${device.id} ${mode} ${route.path}`;
  const mine = rows.filter((r) => r.owner === 'mine').length;
  console.log(`${rows.length ? 'FAIL' : 'ok  '} ${tag}${rows.length ? ` · ${rows.length} (${mine} the devices lane’s)` : ''}${notes.length ? ` · ${notes.join('; ')}` : ''}`);
  return rows;
}

const t0 = Date.now();
const visits = plan({ devices, routes, modes });
if (!visits.length) fail('nothing to visit');
const rows = [];
let next = 0;
try {
  await Promise.all(
    Array.from({ length: Math.min(jobs, visits.length) }, async () => {
      while (next < visits.length) rows.push(...(await visit(visits[next++])));
    }),
  );
} finally {
  await browser.close().catch(() => {});
  server.kill();
}

const took = (Date.now() - t0) / 1000;
const order = (r) => `${String(devices.findIndex((d) => d.id === r.device)).padStart(2, '0')}|${r.route}|${r.mode}|${r.state}|${r.kind}|${r.selector}`;
rows.sort((a, b) => order(a).localeCompare(order(b)));
const owners = byOwner(rows);
await writeFile(join(out, 'report.json'), `${JSON.stringify({ at: new Date().toISOString(), visits: visits.length, took: Math.round(took), counts: tally(rows), owners, gathered: gather(rows), rows }, null, 2)}\n`);
const summary = markdown({ rows, devices, visits: visits.length, took });
await writeFile(join(out, 'summary.md'), summary);
console.log(`\n${summary}`);
const things = gather(rows).length;
console.log(things ? `FAIL ${things} thing${things === 1 ? '' : 's'} to fix (${Object.entries(owners).map(([o, n]) => `${o === 'mine' ? 'devices lane' : o}: ${n}`).join(', ')}); see ${out.slice(ROOT.length)}/summary.md and shots/` : 'ok   nothing to fix on any device');
process.exit(things && !args.report ? 1 : 0);
