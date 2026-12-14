/* global window, document */
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire('/home/user/tilakpatell.com/');
const { chromium } = require('playwright-core');
const sharp = require('sharp');
const arg = (n, f) => {
  const i = process.argv.indexOf(`--${n}`);
  return i > 0 ? process.argv[i + 1] : f;
};
const BASE = arg('url', 'https://tilakpatell.com');
const QUALITY = arg('quality', 'high');
const OUT = arg('out', '/tmp/claude-0/s/064714361282/scratchpad/live');
const PLACE = arg('place', 'The Portal');
const SECS = Number(arg('secs', '260'));
const STALE = arg('stale', '0') === '1';
const TAG = STALE ? 'stale-' : 'fresh-';
mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--js-flags=--max-old-space-size=4096'] });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
await ctx.addInitScript((q) => {
  window.localStorage.setItem('tp-intro', '1');
  window.localStorage.setItem('tp-start', '"universe"');
  window.localStorage.setItem('tp-tour', '"skipped"');
  window.localStorage.setItem('tp-universe-ship', '"falcon"');
  window.localStorage.setItem('tp-worlds', JSON.stringify('load'));
  window.localStorage.setItem('tp-software', JSON.stringify('on'));
  window.localStorage.setItem('tp-quality', JSON.stringify(q));
}, QUALITY);
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(`PAGEERROR ${String(e.message ?? e).slice(0, 500)}`));
page.on('console', (m) => m.type() === 'error' && !/favicon/i.test(m.text()) && errors.push(`error: ${m.text().slice(0, 500)}`));
page.on('requestfailed', (r) => errors.push(`REQFAILED ${r.url().slice(0, 160)} ${r.failure()?.errorText}`));
page.on('response', (r) => r.status() >= 400 && errors.push(`HTTP ${r.status()} ${r.url().slice(0, 160)}`));
const shot = async (name) => {
  const png = await page.screenshot({ timeout: 300000 }).catch(() => null);
  if (png) await sharp(png).jpeg({ quality: 80 }).toFile(`${OUT}/${name}-${QUALITY}.jpg`);
};
const look = () =>
  page.evaluate(() => ({
    hash: window.location.hash,
    canvases: [...document.querySelectorAll('canvas')].map((c) => `${c.className || c.id || 'canvas'}:${c.width}x${c.height}`).join(' '),
    veil: document.querySelector('.loading-veil')?.className ?? null,
    toast: [...document.querySelectorAll('[class*="toast"], [role="status"], [role="alert"]')].map((e) => e.textContent.trim().slice(0, 90)).filter(Boolean).slice(0, 4),
    dbg: window.__universeDebug?.state?.ship ? [Math.round(window.__universeDebug.state.ship.x), Math.round(window.__universeDebug.state.ship.z)] : null,
  }));
await page.goto(`${BASE}/?quality=${QUALITY}&calibrate=off#/universe`, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => document.querySelector('canvas.world-canvas') && (!document.querySelector('.loading-veil') || document.querySelector('.loading-veil.is-done')), null, { timeout: 600000, polling: 500 }).catch(() => console.log('never came up'));
await page.waitForTimeout(8000);
if (STALE) {
  // a deploy lands while the tab is open: every file of the old build is gone
  const had = new Set();
  page.on('requestfinished', (r) => had.add(r.url()));
  await page.route('**/assets/**', (route) => route.fulfill({ status: 404, contentType: 'text/html', body: 'gone' }));
  console.log('STALE: every /assets file not already in the page is now a 404');
}
await page.mouse.click(640, 360);
await page.keyboard.press('m');
await page.waitForSelector('input[placeholder*="Find a place"]', { timeout: 120000 });
await page.fill('input[placeholder*="Find a place"]', PLACE);
await page.waitForTimeout(3000);
await shot('nav-1-found');
const rows = await page.evaluate(() => [...document.querySelectorAll('button, [role="option"], li')].map((b) => b.textContent.trim().replace(/\s+/g, ' ').slice(0, 60)).filter((t) => t).slice(0, 80));
console.log('rows', JSON.stringify(rows));
const row = page.locator('button, [role="option"]').filter({ hasText: PLACE }).first();
await row.click({ timeout: 20000 }).catch((e) => console.log('row click failed', String(e).slice(0, 200)));
await page.waitForTimeout(3000);
await shot('nav-2-picked');
const buttons = await page.evaluate(() => [...document.querySelectorAll('button')].map((b) => b.textContent.trim().replace(/\s+/g, ' ').slice(0, 50)).filter((t) => t));
console.log('buttons', JSON.stringify(buttons));
const go = page.locator('button').filter({ hasText: /^(Jump|Go|Fly|Engage|Set course|Plot)/i }).last();
console.log('go button', await go.textContent().catch(() => null));
await go.click({ timeout: 20000 }).catch((e) => console.log('go click failed', String(e).slice(0, 200)));
await page.waitForTimeout(25000);
await shot(`${TAG}nav-3-jumped`);
console.log('after the jump', JSON.stringify(await look()), errors.slice(0, 6));
// then on into it, the autopilot's way: super speed to the same place
await page.locator('button').filter({ hasText: /^Super speed/i }).first().click({ timeout: 20000 }).catch((e) => console.log('drive click failed', String(e).slice(0, 160)));
await page.waitForTimeout(1500);
const go2 = page.locator('button').filter({ hasText: /The Portal/i }).filter({ hasText: /^(Jump|Go|Fly|Engage|Set course|Plot|Super)/i }).last();
console.log('go2 button', await go2.textContent().catch(() => null));
await go2.click({ timeout: 20000 }).catch((e) => console.log('go2 click failed', String(e).slice(0, 200)));
await page.waitForTimeout(1500);
await page.locator('button').filter({ hasText: /Back to flying/i }).first().click({ timeout: 20000 }).catch((e) => console.log('back click failed', String(e).slice(0, 160)));
await shot(`${TAG}nav-4-flying`);
let last = '';
let seen = 0;
for (let t = 0; t <= SECS; t += 2) {
  const s = await look().catch((e) => ({ err: String(e).slice(0, 100) }));
  const line = JSON.stringify(s);
  if (line !== last) console.log(`[${String(t).padStart(3)}s]`, line);
  last = line;
  if (t % 10 === 0) await shot(`${TAG}trip-${String(t).padStart(3, '0')}`);
  if (/curve/.test(s.hash ?? '') && /world-canvas/.test(s.canvases ?? '') && !/hyperspace/.test(s.canvases ?? '')) {
    await shot(`${TAG}arrived`);
    console.log('ARRIVED in the Curve at', t);
    break;
  }
  if (errors.length > seen) {
    console.log(`[${t}s] new errors`, errors.slice(seen, seen + 6));
    seen = errors.length;
  }
  await page.waitForTimeout(2000);
}
await browser.close();
