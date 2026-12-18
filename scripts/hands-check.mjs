/* global window, document, KeyboardEvent */
// A browser check of the hands in flight (the hands' design; lib/input/):
// each map flown once by keys on a QWERTY board, once on an AZERTY layout
// and once by a controller, and on the universe map the gunner's seat. The
// keys are sent as the browser would send them from each layout (their
// place, `code`, and the letter it types, `key`), so the check needs no real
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
//   the gunner     (the universe map, its own ship's gun station as
//                  __universeDebug.gunner previews it) by keys: the arrows
//                  lay the guns, F fires, R asks for the controls, Esc and E
//                  held leave, E tapped does not; by a pad: the right stick
//                  lays them, RT fires, Y asks for the controls, Start and X
//                  held leave, X tapped does not
//
// Against a dev server already up (npx vite --port 5173), or one of its own:
//   node scripts/hands-check.mjs [--map galaxy|universe|both] [--serve]
//   (PORT=5174 for another server; --serve starts one with hot reload off,
//   as combat-ui-shots.mjs does; the map is both unless said)
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';

const PORT = Number(process.env.PORT ?? 5173);
const arg = (name) => process.argv.includes(name);
const mapArg = process.argv[process.argv.indexOf('--map') + 1];
const MAPS = arg('--map') && mapArg !== 'both' ? [mapArg] : ['galaxy', 'universe'];
const ROOT = fileURLToPath(new URL('..', import.meta.url));
const server = arg('--serve')
  ? await (await import(pathToFileURL(join(ROOT, 'node_modules/vite/dist/node/index.js')).href)).createServer({ root: ROOT, server: { host: '127.0.0.1', port: PORT, strictPort: true, hmr: false, watch: null }, logLevel: 'error' })
  : null;
if (server) await server.listen();
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let failed = 0;
let where = '';
const check = (good, what) => {
  if (!good) failed++;
  console.log(good ? 'ok  ' : 'FAIL', `${where}${what}`);
};

const DEBUG = { galaxy: '__galaxyDebug', universe: '__universeDebug' };
async function visit(map, hands = null) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
  await ctx.addInitScript((h) => {
    for (const [k, v] of Object.entries({ 'tp-intro': '1', 'tp-start': '"universe"', 'tp-tour': '"skipped"', 'tp-universe-online': '"off"', 'tp-universe-ship': '"xwing"', 'tp-worlds': '"load"', 'tp-software': '"on"', 'tp-sound': 'off', 'tp-quality': 'low' })) window.localStorage.setItem(k, v);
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
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e.message ?? e)));
  page.on('requestfailed', (r) => errors.push(`refused: ${r.url()}`));
  page.on('response', (r) => r.status() >= 400 && errors.push(`${r.status()}: ${r.url()}`));
  page.errors = errors;
  if (map === 'galaxy') {
    await page.goto(`http://127.0.0.1:${PORT}/?quality=low#/galaxy/tatooine`, { timeout: 300000 });
    await page.waitForFunction(() => window.__galaxyDebug?.state?.ship && !window.__galaxyDebug.state.jump, null, { timeout: 300000, polling: 500 });
  } else {
    // (as scripts/lib/flight-open.mjs opens it)
    await page.goto(`http://127.0.0.1:${PORT}/?quality=low#/universe`, { waitUntil: 'domcontentloaded', timeout: 180000 });
    await page.waitForFunction(() => typeof window.__universe === 'function' && window.__universe().ship && window.__universeDebug?.state?.model, null, { timeout: 600000, polling: 500 });
    await page.waitForFunction(() => window.__universeDebug.renderer.domElement.parentElement?.dataset.gl === 'on', null, { timeout: 600000, polling: 500 });
  }
  await page.waitForTimeout(3000);
  return { ctx, page };
}

// a key as a layout sends it: its place and the letter it types
const key = (page, type, code, typed) => page.evaluate(([t, c, k]) => document.body.dispatchEvent(new KeyboardEvent(t, { code: c, key: k, bubbles: true })), [type, code, typed]);
let D = DEBUG.galaxy;
const st = (page, f) => page.evaluate(`(() => { const d = window.${D}; const state = d.state; return ${f}; })()`);
const frames = (page, ms = 300) => page.waitForTimeout(ms);

async function flight(map) {
{
  const { ctx, page } = await visit(map);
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
  const { ctx, page } = await visit(map, { v: 1, fights: { flight: { boost: { toggle: true } } } });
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

}

// the gunner's seat, on the universe map: its own ship's gun station, as __universeDebug.gunner previews it
async function gunner() {
  const { ctx, page } = await visit('universe');
  const seat = () => page.evaluate(() => window.__universeDebug.gunner());
  await page.evaluate(() => window.__universeDebug.gunner(window.__universeDebug.state.kind));
  await page.waitForFunction(() => window.__universeDebug.gunner().ridden, null, { timeout: 60000, polling: 250 }).catch(() => {});
  await frames(page, 500);
  const first = await seat();
  check(first.role === 'gunner' && first.ridden, 'the gunner: the seat is taken');
  const count = async (what) => (await seat()).asked.filter((a) => a === what).length;
  // (held till the leave comes, up to 8 s: a frame's time is held short under software GL, so a hold of the seat's
  // LEAVE_HOLD takes longer than that by the wall's clock here)
  const heldTill = (n) => page.waitForFunction((k) => window.__universeDebug.gunner().asked.filter((a) => a === 'leave').length > k, n, { timeout: 8000, polling: 100 }).then(() => true, () => false);
  const turned = (a, b) => Math.abs(a.y - b.y) + Math.abs(a.p - b.p) > 0.01;
  // by keys
  let was = await seat();
  await key(page, 'keydown', 'ArrowRight', 'ArrowRight');
  await frames(page, 700);
  await key(page, 'keyup', 'ArrowRight', 'ArrowRight');
  check(turned((await seat()).aim, was.aim), 'the gunner by keys: the arrow lays the guns');
  was = await seat();
  await key(page, 'keydown', 'KeyF', 'f');
  await frames(page, 800);
  await key(page, 'keyup', 'KeyF', 'f');
  check((await seat()).shots > was.shots, 'the gunner by keys: F fires');
  let n = await count('swap');
  await key(page, 'keydown', 'KeyR', 'r');
  await key(page, 'keyup', 'KeyR', 'r');
  await frames(page, 200);
  check((await count('swap')) > n, 'the gunner by keys: R asks for the controls');
  n = await count('leave');
  await key(page, 'keydown', 'KeyE', 'e');
  await frames(page, 150);
  await key(page, 'keyup', 'KeyE', 'e');
  await frames(page, 200);
  check((await count('leave')) === n, 'the gunner by keys: E tapped does not leave');
  await key(page, 'keydown', 'KeyE', 'e');
  let t0 = Date.now();
  const eLeft = await heldTill(n);
  await key(page, 'keyup', 'KeyE', 'e');
  check(eLeft, `the gunner by keys: E held leaves (${((Date.now() - t0) / 1000).toFixed(1)} s by the wall here)`);
  // by a pad
  await page.evaluate(() => (window.__padOn = true));
  was = await seat();
  await page.evaluate(() => (window.__pad.axes[2] = 1));
  await frames(page, 700);
  await page.evaluate(() => (window.__pad.axes[2] = 0));
  check(turned((await seat()).aim, was.aim), 'the gunner by a pad: the right stick lays the guns');
  was = await seat();
  await page.evaluate(() => Object.assign(window.__pad.buttons[7], { pressed: true, value: 1 }));
  await frames(page, 800);
  await page.evaluate(() => Object.assign(window.__pad.buttons[7], { pressed: false, value: 0 }));
  check((await seat()).shots > was.shots, 'the gunner by a pad: RT fires');
  const press = async (i, ms = 200) => {
    await page.evaluate((b) => Object.assign(window.__pad.buttons[b], { pressed: true, value: 1 }), i);
    await frames(page, ms);
    await page.evaluate((b) => Object.assign(window.__pad.buttons[b], { pressed: false, value: 0 }), i);
    await frames(page, 200);
  };
  n = await count('swap');
  await press(3);
  check((await count('swap')) > n, 'the gunner by a pad: Y asks for the controls');
  n = await count('leave');
  await press(9);
  check((await count('leave')) > n, 'the gunner by a pad: Start leaves');
  n = await count('leave');
  await press(2, 150);
  check((await count('leave')) === n, 'the gunner by a pad: X tapped does not leave');
  await page.evaluate(() => Object.assign(window.__pad.buttons[2], { pressed: true, value: 1 }));
  t0 = Date.now();
  const xLeft = await heldTill(n);
  await page.evaluate(() => Object.assign(window.__pad.buttons[2], { pressed: false, value: 0 }));
  await frames(page, 200);
  check(xLeft, `the gunner by a pad: X held leaves (${((Date.now() - t0) / 1000).toFixed(1)} s by the wall here)`);
  // (last: Esc also opens the map's pause, which stops the seat's frames)
  n = await count('leave');
  await key(page, 'keydown', 'Escape', 'Escape');
  await key(page, 'keyup', 'Escape', 'Escape');
  await frames(page, 200);
  check((await count('leave')) > n, 'the gunner by keys: Esc leaves');
  if (page.errors.length) console.log('  the page said:', [...new Set(page.errors)].slice(0, 8).join(' | '));
  await ctx.close();
}

for (const map of MAPS) {
  D = DEBUG[map];
  where = `${map}: `;
  await flight(map);
  if (map === 'universe') await gunner();
}

await browser.close();
await server?.close();
console.log(failed ? `${failed} failed` : 'all ok');
process.exit(failed ? 1 : 0);
