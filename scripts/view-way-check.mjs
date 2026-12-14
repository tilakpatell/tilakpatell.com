/* global window, document, location, getComputedStyle, requestAnimationFrame */
// The way between the two views (src/lib/viewWay.js, src/components/ViewWay.jsx), pressed in a browser:
// the classic site to the map by the nav's switch and back by the map's, a link across, less motion and a
// phone. It fails on a cut (a veil never seen part-way, coming or going), a press that isn't answered within
// a few frames, a switch that doesn't glide, a toast raised before the way has gone, a way left behind, and a
// veil where there should be none. And the two sites a step apart (the runtime's park, lib/viewScroll.js,
// lib/view.js's switchSays and key): the map kept under a classic page and shown again with no loading page and
// nothing made anew, let go after its while unseen (?park=<seconds>) and made again under a veil that says how far
// along it is, the veil never lifting on the loading page, the classic page's scroll kept, the switch saying where
// it puts you, its own key both ways, the map's code fetched at idle on a classic page and never on a phone.
// Against a dev server or the production build with vite preview:
//   BASE=http://127.0.0.1:4173 node scripts/view-way-check.mjs
// In software GL (the cloud) the map is slow to make: a run takes about two minutes.
// How long each way takes is scripts/view-way-measure.mjs's to say.
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { angleFor, findChromium, launchArgs } from './lib/chromium.mjs';
import { DEVICES } from './lib/devices.mjs';

const base = process.env.BASE ?? 'http://127.0.0.1:5173';
const browser = await chromium.launch({ executablePath: findChromium() ?? undefined, args: launchArgs({ angle: angleFor() }) });
const navigation = { waitUntil: 'load', timeout: 120000 };
const ANSWER_MS = 150; // the press answered (the veil begun) within this of the click, in software GL
const failures = [];

async function visit({ start = 'home', device = 'desktop', reducedMotion = 'no-preference', ask = 'off' } = {}) {
  const d = DEVICES.find((x) => x.id === device);
  const ctx = await browser.newContext({ viewport: { width: d.width, height: d.height }, hasTouch: Boolean(d.touch), isMobile: Boolean(d.touch), userAgent: d.ua, reducedMotion });
  await ctx.addInitScript(({ start: s, ask }) => {
    if (sessionStorage.getItem('view-way-check')) return;
    sessionStorage.setItem('view-way-check', '1');
    localStorage.setItem('tp-intro', '1');
    localStorage.setItem('tp-start', JSON.stringify(s));
    localStorage.setItem('tp-tour', JSON.stringify({ offered: true, dismissed: true }));
    localStorage.setItem('tp-quality', '"low"');
    // (a device that is not asked before a big download, so the map's code is fetched at idle: in software GL it would be)
    if (ask) localStorage.setItem('tp-ask-download', ask);
  }, { start, ask });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  // the map's own code asked of the server: its page, and the renderer (by the build's names, or the dev server's)
  const mapCode = [];
  page.on('request', (r) => /\/(Front[-.][^/]*|browser[-.][^/]*)\.jsx?(\?|$)/.test(r.url()) && mapCode.push(r.url().split('/').pop()));
  return { ctx, page, errors, mapCode };
}

// what the way did, frame by frame from the press: the veil's opacity, the switch's transform, the toast
async function watch(page) {
  await page.evaluate(() => {
    const m = (window.__way = { clickAt: null, answered: null, veil: [], moved: false, toastBeforeGone: false, gone: null, loadingSeen: false, making: false, bar: false });
    window.addEventListener('click', (e) => { m.clickAt ??= e.timeStamp; }, true);
    window.addEventListener('keydown', (e) => { if (e.key === '\\') m.clickAt ??= e.timeStamp; }, true);
    // (the veil's own fades, by their animations: over the drawn map a software frame is longer than a fade, and a sample misses it)
    document.addEventListener('animationstart', (e) => { if (e.animationName === 'view-veil-in') m.cameIn = true; if (e.animationName === 'view-veil-out') m.wentOut = true; }, true);
    const tick = (t) => {
      if (m.clickAt != null) {
        const v = document.querySelector('.view-veil');
        const o = v ? +getComputedStyle(v).opacity : null;
        if (o != null) m.veil.push(o);
        if (m.answered == null && o != null && o > 0) m.answered = t - m.clickAt;
        for (const s of document.querySelectorAll('.view-switch')) if (getComputedStyle(s).transform !== 'none') m.moved = true;
        if (document.querySelector('.toast') && document.documentElement.dataset.way) m.toastBeforeGone = true;
        // (the map's loading page, seen through the veil or with none; the map being made; the veil saying how far along)
        const loading = Boolean(document.querySelector('.universe-loading:not(.is-done)'));
        if (loading && (o ?? 0) < 0.9 && t - m.clickAt > 50) m.loadingSeen = true;
        if (loading) m.making = true;
        if (document.querySelector('.view-veil-bar')) m.bar = true;
        if (m.veil.length && !v && m.gone == null) m.gone = t - m.clickAt;
      }
      if (m.clickAt == null || t - m.clickAt < 30000) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
}
const result = (page) => page.evaluate(() => ({ ...window.__way, hash: location.hash, way: document.documentElement.dataset.way ?? null, flight: 'flight' in document.documentElement.dataset }));
const partWay = (r) => r.veil.some((o) => o > 0.05 && o < 0.95) || Boolean(r.cameIn && r.wentOut);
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
    console.log(`FAIL ${name}: ${String(e.message ?? e).split('\n').slice(0, process.env.VERBOSE ? 14 : 1).join('\n')}`);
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
  assert.ok(partWay(r), 'a cut: the veil never seen part-way');
  assert.ok(r.answered != null && r.answered < ANSWER_MS, `answered in ${Math.round(r.answered)} ms`);
  assert.ok(r.moved, 'the switch glides to the corner');
  assert.equal(r.toastBeforeGone, false, 'the toast waits for the new view');
  assert.equal(await page.locator('.view-switch[data-size="hud"] button[aria-pressed="true"]', { hasText: 'Universe' }).count(), 1);
  assert.equal(r.loadingSeen, false, 'the veil lifts on the drawn map, never on its loading page');
  assert.ok(r.making && r.bar, 'a map still to be made: the veil stays and says how far along it is');
  // and back, by the map's own switch, once its top row is up
  const hud = page.locator('.view-switch[data-size="hud"] button', { hasText: 'Classic site' });
  await hud.waitFor({ timeout: 120000 });
  await page.waitForTimeout(1500);
  await watch(page);
  await hud.click();
  await arrive(page, /^#\/home$/, 120000);
  r = await result(page);
  assert.ok(partWay(r), 'a cut back: the veil never seen part-way');
  assert.equal(r.flight, false, 'the map’s flight is over');
  await until(page, () => +getComputedStyle(document.querySelector('.site-nav')).opacity === 1, 5000);
  assert.deepEqual(errors, []);
  await ctx.close();
});

await check('the map is kept under a classic page: back on its next frames, nothing made anew, the page’s scroll kept', async () => {
  const { ctx, page, errors } = await visit();
  await page.goto(`${base}/#/experience`, navigation);
  const toMap = page.locator('.site-nav .view-switch button', { hasText: 'Universe' });
  await toMap.waitFor();
  await page.waitForTimeout(1500);
  await toMap.click();
  await arrive(page, /^#\/universe\/experience$/);
  const hud = page.locator('.view-switch[data-size="hud"] button', { hasText: 'Classic site' });
  await hud.waitFor({ timeout: 120000 });
  await page.waitForTimeout(1500);
  // (the canvas marked, to know it again; the camera's view of the station noted)
  await page.evaluate(() => { document.querySelector('.universe-page canvas').__kept = 1; });
  await hud.click();
  await arrive(page, /^#\/experience$/, 120000);
  assert.equal(await page.locator('canvas').evaluateAll((all) => all.some((c) => c.__kept)), false, 'the parked canvas is out of the page');
  // read down the page, across and back: where it was
  await page.mouse.move(640, 500);
  await page.mouse.wheel(0, 1300);
  await page.waitForTimeout(800);
  const y = await page.evaluate(() => window.scrollY);
  assert.ok(y > 1000, `scrolled (${y})`);
  await watch(page);
  await page.keyboard.press('\\'); // (read down, the nav is put away: the switch's key is the way across)
  await arrive(page, /^#\/universe\/experience$/);
  const r = await result(page);
  assert.equal(r.making, false, 'no loading page: the map was kept');
  assert.equal(r.bar, false, 'nothing to say how far along: nothing was made');
  assert.ok(partWay(r), 'the veil still plays');
  assert.equal(await page.evaluate(() => document.querySelector('.universe-page canvas')?.__kept), 1, 'the same canvas, shown again');
  assert.equal(await page.locator('.universe-page [data-gl="on"]').count(), 1);
  await hud.waitFor({ timeout: 30000 });
  await page.waitForTimeout(1500);
  await watch(page);
  await hud.click();
  await arrive(page, /^#\/experience$/, 120000);
  await page.waitForTimeout(400);
  const back = await page.evaluate(() => window.scrollY);
  assert.ok(Math.abs(back - y) <= 4, `the page keeps its scroll (${y} then ${back})`);
  assert.deepEqual(errors, []);
  await ctx.close();
});

await check('a parked map is let go after its while unseen, and made again under a veil that says how far along', async () => {
  const { ctx, page, errors } = await visit();
  await page.goto(`${base}/?park=2#/home`, navigation);
  const toMap = page.locator('.site-nav .view-switch button', { hasText: 'Universe' });
  await toMap.waitFor();
  await page.waitForTimeout(1500);
  await toMap.click();
  await arrive(page, /^#\/universe\/home$/);
  const hud = page.locator('.view-switch[data-size="hud"] button', { hasText: 'Classic site' });
  await hud.waitFor({ timeout: 120000 });
  await page.waitForTimeout(1500);
  await page.evaluate(() => { document.querySelector('.universe-page canvas').__kept = 1; });
  await hud.click();
  await arrive(page, /^#\/home$/, 120000);
  await page.waitForTimeout(5000); // (past ?park=2: let go)
  await watch(page);
  await toMap.click();
  await arrive(page, /^#\/universe\/home$/);
  const r = await result(page);
  assert.ok(r.making && r.bar, 'made again, the veil saying how far along');
  assert.equal(r.loadingSeen, false, 'and still not lifted on the loading page');
  assert.deepEqual(errors, []);
  await ctx.close();
});

await check('the switch says where it will put you, and its own key crosses both ways', async () => {
  const { ctx, page, errors, mapCode } = await visit();
  await page.goto(`${base}/#/resume`, navigation);
  const toMap = page.locator('.site-nav .view-switch button', { hasText: 'Universe' });
  await toMap.waitFor();
  // (left alone a while, the map's code is fetched: before any press)
  await until(page, () => true, 1000);
  await page.waitForTimeout(6000);
  assert.ok(mapCode.length > 0, 'the map’s code is fetched at idle on a classic page');
  await toMap.hover();
  const where = page.locator('.site-nav .view-switch [role="tooltip"]');
  await until(page, () => +getComputedStyle(document.querySelector('.site-nav .view-switch [role="tooltip"]')).opacity === 1, 5000);
  assert.equal(await where.textContent(), 'Universe · the Résumé station\\');
  await page.mouse.move(640, 500);
  await watch(page);
  await page.keyboard.press('\\');
  await arrive(page, /^#\/universe\/resume$/);
  assert.ok(partWay(await result(page)), 'the key takes the way');
  const hud = page.locator('.view-switch[data-size="hud"] button', { hasText: 'Classic site' });
  await hud.waitFor({ timeout: 120000 });
  assert.equal(await page.locator('.view-switch[data-size="hud"] [role="tooltip"]').textContent(), 'Classic · the Résumé page\\');
  await page.waitForTimeout(1500);
  await page.keyboard.press('\\');
  await arrive(page, /^#\/resume$/, 120000);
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
  assert.ok(partWay(r), 'a cut: the veil never seen part-way');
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

await check('a phone: no veil, the bigger screen’s card, and nothing of the map fetched', async () => {
  const { ctx, page, mapCode } = await visit({ device: 'phone' });
  await page.goto(`${base}/#/home`, navigation);
  await page.waitForTimeout(6000); // (past the idle a bigger screen fetches the map's code at)
  await watch(page);
  await page.locator('main a.hero-universe').click();
  await page.getByRole('dialog', { name: /needs a bigger screen/i }).waitFor();
  const r = await result(page);
  assert.equal(r.veil.length, 0, 'no veil');
  assert.equal(r.hash, '#/home');
  await page.keyboard.press('\\');
  await page.waitForTimeout(1500);
  assert.equal(await page.evaluate(() => location.hash), '#/home', 'the key does nothing on a phone');
  assert.deepEqual(mapCode, [], 'a phone fetches none of the map’s code');
  await ctx.close();
});

await browser.close();
if (failures.length) {
  console.log(`\n${failures.length} failed`);
  process.exit(1);
}
console.log('\nthe way between the two views holds');
