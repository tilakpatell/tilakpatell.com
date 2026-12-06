/* global window, document */
// A galaxy world's HUD on a phone upright, at 360 and 390 px wide: the way
// home's pill (runtime/hud/flight's .fc-home-touch) and the jump's button
// (galaxy.css's .galaxy-jumpbtn) along the top, and the land prompt
// (.galaxy-land) over the compass (.fc-radar) at the foot, beside the climb
// buttons. None of them may overlap another, nor the menu's chip.
//
//   node scripts/galaxy-phone-chips-check.mjs [--url http://127.0.0.1:5173] [--out lab/galaxy-phone-chips] [--chromium /path] [--system tatooine]
//
// It starts the dev server unless --url names one, opens /galaxy/<system>
// flying the RV, waits for the scene to draw (the camera finite), has the
// autopilot park the ship at the planet, waits for the land prompt and the
// jump's button to be up, measures each pair's overlap
// in px² and takes a picture. Exit 1 on any overlap or any page error.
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
const OUT = join(ROOT, typeof args.out === 'string' ? args.out : 'lab/galaxy-phone-chips');
const SYSTEM = typeof args.system === 'string' ? args.system : 'tatooine';
const TAG = typeof args.tag === 'string' ? `-${args.tag}` : '';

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
const check = (ok, what) => {
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`);
};
const until = (page, fn, arg, ms) => page.waitForFunction(fn, arg, { timeout: ms, polling: 500 }).then(() => true, () => false);

// the pairs that mustn't meet: [a, b] selectors (a hidden one's skipped)
const PAIRS = [
  ['.fc-home-touch', '.galaxy-jumpbtn'],
  ['.fc-home-touch', '.hud-pause-chip, .universe-menu-chip, [class*="menu-chip"]'],
  ['.galaxy-jumpbtn', '.hud-pause-chip, .universe-menu-chip, [class*="menu-chip"]'],
  ['.galaxy-land', '.fc-radar'],
  ['.galaxy-land', '.fc-ship'],
  ['.galaxy-land', '.galaxy-jumpbtn'],
  ['.galaxy-land', '.universe-climbs'],
  ['.galaxy-jumpbtn', '.universe-climbs'],
];

try {
  for (const width of [360, 390]) {
    const ctx = await browser.newContext({ viewport: { width, height: 800 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    await ctx.addInitScript(() => {
      localStorage.setItem('tp-intro', '1');
      localStorage.setItem('tp-start', '"universe"');
      localStorage.setItem('tp-quality', 'low');
      localStorage.setItem('tp-universe-ship', '"rv"');
      localStorage.setItem('tp-worlds', '"load"');
      localStorage.setItem('tp-software', '"on"');
      sessionStorage.setItem('tp-galaxy-intro', '1');
      window.__tpKeepFrames = true;
    });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e.message ?? e)));
    await page.goto(`${base}/?quality=low&universe=on#/galaxy/${SYSTEM}`, { waitUntil: 'domcontentloaded', timeout: 180000 });
    const up = await until(page, () => {
      const c = window.__galaxyDebug?.camera?.position;
      return Boolean(window.__galaxyDebug?.state?.ship && c && [c.x, c.y, c.z].every(Number.isFinite));
    }, null, 900000);
    check(up, `${width}: the galaxy's up, its camera finite`);
    // (to the planet, where the land prompt comes up: the autopilot asked again till it takes the ship, refused
    // while the arrival's jump runs; materials-check.mjs's way)
    const there = await until(page, () => window.__galaxyDebug.state.at === 'planet' || (window.__galaxyDebug.goTo('planet') && false), null, 420000);
    check(there, `${width}: the autopilot parked the ship at the planet`);
    // (the land prompt and the jump's button: both up once the ship's by the planet)
    const both = await until(page, () => Boolean(document.querySelector('.galaxy-land') && document.querySelector('.galaxy-jumpbtn') && document.querySelector('.fc-home-touch')), null, 240000);
    check(both, `${width}: the home pill, the jump's button and the land prompt are all up`);
    await page.waitForTimeout(1500);
    const meets = await page.evaluate((pairs) => {
      const box = (sel) => {
        const el = [...document.querySelectorAll(sel)].find((e) => e.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && e.getBoundingClientRect().width > 0);
        return el ? el.getBoundingClientRect() : null;
      };
      return pairs.map(([a, b]) => {
        const p = box(a);
        const q = box(b);
        if (!p || !q) return { a, b, area: null };
        const w = Math.min(p.right, q.right) - Math.max(p.left, q.left);
        const h = Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top);
        return { a, b, area: w > 0 && h > 0 ? Math.round(w * h) : 0, gap: Math.round(Math.max(q.left - p.right, p.left - q.right, q.top - p.bottom, p.top - q.bottom)) };
      });
    }, PAIRS);
    for (const m of meets) {
      if (m.area === null) console.log(`--   ${width}: ${m.a} or ${m.b} not shown`);
      else check(m.area === 0, `${width}: ${m.a} clear of ${m.b.split(',')[0]} (${m.area ? `${m.area} px² over` : `${m.gap} px apart`})`);
    }
    await page.screenshot({ path: join(OUT, `galaxy-${width}${TAG}.png`) });
    check(!errors.length, `${width}: no page errors${errors.length ? `: ${errors.join(' | ')}` : ''}`);
    await ctx.close();
  }
} catch (e) {
  check(false, String(e.message ?? e));
} finally {
  await browser.close();
  server?.kill();
}
process.exit(failed ? 1 : 0);
