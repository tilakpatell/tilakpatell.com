/* global window, document */
// The universe map's line along the bottom on a small tablet upright, at
// 600 × 960 and 744 × 1133 (--sizes; tall enough that the compass sits at the
// foot under 768 wide: runtime/hud/flight/flight.css): the arrival's word and the docking fee
// (.universe-prompt[data-note], universe/thumbs.css) against the compass
// (.fc-radar) and the deflectors (.fc-ship), and the jump's button beside it.
// None of them may overlap another.
//
//   node scripts/universe-phone-toast-check.mjs [--url http://127.0.0.1:5173] [--out lab/universe-phone-toast] [--chromium /path] [--tag before] [--sizes 600x960,744x1133]
//
// It starts the dev server unless --url names one, opens /universe flying the
// RV, flies home (the Core's exchange: its arrival line and its docking fee,
// one note), shows the place's panel from its chip as a pilot at a market
// does (the sheet up), measures each pair's overlap in px² while the note's up, and takes
// a picture. Exit 1 on any overlap or any page error.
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
const OUT = join(ROOT, typeof args.out === 'string' ? args.out : 'lab/universe-phone-toast');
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
  ['.universe-prompt[data-note]', '.fc-radar'],
  ['.universe-prompt[data-note]', '.fc-ship'],
  ['.universe-prompt[data-note]', '.universe-jump'],
  ['.universe-jump', '.fc-radar'],
];

try {
  // (--sizes 600x960,744x1133: the sizes measured, each a touch screen upright. Phones stay on the Classic site
  // since 2026-12-05 (decisions/2026-12-05-phones-stay-on-the-classic-site.md), so a small tablet's are the default)
  const SIZES = (typeof args.sizes === 'string' ? args.sizes : '600x960,744x1133').split(',').map((v) => v.split('x').map(Number));
  for (const [width, height] of SIZES) {
    const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    await ctx.addInitScript(() => {
      localStorage.setItem('tp-intro', '1');
      localStorage.setItem('tp-start', '"universe"');
      localStorage.setItem('tp-quality', 'low');
      localStorage.setItem('tp-universe-ship', '"rv"');
      localStorage.setItem('tp-worlds', '"load"');
      localStorage.setItem('tp-software', '"on"');
      window.__tpKeepFrames = true;
    });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e.message ?? e)));
    await page.goto(`${base}/?quality=low&universe=on#/universe`, { waitUntil: 'domcontentloaded', timeout: 180000 });
    const up = await until(page, () => Boolean(window.__universeDebug?.state?.model && window.__universeDebug.economy), null, 900000);
    check(up, `${width}: the map's up`);
    // (credits for the fee, then home: the arrival's line and the fee, one note along the bottom)
    await page.evaluate(() => {
      window.__universeDebug.economy.credit(500, 'check');
      window.__universeDebug.travel('home');
    });
    // (docked, the place's panel shown from its chip, as a pilot at a market has it: the sheet up, and all over it)
    // (the note's a few seconds' long: as it comes up, it's kept a minute, so the panel's opening doesn't race it)
    const noted = await until(page, () => {
      const n = window.__universeDebug.state.note;
      if (!n?.text?.includes('Docking fee')) return false;
      n.until += 60;
      return true;
    }, null, 300000);
    const chip = page.getByRole('button', { name: /Show the panel/ });
    if (await chip.waitFor({ timeout: 60000 }).then(() => true, () => false)) await chip.click();
    const shown = await until(page, () => Boolean(document.querySelector('.universe-prompt[data-note]')?.textContent?.includes('Docking fee')), null, 30000);
    check(noted && shown, `${width}: the arrival's note with its docking fee is up, over the open panel`);
    await page.waitForTimeout(800);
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
    await page.screenshot({ path: join(OUT, `universe-${width}${TAG}.png`) });
    for (const m of meets) {
      if (m.area === null) console.log(`--   ${width}: ${m.a} or ${m.b} not shown`);
      else check(m.area === 0, `${width}: ${m.a} clear of ${m.b} (${m.area ? `${m.area} px² over` : `${m.gap} px apart`})`);
    }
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
