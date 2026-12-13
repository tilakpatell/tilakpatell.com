/* global window */
// When a world's code is asked for, against the press that goes into it: the
// universe map's Enter on a world (pages/Universe.jsx's go()), or a chapter
// picked on Middle-earth's map (pages/MiddleEarth.jsx's go(id)). On the built
// site, a cold cache a row (a new browser context each), it reads
// performance.getEntriesByType('resource') for every script asked for after
// the press and says how long after it each was asked for.
//
//   npm run build
//   node scripts/press-ahead-check.mjs [--dist dist] [--out file.json] [--gate ask|phone] [--settle 6] [id …]
//     id: a universe's id in components/universe/universes.js (all of them when none is named),
//         or me:<chapter> for a Middle-earth chapter from its map (me:bree)
//     --gate ask: as a device the world gate asks first on (software, nothing said in Settings);
//     --gate phone: a phone's screen. Either way the row should read 0 scripts before the page changes.
//
// A row: the destination, the milliseconds from the press to the change of address, the scripts
// asked for before that change (under the way out: each with its time from the press), and those
// asked for after it (the page's own later parts, and what a fetch ahead missed).
// The container draws in software, so only the request times and the counts mean anything.
import { spawn } from 'node:child_process';
import { existsSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { angleFor, findChromium, launchArgs } from './lib/chromium.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));

const argv = process.argv.slice(2);
const opt = { dist: 'dist', out: null, gate: null, settle: 6 };
const ids = [];
for (let i = 0; i < argv.length; i++) {
  if (argv[i].startsWith('--')) opt[argv[i].slice(2)] = argv[++i];
  else ids.push(argv[i]);
}
const dist = resolve(ROOT, opt.dist);
if (!existsSync(join(dist, 'index.html'))) throw new Error(`no ${opt.dist}/ to serve: npm run build first`);

const { UNIVERSES } = await import('../src/components/universe/universes.js');
const worlds = UNIVERSES.filter((u) => u.to).map((u) => ({ id: u.id, to: u.lands ?? u.to }));
const rows = ids.length ? ids.map((id) => (id.startsWith('me:') ? { id, chapter: id.slice(3) } : worlds.find((w) => w.id === id) ?? { id, to: null })) : worlds;

const port = await new Promise((done) => {
  const s = createServer().listen(0, '127.0.0.1', () => {
    const { port: p } = s.address();
    s.close(() => done(p));
  });
});
const server = spawn(process.execPath, [join(ROOT, 'node_modules/vite/bin/vite.js'), 'preview', '--outDir', dist, '--port', String(port), '--strictPort', '--host', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' });
const base = `http://127.0.0.1:${port}`;
for (let i = 0; i < 100; i++) {
  if (await fetch(base).then((r) => r.ok, () => false)) break;
  await new Promise((r) => setTimeout(r, 200));
}

const VIEW = opt.gate === 'phone'
  ? { viewport: { width: 390, height: 844 }, screen: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1' }
  : { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 };

const browser = await chromium.launch({ executablePath: findChromium(), args: launchArgs({ angle: angleFor() }) });
const scripts = () => performance.getEntriesByType('resource').filter((e) => /\.js(\?|$)/.test(e.name)).map((e) => ({ name: e.name.split('/').pop(), at: e.startTime }));
const out = [];
for (const row of rows) {
  const ctx = await browser.newContext(VIEW);
  await ctx.addInitScript((gate) => {
    const set = (k, v) => window.localStorage.setItem(k, v);
    set('tp-intro', '1');
    set('tp-start', '"universe"');
    set('tp-sound', 'off');
    set('tp-tour', 'skipped');
    set('tp-software', JSON.stringify('on'));
    set('tp-map3d', 'force');
    if (gate !== 'ask') {
      set('tp-worlds', JSON.stringify('load'));
      set('tp-ask-download', 'off');
    }
    window.sessionStorage.setItem('tp-galaxy-intro', '1');
    window.sessionStorage.setItem('tp-me-opening', '1');
    performance.setResourceTimingBufferSize(20000); // (250 by default: a world would fill it before the press)
    window.__press = null;
    window.addEventListener('click', (e) => {
      if (e.target.closest?.('[data-press-ahead]')) window.__press ??= performance.now();
    }, true);
    window.addEventListener('hashchange', () => (window.__changed ??= performance.now()));
    const push = window.history.pushState.bind(window.history);
    window.history.pushState = (...a) => {
      if (window.__press != null) window.__changed ??= performance.now();
      return push(...a);
    };
  }, opt.gate);
  const page = await ctx.newPage();
  const res = { id: row.id, to: row.to ?? null };
  try {
    if (row.chapter) {
      await page.goto(`${base}/#/middle-earth/map`, { waitUntil: 'domcontentloaded' });
      const stop = page.locator(`.me-pin[data-place="${row.chapter}"]`).first();
      await stop.waitFor({ state: 'visible', timeout: 60000 });
      await page.waitForTimeout(4000);
      await stop.evaluate((el) => el.setAttribute('data-press-ahead', ''));
      res.before = (await page.evaluate(scripts)).length;
      await stop.click();
    } else {
      await page.goto(`${base}/#/universe/${row.id}`, { waitUntil: 'domcontentloaded' });
      const enter = page.locator('.universe-enter, button.hud-prompt:has-text("Go in")').first();
      await enter.waitFor({ state: 'visible', timeout: 90000 });
      await page.waitForTimeout(8000); // (the map up and quiet: its own late chunks are in)
      await enter.evaluate((el) => el.setAttribute('data-press-ahead', ''));
      res.before = (await page.evaluate(scripts)).length;
      await enter.click();
    }
    await page.waitForFunction(() => window.__changed != null, null, { timeout: 30000 }).catch(() => {});
    await page.waitForTimeout(Number(opt.settle) * 1000);
    const got = await page.evaluate((list) => ({ press: window.__press, changed: window.__changed ?? null, hash: window.location.hash, all: list }), await page.evaluate(scripts));
    const after = got.all.filter((s) => got.press != null && s.at >= got.press - 1).map((s) => ({ name: s.name, ms: Math.round(s.at - got.press) }));
    Object.assign(res, {
      landed: got.hash,
      changeMs: got.changed == null || got.press == null ? null : Math.round(got.changed - got.press),
      early: after.filter((s) => got.changed != null && s.ms < got.changed - got.press), // asked for under the way out
      late: after.filter((s) => got.changed == null || s.ms >= got.changed - got.press), // asked for once the page had changed
    });
  } catch (e) {
    res.error = String(e.message).split('\n')[0];
  }
  out.push(res);
  const span = (list) => (list.length ? `${list.length} (${list[0].ms}…${list.at(-1).ms} ms)` : '0');
  console.log(`${res.id.padEnd(14)} ${String(res.landed ?? res.error).padEnd(30)} page changes +${res.changeMs} ms  asked before it ${span(res.early ?? [])}  after it ${span(res.late ?? [])}`);
  await ctx.close();
}
await browser.close();
server.kill();
if (opt.out) writeFileSync(resolve(ROOT, opt.out), `${JSON.stringify({ gate: opt.gate, rows: out }, null, 1)}\n`);
