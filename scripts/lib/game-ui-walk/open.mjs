/* global window */
// How the walk opens a page, and the hands it holds (scripts/game-ui-walk.mjs). The saves are the checks' own (the
// launch skipped, the tour skipped, offline, the world gate never asking, software GL let through), so the page is
// the one a returning visitor sees. Each hand is its own browser context: keys and a mouse at 1920 × 1080; a
// standard pad put in navigator.getGamepads (as scripts/menu-pad-check.mjs puts one), its `id` an Xbox pad's or a
// DualSense's, so pad.js's padFamily reads the family; touch at a supported tablet's size (touch events, a coarse
// pointer), never a phone.
//
//   HANDS: { keys, xbox, dualsense, touch }   what each hand is
//   SIZES: { desk, tabletWide, tabletTall }
//   openPage(browser, { hand, size, route, store }) → { page, ctx, errors }
//   pressPad(page, button, seen, arg, most) → presses it took to be heard (0: never), held until `seen(arg)` holds
//   stick(page, axes, ms)                     → the sticks held at `axes` [lx, ly, rx, ry] for `ms`, then let go
import { chromium } from 'playwright-core';

export const ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl', '--js-flags=--max-old-space-size=4096'];
export const launch = () => chromium.launch({ executablePath: process.env.CHROMIUM ?? process.env.CHROME ?? '/opt/pw-browsers/chromium', args: ARGS });

export const SIZES = {
  desk: { width: 1920, height: 1080 },
  tabletWide: { width: 1180, height: 820 },
  tabletTall: { width: 820, height: 1180 },
};
export const HANDS = {
  keys: { name: 'keys', pad: null, touch: false },
  xbox: { name: 'xbox', pad: 'Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)', touch: false },
  dualsense: { name: 'dualsense', pad: 'DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)', touch: false },
  touch: { name: 'touch', pad: null, touch: true },
};
export const BTN = { a: 0, b: 1, x: 2, y: 3, lb: 4, rb: 5, lt: 6, rt: 7, view: 8, start: 9, l3: 10, r3: 11, up: 12, down: 13, left: 14, right: 15 };

export const SAVES = { 'tp-intro': '1', 'tp-start': '"universe"', 'tp-tour': '"skipped"', 'tp-universe-online': '"off"', 'tp-universe-ship': '"falcon"', 'tp-worlds': '"load"', 'tp-software': '"on"', 'tp-sound': 'off', 'tp-quality': 'low' };

export async function openPage(browser, { hand, size, route = '#/universe', store = {}, session = {}, init = null, port = process.env.PORT ?? '5173' }) {
  const h = HANDS[hand];
  const viewport = SIZES[size] ?? size;
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 1, ...(h.touch ? { hasTouch: true, isMobile: true } : {}) });
  await ctx.addInitScript(({ saves, kept, padId }) => {
    for (const [k, v] of Object.entries(saves)) window.localStorage.setItem(k, v);
    for (const [k, v] of Object.entries(kept)) window.sessionStorage.setItem(k, v);
    window.sessionStorage.setItem('tp-gl-anyway', 'true');
    window.__tpKeepFrames = true;
    if (padId) {
      const pad = { connected: true, mapping: 'standard', id: padId, index: 0, timestamp: 0, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })) };
      window.__pad = pad;
      navigator.getGamepads = () => [pad];
    }
  }, { saves: { ...SAVES, ...store }, kept: session, padId: h.pad });
  if (init) await ctx.addInitScript(init);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e.message ?? e).slice(0, 200)));
  await page.goto(`http://localhost:${port}/?quality=low${route}`, { waitUntil: 'domcontentloaded', timeout: 180000 });
  if (h.pad) await page.evaluate(() => window.dispatchEvent(new Event('gamepadconnected'))).catch(() => {});
  return { page, ctx, errors };
}

// a press held till the page shows it was heard, as menu-pad-check.mjs's pressTill: software GL's long frames can
// fall across a short press between the page's polls, so a press not heard is made once more, and the count says so
export async function pressPad(page, button, seen = null, arg = null, most = 2500) {
  for (let tries = 1; tries <= 2; tries++) {
    await page.evaluate((b) => {
      window.__pad.buttons[b] = { pressed: true, touched: true, value: 1 };
      window.__pad.timestamp++;
    }, button);
    const heard = seen ? await page.waitForFunction(seen, arg, { timeout: most, polling: 50 }).then(() => true, () => false) : (await page.waitForTimeout(300), true);
    await page.evaluate((b) => {
      window.__pad.buttons[b] = { pressed: false, touched: false, value: 0 };
      window.__pad.timestamp++;
    }, button);
    await page.waitForTimeout(220);
    if (heard) return tries;
  }
  return 0;
}

export async function stick(page, axes, ms = 600) {
  await page.evaluate((a) => (window.__pad.axes = a), axes);
  await page.waitForTimeout(ms);
  await page.evaluate(() => (window.__pad.axes = [0, 0, 0, 0]));
  await page.waitForTimeout(200);
}
