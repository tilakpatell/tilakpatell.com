/* global window, document, KeyboardEvent */
// A browser check of the hands in flight (the hands' design; lib/input/):
// the galaxy flown once by keys on a QWERTY board, once on an AZERTY layout
// and once by a controller, against a dev server already up. The keys are
// sent as the browser would send them from each layout (their place,
// `code`, and the letter it types, `key`), so the check needs no real
// keyboard of that layout; the controller is a standard pad the page reads
// in place of navigator.getGamepads.
//
//   by keys        W held is the throttle; Space held the boost, let go none
//   on AZERTY      the key at W's place (typing z) is the throttle; the key
//                  at Z's place (typing w) is not
//   a toggle       with the boost kept as a toggle (tp-hands), one tap of
//                  Space holds it on, the next lets it go
//   by a pad       A is the boost; the right stick turns the nose, inside
//                  the dead zone nothing; RT fires
//
// With the dev server up (npx vite --port 5173):
//   node scripts/hands-check.mjs   (PORT=5174 for another server)
import { chromium } from 'playwright-core';

const PORT = process.env.PORT ?? '5173';
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let failed = 0;
const check = (good, what) => {
  if (!good) failed++;
  console.log(good ? 'ok  ' : 'FAIL', what);
};

async function visit(hands = null) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
  await ctx.addInitScript((h) => {
    for (const [k, v] of Object.entries({ 'tp-intro': '1', 'tp-start': '"universe"', 'tp-tour': '"skipped"', 'tp-universe-online': '"off"', 'tp-universe-ship': '"xwing"', 'tp-worlds': '"load"', 'tp-software': '"on"' })) window.localStorage.setItem(k, v);
    if (h) window.localStorage.setItem('tp-hands', JSON.stringify(h));
    window.sessionStorage.setItem('tp-gl-anyway', 'true');
    window.sessionStorage.setItem('tp-galaxy-intro', '1');
    // a standard pad the test moves (window.__pad), read in place of the browser's
    const buttons = Array.from({ length: 17 }, () => ({ pressed: false, value: 0, touched: false }));
    window.__pad = { id: 'Xbox Wireless Controller (STANDARD GAMEPAD)', index: 0, connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons, timestamp: 0 };
    window.__padOn = false;
    navigator.getGamepads = () => [window.__padOn ? window.__pad : null];
  }, hands);
  const page = await ctx.newPage();
  await page.goto(`http://localhost:${PORT}/?quality=low#/galaxy/tatooine`, { timeout: 300000 });
  await page.waitForFunction(() => window.__galaxyDebug?.state?.ship && !window.__galaxyDebug.state.jump, null, { timeout: 300000, polling: 500 });
  await page.waitForTimeout(3000);
  return { ctx, page };
}

// a key as a layout sends it: its place and the letter it types
const key = (page, type, code, typed) => page.evaluate(([t, c, k]) => document.body.dispatchEvent(new KeyboardEvent(t, { code: c, key: k, bubbles: true })), [type, code, typed]);
const st = (page, f) => page.evaluate(`(() => { const state = window.__galaxyDebug.state; return ${f}; })()`);
const frames = (page, ms = 300) => page.waitForTimeout(ms);

{
  const { ctx, page } = await visit();
  await key(page, 'keydown', 'KeyW', 'w');
  await frames(page);
  check(await st(page, 'state.keys.up'), 'by keys: W held is the throttle');
  await key(page, 'keyup', 'KeyW', 'w');
  await key(page, 'keydown', 'Space', ' ');
  await frames(page);
  check(await st(page, 'state.boostOn'), 'by keys: Space held is the boost');
  await key(page, 'keyup', 'Space', ' ');
  await frames(page);
  check(!(await st(page, 'state.boostOn')), 'by keys: Space let go, no boost');

  await key(page, 'keydown', 'KeyW', 'z');
  await frames(page);
  check(await st(page, 'state.keys.up'), 'on AZERTY: the key at W’s place, typing z, is the throttle');
  await key(page, 'keyup', 'KeyW', 'z');
  await key(page, 'keydown', 'KeyZ', 'w');
  await frames(page);
  check(!(await st(page, 'state.keys.up')), 'on AZERTY: the key at Z’s place, typing w, is not');
  await key(page, 'keyup', 'KeyZ', 'w');

  await page.evaluate(() => (window.__padOn = true));
  await page.evaluate(() => Object.assign(window.__pad.buttons[0], { pressed: true, value: 1 }));
  await frames(page, 500);
  check(await st(page, 'state.boostOn'), 'by a pad: A is the boost');
  await page.evaluate(() => Object.assign(window.__pad.buttons[0], { pressed: false, value: 0 }));
  await page.evaluate(() => (window.__pad.axes[2] = 0.1));
  await frames(page);
  check((await st(page, 'state.pad?.turn ?? 0')) === 0, 'by a pad: the right stick inside the dead zone turns nothing');
  await page.evaluate(() => (window.__pad.axes[2] = 1));
  await frames(page);
  check((await st(page, 'state.pad?.turn ?? 0')) > 0.9, 'by a pad: the right stick pushed turns the nose');
  await page.evaluate(() => {
    window.__pad.axes[2] = 0;
    Object.assign(window.__pad.buttons[7], { pressed: true, value: 1 });
  });
  await frames(page);
  check(await st(page, 'state.pad?.fire'), 'by a pad: RT fires');
  await ctx.close();
}

{
  const { ctx, page } = await visit({ v: 1, fights: { flight: { boost: { toggle: true } } } });
  await key(page, 'keydown', 'Space', ' ');
  await frames(page, 150);
  await key(page, 'keyup', 'Space', ' ');
  await frames(page);
  check(await st(page, 'state.boostOn'), 'a toggle: one tap of Space holds the boost on');
  await key(page, 'keydown', 'Space', ' ');
  await frames(page, 150);
  await key(page, 'keyup', 'Space', ' ');
  await frames(page);
  check(!(await st(page, 'state.boostOn')), 'a toggle: the next lets it go');
  await ctx.close();
}

await browser.close();
console.log(failed ? `${failed} failed` : 'all ok');
process.exit(failed ? 1 : 0);
