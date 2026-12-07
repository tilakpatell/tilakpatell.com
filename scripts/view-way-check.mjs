/* global window, document, location, getComputedStyle, requestAnimationFrame */
// The way between the two views (src/lib/viewWay.js, src/components/ViewWay.jsx), pressed in a browser:
// the classic site to the map by the nav's switch and back by the map's, a link across, less motion and a
// phone. It fails on a cut (a veil never seen part-way, coming or going), a press that isn't answered within
// a few frames, a switch that doesn't glide, a toast raised before the way has gone, a way left behind, and a
// veil where there should be none. Against a dev server or the production build with vite preview:
//   BASE=http://127.0.0.1:4173 node scripts/view-way-check.mjs
// In software GL (the cloud) the map is slow to make and to tear down: a run takes about a minute.
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { angleFor, findChromium, launchArgs } from './lib/chromium.mjs';
import { DEVICES } from './lib/devices.mjs';

const base = process.env.BASE ?? 'http://127.0.0.1:5173';
const browser = await chromium.launch({ executablePath: findChromium() ?? undefined, args: launchArgs({ angle: angleFor() }) });
const navigation = { waitUntil: 'load', timeout: 120000 };
const ANSWER_MS = 150; // the press answered (the veil begun) within this of the click, in software GL
const failures = [];

async function visit({ start = 'home', device = 'desktop', reducedMotion = 'no-preference' } = {}) {
  const d = DEVICES.find((x) => x.id === device);
  const ctx = await browser.newContext({ viewport: { width: d.width, height: d.height }, hasTouch: Boolean(d.touch), isMobile: Boolean(d.touch), userAgent: d.ua, reducedMotion });
  await ctx.addInitScript((s) => {
    if (sessionStorage.getItem('view-way-check')) return;
    sessionStorage.setItem('view-way-check', '1');
    localStorage.setItem('tp-intro', '1');
    localStorage.setItem('tp-start', JSON.stringify(s));
    localStorage.setItem('tp-tour', JSON.stringify({ offered: true, dismissed: true }));
    localStorage.setItem('tp-quality', '"low"');
  }, start);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  return { ctx, page, errors };
}

// what the way did, frame by frame from the press: the veil's opacity, the switch's transform, the toast
async function watch(page) {
  await page.evaluate(() => {
    const m = (window.__way = { clickAt: null, answered: null, veil: [], moved: false, toastBeforeGone: false, gone: null });
    window.addEventListener('click', (e) => { m.clickAt ??= e.timeStamp; }, true);
    const tick = (t) => {
      if (m.clickAt != null) {
        const v = document.querySelector('.view-veil');
        const o = v ? +getComputedStyle(v).opacity : null;
        if (o != null) m.veil.push(o);
        if (m.answered == null && o != null && o > 0) m.answered = t - m.clickAt;
        for (const s of document.querySelectorAll('.view-switch')) if (getComputedStyle(s).transform !== 'none') m.moved = true;
        if (document.querySelector('.toast') && document.documentElement.dataset.way) m.toastBeforeGone = true;
        if (m.veil.length && !v && m.gone == null) m.gone = t - m.clickAt;
      }
      if (m.clickAt == null || t - m.clickAt < 30000) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
}
const result = (page) => page.evaluate(() => ({ ...window.__way, hash: location.hash, way: document.documentElement.dataset.way ?? null, flight: 'flight' in document.documentElement.dataset }));
const partWay = (veil) => veil.some((o) => o > 0.05 && o < 0.95);
const until = (page, fn, ms = 60000) => page.waitForFunction(fn, null, { timeout: ms, polling: 100 });
// the next page's address, then no veil and no way left (a cut, with neither, is let through to the asserts that name it)
async function arrive(page, hash, ms = 60000) {
  await page.waitForURL((url) => hash.test(url.hash), { timeout: ms });
  await until(page, () => !document.querySelector('.view-veil') && !document.documentElement.dataset.way, ms);
  await page.waitForTimeout(300);
}

async function check(name, fn) {
  const t = Date.now();
  try {
    await fn();
    console.log(`ok   ${name} (${((Date.now() - t) / 1000).toFixed(0)}s)`);
  } catch (e) {
    failures.push(name);
    console.log(`FAIL ${name}: ${String(e.message ?? e).split('\n')[0]}`);
  }
}

await check('the classic site to the map, by the nav’s switch, and back by the map’s', async () => {
  const { ctx, page, errors } = await visit();
  await page.goto(`${base}/#/home`, navigation);
  await page.locator('.site-nav .view-switch button', { hasText: 'Universe' }).waitFor();
  // (once the page has settled, as the press back does: a press inside /home's
  // own load, a task of up to a second here, waits on that and not on the way)
  await page.waitForTimeout(1500);
  await watch(page);
  await page.locator('.site-nav .view-switch button', { hasText: 'Universe' }).click();
  await arrive(page, /^#\/universe\/home$/);
  let r = await result(page);
  assert.ok(partWay(r.veil), 'a cut: the veil never seen part-way');
  assert.ok(r.answered != null && r.answered < ANSWER_MS, `answered in ${Math.round(r.answered)} ms`);
  assert.ok(r.moved, 'the switch glides to the corner');
  assert.equal(r.toastBeforeGone, false, 'the toast waits for the new view');
  assert.equal(await page.locator('.view-switch[data-size="hud"] button[aria-pressed="true"]', { hasText: 'Universe' }).count(), 1);
  // and back, by the map's own switch, once its top row is up
  const hud = page.locator('.view-switch[data-size="hud"] button', { hasText: 'Classic site' });
  await hud.waitFor({ timeout: 120000 });
  await page.waitForTimeout(1500);
  await watch(page);
  await hud.click();
  await arrive(page, /^#\/home$/, 120000);
  r = await result(page);
  assert.ok(partWay(r.veil), 'a cut back: the veil never seen part-way');
  assert.equal(r.flight, false, 'the map’s flight is over');
  await until(page, () => +getComputedStyle(document.querySelector('.site-nav')).opacity === 1, 5000);
  assert.deepEqual(errors, []);
  await ctx.close();
});

await check('a link from the pages into the map takes the same way, and keeps the pick', async () => {
  const { ctx, page, errors } = await visit();
  await page.goto(`${base}/#/home`, navigation);
  await page.locator('main a.hero-universe').waitFor();
  await watch(page);
  await page.locator('main a.hero-universe').click();
  await arrive(page, /^#\/universe\/home$/);
  const r = await result(page);
  assert.ok(partWay(r.veil), 'a cut: the veil never seen part-way');
  assert.equal(await page.evaluate(() => localStorage.getItem('tp-start')), '"home"');
  assert.deepEqual(errors, []);
  await ctx.close();
});

await check('less motion: no veil, the page just changes', async () => {
  const { ctx, page } = await visit({ reducedMotion: 'reduce' });
  await page.goto(`${base}/#/home`, navigation);
  await watch(page);
  await page.locator('.site-nav .view-switch button', { hasText: 'Universe' }).click();
  await page.waitForURL((url) => url.hash === '#/universe/home', { timeout: 60000 });
  await page.waitForTimeout(800);
  const r = await result(page);
  assert.equal(r.veil.length, 0, 'no veil');
  assert.equal(r.way, null);
  await ctx.close();
});

await check('a phone: no veil, the bigger screen’s card', async () => {
  const { ctx, page } = await visit({ device: 'phone' });
  await page.goto(`${base}/#/home`, navigation);
  await watch(page);
  await page.locator('main a.hero-universe').click();
  await page.getByRole('dialog', { name: /needs a bigger screen/i }).waitFor();
  const r = await result(page);
  assert.equal(r.veil.length, 0, 'no veil');
  assert.equal(r.hash, '#/home');
  await ctx.close();
});

await browser.close();
if (failures.length) {
  console.log(`\n${failures.length} failed`);
  process.exit(1);
}
console.log('\nthe way between the two views holds');
