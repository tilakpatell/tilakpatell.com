/* global window, document, getComputedStyle */
// A browser check of a controller inside the flight menu (games/PadNavigation.jsx,
// the page's controller focus, which takes the pad while a dialog is up): one
// visitor at a desktop's size and at a tablet's (touch: 1180 × 820 and
// 1024 × 768 on its side, 744 × 1133 upright), offline, docked at home so its exchange's order is known, a
// standard pad put in navigator.getGamepads.
//   Start opens the menu; RB and LB change its tab (round the ends)
//   on Cargo, the D-pad walks down past the fold to the order's Take, in view,
//     and A takes it: a delivery now
//   on the Ship tab, the D-pad and A open the Hangar's Crew page; B backs out
//     to the overview, and B again shuts the menu (the flight's own poll no
//     longer shuts it under the page's way back)
//   on Settings, the D-pad lands on a slider and right (or left, at its top) turns it a step
//   keys still work after: Escape shuts it, and no page errors
// Pictures of the focus ring on a tab, a chip and a slider at each size (OUT).
// And on a Classic page, a column beside a grid (the projects page's foot,
//   1440 × 900): right from the end of the grid's row reaches the column, and
//   left comes back into the grid
// With the dev server up (npx vite --port 5173):
//   node scripts/menu-pad-check.mjs   (ONLY=classic,desktop,tablet,tablet-1024,tablet-portrait: some of it)
// PORT=5175 for a dev server on another port; OUT=dir for the pictures.
import { chromium } from 'playwright-core';

const out = process.env.OUT ?? null;
const PORT = process.env.PORT ?? '5173';
const URL = `http://localhost:${PORT}/?quality=low#/universe`;
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let failed = 0;
const ok = (good, what) => {
  if (!good) failed++;
  console.log(good ? 'ok  ' : 'FAIL', what);
};
const BTN = { a: 0, b: 1, lb: 4, rb: 5, start: 9, up: 12, down: 13, left: 14, right: 15 };

async function visitor(name, viewport, touch) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 1, hasTouch: touch, isMobile: touch });
  await ctx.addInitScript(() => {
    for (const [k, v] of Object.entries({ 'tp-intro': '1', 'tp-start': '"universe"', 'tp-tour': '"skipped"', 'tp-universe-online': '"off"', 'tp-universe-ship': '"rv"', 'tp-worlds': '"load"', 'tp-software': '"on"', 'tp-flight-menu-tab': '"ship"' })) window.localStorage.setItem(k, v);
    window.sessionStorage.setItem('tp-gl-anyway', 'true');
    // (the clock a whole number of hours on, `__hourShift`: a station has this hour's order half the hours, contracts.js's ORDER.chance)
    const now = Date.now.bind(Date);
    Date.now = () => now() + (window.__hourShift || 0) * 3600000;
    const pad = { connected: true, mapping: 'standard', id: 'probe pad', index: 0, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
    window.__pad = pad;
    navigator.getGamepads = () => [pad];
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  // (a resource the network refused for its rate, the site's GitHub feed in a container, is the network's, not the page's)
  page.on('console', (m) => m.type() === 'error' && !/status of 403 \(rate limit exceeded\)/.test(m.text()) && errors.push(m.text()));
  await page.goto(URL);
  await page.waitForFunction(() => window.__universeDebug?.state?.ship && !window.__universeDebug.state.jump, null, { timeout: 300000, polling: 500 });
  await page.waitForTimeout(3000);
  return { name, page, ctx, errors };
}

// a press held till the page shows it was heard (`seen`), at most `most` ms: software GL's long frames can fall
// across a short press between the page's polls
const pressTill = async (page, button, seen, arg = null, most = 2500) => {
  let heard = false;
  // (once more if it wasn't heard: a press can fall wholly inside one long frame of software GL)
  for (let tries = 0; tries < 2 && !heard; tries++) {
    await page.evaluate((b) => (window.__pad.buttons[b] = { pressed: true, value: 1 }), button);
    heard = await page.waitForFunction(seen, arg, { timeout: most, polling: 50 }).then(() => true, () => false);
    await page.evaluate((b) => (window.__pad.buttons[b] = { pressed: false, value: 0 }), button);
    await page.waitForTimeout(250);
  }
  return heard;
};
const state = (page) =>
  page.evaluate(() => {
    const el = document.activeElement;
    const body = document.querySelector('.hud-pause-body');
    const r = el?.getBoundingClientRect();
    const b = body?.getBoundingClientRect();
    return {
      open: Boolean(document.querySelector('.hud-pause[role="dialog"]')),
      tab: document.querySelector('.hud-pause [role="tab"][aria-selected="true"]')?.textContent?.replace(/^\d\s*\S{2}/, '').trim() ?? null,
      focus: (el?.textContent || el?.getAttribute('aria-label') || el?.tagName || '').trim().slice(0, 40),
      cls: el?.className?.toString?.() ?? '',
      kind: el?.matches?.('input[type="range"]') ? 'range' : el?.getAttribute?.('role') === 'tab' ? 'tab' : 'button',
      inView: Boolean(r && b && r.top >= b.top - 1 && r.bottom <= b.bottom + 1),
      ring: 'padNavigation' in document.documentElement.dataset && getComputedStyle(el).outlineStyle !== 'none',
      page: document.querySelector('.fm-pages-strip [aria-selected="true"]')?.textContent?.trim() ?? null,
    };
  });
const tabIs = (n) => document.querySelector('.hud-pause [role="tab"][aria-selected="true"]')?.textContent?.includes(n) ?? false;
// The D-pad pressed toward the first control `sel` matches inside the menu, at most `most` presses, until it has
// focus: down while focus is above its row, up while below it, left or right along it. Steered each press, since a
// press held till heard can outlast the walker's repeat on a slow frame and go one too far.
// → { got, path, disabled }: whether it got there, the path walked, and whether it ever stood on a disabled control
async function walkTo(page, sel, most = 60) {
  const path = [];
  let disabled = false;
  for (let i = 0; i < most; i++) {
    const way = await page.evaluate((q) => {
      const t = document.querySelector(q);
      const el = document.activeElement;
      if (!t) return 'none';
      if (el === t || t.contains(el)) return 'there';
      const a = el?.getBoundingClientRect();
      const b = t.getBoundingClientRect();
      if (!a || !document.querySelector('.hud-pause')?.contains(el)) return 'down';
      const ay = a.top + a.height / 2;
      if (ay < b.top) return 'down';
      if (ay > b.bottom) return 'up';
      return a.left + a.width / 2 < b.left + b.width / 2 ? 'right' : 'left';
    }, sel);
    if (way === 'there') return { got: true, path, disabled };
    if (way === 'none') return { got: false, path, disabled };
    const was = await page.evaluate(() => (document.activeElement?.textContent || '').trim().slice(0, 40));
    await pressTill(page, BTN[way], focusMoved, was, 1500);
    path.push(`${way}:${(await page.evaluate(() => (document.activeElement?.textContent || '').trim().slice(0, 14)))}`);
    if (await page.evaluate(() => Boolean(document.activeElement?.disabled))) disabled = true;
  }
  return { got: false, path, disabled };
}
const focusMoved = (w) => (document.activeElement?.textContent || '').trim().slice(0, 40) !== w;

async function run(v) {
  const { name, page } = v;
  const shot = async (what) => out && (await page.screenshot({ path: `${out}/menu-pad-${name}-${what}.png` }));
  // docked at home: its exchange is a station you know, so the Cargo tab has its order
  await page.evaluate(() => window.__universeDebug.travel('home'));
  await page.waitForFunction(() => window.__universeDebug.state.at === 'home', null, { timeout: 300000, polling: 500 });
  await page.waitForTimeout(1500);
  // (an hour when home's exchange has an order: looked for with the keys, before the pad's walk)
  let orders = 0;
  for (let h = 0; h < 12 && !orders; h++) {
    await page.keyboard.press('i');
    await page.waitForTimeout(1200);
    orders = await page.evaluate(() => document.querySelectorAll('.fm-order-take').length);
    // (shut on the Ship tab, which it opens on next: the pad's walk starts there)
    await page.keyboard.press('1');
    await page.waitForTimeout(600);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(800);
    if (!orders) await page.evaluate(() => (window.__hourShift = (window.__hourShift || 0) + 1));
  }
  console.log(`--   ${name}: an order at home ${orders ? 'found' : 'not found'} (${await page.evaluate(() => window.__hourShift || 0)} h on)`);
  // Start opens the menu; RB and LB change tab, round the ends
  ok(await pressTill(page, BTN.start, () => Boolean(document.querySelector('.hud-pause[role="dialog"]')), null, 8000), `${name}: Start opens the menu`);
  ok(await pressTill(page, BTN.rb, tabIs, 'Cargo'), `${name}: RB goes to the next tab (${(await state(page)).tab})`);
  await shot('tab');
  ok((await state(page)).ring, `${name}: the focus ring is on the tab`);
  ok(await pressTill(page, BTN.lb, tabIs, 'Ship'), `${name}: LB goes back a tab`);
  ok(await pressTill(page, BTN.lb, tabIs, 'Site'), `${name}: LB from the first goes round to the last (${(await state(page)).tab})`);
  ok(await pressTill(page, BTN.rb, tabIs, 'Ship'), `${name}: RB from the last goes round to the first`);
  for (let i = 0; i < 8 && (await state(page)).tab !== 'Cargo'; i++) await pressTill(page, BTN.rb, (t) => document.querySelector('.hud-pause [role="tab"][aria-selected="true"]')?.textContent !== t, await page.evaluate(() => document.querySelector('.hud-pause [role="tab"][aria-selected="true"]')?.textContent));
  await page.waitForSelector('.hud-pause .fm-order-take', { timeout: 15000 }).catch(() => {});
  // on Cargo, down past the fold to the order's Take, scrolled into view; A takes it
  const toTake = await walkTo(page, '.hud-pause .fm-order-take', 80);
  let s = await state(page);
  if (!toTake.got) console.log(`--   ${name}: the walk to Take: ${toTake.path.join(' › ')}`);
  ok(/fm-order-take/.test(s.cls) && s.inView, `${name}: the D-pad walks down the Cargo tab to an order’s Take, in view (${s.focus}, in view: ${s.inView})`);
  await shot('chip');
  const jobs = await page.evaluate(() => window.__universeDebug.market().jobs().length);
  await pressTill(page, BTN.a, (n) => window.__universeDebug.market().jobs().length > n, jobs);
  ok((await page.evaluate(() => window.__universeDebug.market().jobs().length)) > jobs, `${name}: A takes the order: a delivery now`);
  // on the Ship tab, a Hangar page: B backs out to the overview, then shuts the menu
  await pressTill(page, BTN.lb, tabIs, 'Ship');
  await walkTo(page, '.hud-pause .fm-pages-strip [role="tab"]:nth-child(2)', 20); // (the Hangar's first page, beside the Overview)
  const crewAt = (await state(page)).focus;
  await pressTill(page, BTN.a, () => (document.querySelector('.fm-pages-strip [aria-selected="true"]')?.textContent?.trim() ?? 'Overview') !== 'Overview');
  s = await state(page);
  ok(Boolean(s.page) && s.page !== 'Overview', `${name}: the D-pad and A open a Hangar page (${crewAt} pressed: ${s.page})`);
  await pressTill(page, BTN.b, () => document.querySelector('.fm-pages-strip [aria-selected="true"]')?.textContent?.trim() === 'Overview');
  s = await state(page);
  ok(s.open && s.page === 'Overview', `${name}: B backs out of the Hangar page to the overview, the menu still open (${s.page}, open: ${s.open})`);
  // on Settings, a slider: right turns it a step
  for (let i = 0; i < 8 && (await state(page)).tab !== 'Settings'; i++) await pressTill(page, BTN.lb, (t) => document.querySelector('.hud-pause [role="tab"][aria-selected="true"]')?.textContent !== t, await page.evaluate(() => document.querySelector('.hud-pause [role="tab"][aria-selected="true"]')?.textContent));
  // (the Settings tab is loaded the first time it's opened: its sliders there before the walk)
  await page.waitForSelector('.hud-pause-body input[type="range"]', { timeout: 15000 }).catch(() => {});
  const toSlider = await walkTo(page, '.hud-pause-body input[type="range"]', 60);
  s = await state(page);
  if (s.kind !== 'range') console.log(`--   ${name}: the walk down Settings: ${toSlider.path.join(' › ')}`);
  const was = await page.evaluate(() => document.activeElement?.value ?? null);
  // (right a step, or left where it's at its top already: Flight assist comes all the way on)
  if (!(await pressTill(page, BTN.right, (w) => document.activeElement?.value !== w, was))) await pressTill(page, BTN.left, (w) => document.activeElement?.value !== w, was);
  const now = await page.evaluate(() => document.activeElement?.value ?? null);
  s = await state(page);
  ok(s.kind === 'range' && now !== was && s.inView, `${name}: the D-pad lands on a slider, and left or right turns it a step (${was} → ${now}), in view`);
  await shot('slider');
  // B shuts the menu (no way back on Settings); keys after: Escape opens nothing, the menu shut stays shut
  ok(await pressTill(page, BTN.b, () => !document.querySelector('.hud-pause[role="dialog"]')), `${name}: B shuts the menu`);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(600);
  const opened = await page.evaluate(() => Boolean(document.querySelector('.hud-pause[role="dialog"]')));
  if (opened) await page.keyboard.press('Escape');
  await page.waitForTimeout(400);
  ok(!(await page.evaluate(() => Boolean(document.querySelector('.hud-pause[role="dialog"]')))), `${name}: the keys still work after: Escape opens and shuts it`);
  ok(v.errors.length === 0, `${name}: no page errors (${v.errors.slice(0, 3).join(' | ') || 'none'})`);
}

// A Classic page with a column beside a grid (the projects page's foot: its links in a grid, and Email, GitHub
// and LinkedIn in a column to its right, a little lower): the page's own controller focus, which the nearest
// control serves too. Right from the end of the grid's row reaches the column beside it (the cone before going
// round the row), and left comes back into the grid
async function classic() {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  await ctx.addInitScript(() => {
    window.localStorage.setItem('tp-intro', '1');
    window.localStorage.setItem('tp-start', '"classic"');
    window.localStorage.setItem('tp-tour', '"skipped"');
    const pad = { connected: true, mapping: 'standard', id: 'probe pad', index: 0, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
    window.__pad = pad;
    navigator.getGamepads = () => [pad];
  });
  const page = await ctx.newPage();
  await page.goto(`http://localhost:${PORT}/#/projects`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(5000);
  const at = () => page.evaluate(() => {
    const r = document.activeElement?.getBoundingClientRect();
    return r ? { left: Math.round(r.left), right: Math.round(r.right), text: (document.activeElement.textContent || document.activeElement.getAttribute('aria-label') || '').trim().slice(0, 24) } : null;
  });
  // (the foot's grid: its Résumé, the end of its middle row; the grid's right edge)
  const grid = await page.evaluate(() => {
    const foot = [...document.querySelectorAll('footer a[href], footer button')].filter((e) => e.getClientRects().length);
    const end = foot.find((e) => e.textContent.trim() === 'Résumé');
    const row = foot.filter((e) => Math.abs(e.getBoundingClientRect().top - end.getBoundingClientRect().top) < 8);
    end.scrollIntoView({ block: 'center' });
    end.focus();
    return { right: Math.round(Math.max(...row.map((e) => e.getBoundingClientRect().right))), n: row.length };
  });
  const from = await at();
  await pressTill(page, BTN.right, (t) => (document.activeElement?.textContent || document.activeElement?.getAttribute('aria-label') || '').trim().slice(0, 24) !== t, from.text);
  const over = await at();
  await pressTill(page, BTN.left, (t) => (document.activeElement?.textContent || document.activeElement?.getAttribute('aria-label') || '').trim().slice(0, 24) !== t, over.text);
  const back = await at();
  ok(grid.n >= 2 && over.left >= grid.right - 1 && back.right <= grid.right + 1, `classic: on the projects page’s foot, right from the end of its grid’s row (${from.text}, the row to x ${grid.right}) reaches the column beside it (${over.text} at x ${over.left}), and left comes back into the grid (${back.text})`);
  await ctx.close();
}

try {
  try {
    if (!process.env.ONLY || process.env.ONLY.split(',').includes('classic')) await classic();
  } catch (e) {
    failed++;
    console.log('FAIL classic', e.message);
  }
  for (const [name, viewport, touch] of [
    ['desktop', { width: 960, height: 600 }, false],
    ['tablet', { width: 1180, height: 820 }, true],
    ['tablet-1024', { width: 1024, height: 768 }, true],
    ['tablet-portrait', { width: 744, height: 1133 }, true],
  ]) {
    if (process.env.ONLY && !process.env.ONLY.split(',').includes(name)) continue; // (ONLY=desktop,tablet-portrait: those sizes alone)
    const v = await visitor(name, viewport, touch);
    try {
      await run(v);
    } catch (e) {
      failed++;
      console.log('FAIL', name, e.message);
    }
    await v.ctx.close();
  }
} finally {
  await browser.close();
}
process.exit(failed);
