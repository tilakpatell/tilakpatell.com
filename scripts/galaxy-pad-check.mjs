/* global window, document */
// A browser check of a controller flying the galaxy's ship (galaxy/pad.js's
// GALAXY_PRESSES through universe/controls.js's padAxes and padPresses): one
// visitor, offline, a standard pad put in navigator.getGamepads, flying out
// of window.__galaxyDebug's state.ship in a system.
//   untouched, the pad is nothing to the ship (no input, no press)
//   the left stick up gets it going; Y the next weapon; RB names its buttons
//     on the HUD; Start opens the menu (its Help tab the controller's) and
//     shuts it; inside it RB the next tab and B shuts it; → the galaxy map; ↓ the gate home on the autopilot, and the
//     right stick takes that trip off it; with A and D on Strafe, the left
//     stick side to side slides it, its nose held; with the Throttle at Set
//     it, the left stick up nudges a speed set that its centre holds, and
//     the HUD's bar marks it
// With the dev server up (npx vite --port 5173):
//   node scripts/galaxy-pad-check.mjs [--system tatooine]
// PORT=5175 for a dev server on another port; OUT=dir for pictures.
import { chromium } from 'playwright-core';

const args = process.argv.slice(2);
const at = args.indexOf('--system');
const system = at >= 0 ? args[at + 1] : 'tatooine';
const out = process.env.OUT ?? null;
const PORT = process.env.PORT ?? '5173';
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let failed = 0;
const errors = [];
const ok = (good, what) => {
  if (!good) failed++;
  console.log(good ? 'ok  ' : 'FAIL', what);
};
try {
  const ctx = await browser.newContext({ viewport: { width: 960, height: 600 } });
  await ctx.addInitScript(() => {
    window.localStorage.setItem('tp-intro', '1');
    window.localStorage.setItem('tp-start', '"universe"');
    window.localStorage.setItem('tp-tour', '"skipped"');
    window.localStorage.setItem('tp-universe-online', JSON.stringify('off'));
    window.localStorage.setItem('tp-universe-ship', JSON.stringify('xwing'));
    window.localStorage.setItem('tp-worlds', JSON.stringify('load'));
    window.localStorage.setItem('tp-software', JSON.stringify('on'));
    window.localStorage.setItem('tp-flight-menu-tab', JSON.stringify('help'));
    window.localStorage.setItem('tp-universe-controls', JSON.stringify({ ad: 'strafe', throttle: 'set' })); // (A and D, and the left stick side to side, on Strafe: the shared step; the throttle Set it, the stick's up nudging it)
    window.sessionStorage.setItem('tp-gl-anyway', 'true');
    window.sessionStorage.setItem('tp-galaxy-intro', '1');
    const pad = { connected: true, mapping: 'standard', id: 'probe pad', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
    window.__pad = pad;
    navigator.getGamepads = () => [pad];
  });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto(`http://localhost:${PORT}/?quality=low#/galaxy/${system}`);
  await page.waitForFunction(() => window.__galaxyDebug?.state?.ship && !window.__galaxyDebug.state.jump, null, { timeout: 240000, polling: 500 });
  await page.waitForFunction(() => !document.body.innerText.includes('Tuning for this screen'), null, { timeout: 200000, polling: 1000 }).catch(() => {});
  await page.waitForTimeout(3000);
  const g = () => page.evaluate(() => ({ speed: window.__galaxyDebug.state.ship.speed, pad: window.__galaxyDebug.state.pad, auto: window.__galaxyDebug.state.auto?.id ?? null, gun: window.__galaxyDebug.arms().id }));
  const axes = (a) => page.evaluate((v) => (window.__pad.axes = v), a);
  const press = async (i) => {
    await page.evaluate((b) => (window.__pad.buttons[b] = { pressed: true, value: 1 }), i);
    await page.waitForTimeout(700);
    await page.evaluate((b) => (window.__pad.buttons[b] = { pressed: false, value: 0 }), i);
    await page.waitForTimeout(900);
  };
  const dialog = '.hud-pause.fm[role="dialog"]';
  await page.evaluate(() => {
    const s = window.__galaxyDebug.state;
    s.auto = null;
    s.ship = { ...s.ship, speed: 0 };
  });
  await page.waitForTimeout(1500);
  const rest = await g();
  ok(rest.pad === null && rest.speed === 0, `an untouched pad is nothing to the ship (pad ${rest.pad}, speed ${rest.speed})`);
  await axes([0, -1, 0, 0]);
  const going = await page.waitForFunction(() => window.__galaxyDebug.state.ship.speed > 2, null, { timeout: 60000, polling: 100 }).then(() => true, () => false);
  ok(going, 'the left stick up gets it going');
  await axes([0, 0, 0, 0]);
  const gun0 = (await g()).gun;
  await press(3);
  ok((await g()).gun !== gun0, `Y picks the next weapon (${gun0} → ${(await g()).gun})`);
  const caps = await page.evaluate(() => [...document.querySelectorAll('.fc-target kbd, .fc-jump kbd')].map((k) => k.textContent.trim()).join(' '));
  ok(/RB/.test(caps), `the HUD names the controller's buttons (${caps})`);
  if (out) await page.screenshot({ path: `${out}/galaxy-pad-hints.png` });
  await press(9);
  const opened = await page.waitForSelector(dialog, { timeout: 15000 }).then(() => true, () => false);
  const help = opened && (await page.evaluate(() => [...document.querySelectorAll('.hud-pause.fm .fm-help-side .fm-h')].map((h) => h.textContent).join('|')));
  ok(opened && /The controller/.test(help || ''), `Start opens the menu, its Help the controller's (${help})`);
  if (out) {
    await page.evaluate(() => document.querySelector('.hud-pause.fm .fm-help-side')?.scrollIntoView());
    await page.screenshot({ path: `${out}/galaxy-pad-help.png` });
  }
  await press(9);
  ok(await page.waitForSelector(dialog, { state: 'detached', timeout: 15000 }).then(() => true, () => false), 'and Start again shuts it');
  // inside the menu, the page's controller focus (games/PadNavigation.jsx): RB the next tab, B shuts it
  await press(9);
  await page.waitForSelector(dialog, { timeout: 15000 }).catch(() => {});
  const tabNow = () => page.evaluate(() => document.querySelector('.hud-pause.fm [role="tab"][aria-selected="true"]')?.textContent ?? null);
  const tab0 = await tabNow();
  await press(5);
  const tab1 = await tabNow();
  ok(tab0 && tab1 && tab0 !== tab1, `inside the menu, RB goes to the next tab (${tab0} → ${tab1})`);
  await press(1);
  ok(await page.waitForSelector(dialog, { state: 'detached', timeout: 15000 }).then(() => true, () => false), 'and B shuts it');
  await press(15);
  const map = await page.waitForSelector('.holomap[role="dialog"]', { timeout: 20000 }).then(() => true, () => false);
  ok(map, '→ opens the galaxy map');
  if (map) {
    await page.keyboard.press('m');
    await page.waitForSelector('.holomap[role="dialog"]', { state: 'detached', timeout: 20000 }).catch(() => {});
  }
  await page.waitForTimeout(800);
  await press(13);
  const home = await g();
  ok(home.auto === 'homegate', `↓ flies for the gate home (${home.auto})`);
  await axes([0, 0, 0.8, 0]);
  const off = await page.waitForFunction(() => !window.__galaxyDebug.state.auto, null, { timeout: 30000, polling: 100 }).then(() => true, () => false);
  await axes([0, 0, 0, 0]);
  ok(off, 'and the right stick takes that trip off the autopilot');
  // the shared step's strafe, here too: the left stick side to side slides it, its nose held
  const h0 = await page.evaluate(() => window.__galaxyDebug.state.ship.heading);
  await axes([1, 0, 0, 0]);
  const slid = await page.waitForFunction(() => (window.__galaxyDebug.state.ship.side ?? 0) > 1, null, { timeout: 60000, polling: 100 }).then(() => true, () => false);
  const st = await page.evaluate(() => ({ side: window.__galaxyDebug.state.ship.side, heading: window.__galaxyDebug.state.ship.heading }));
  await axes([0, 0, 0, 0]);
  ok(slid && Math.abs(st.heading - h0) < 0.01, `with A and D on Strafe, the left stick slides it sideways, nose held (${(st.side ?? 0).toFixed(2)} a second)`);
  // the Throttle at Set it: the left stick up nudges the speed set, its centre holds it, the HUD's bar marks it
  await axes([0, -1, 0, 0]);
  await page.waitForFunction(() => window.__galaxyDebug.throttleSet.set > 0.3, null, { timeout: 60000, polling: 100 });
  await axes([0, 0, 0, 0]);
  const share = await page.evaluate(() => window.__galaxyDebug.throttleSet.set);
  await page.waitForTimeout(8000);
  const sv = await page.evaluate(() => ({ speed: window.__galaxyDebug.state.ship.speed, set: window.__galaxyDebug.throttleSet.set, mark: document.querySelector('.fc-speed')?.hasAttribute('data-set') ?? false }));
  await page.waitForTimeout(3000);
  const sv2 = await page.evaluate(() => window.__galaxyDebug.state.ship.speed);
  ok(sv.set === share && sv.mark && sv.speed > 0.5 && Math.abs(sv2 / sv.speed - 1) < 0.03, `with the Throttle at Set it, the left stick nudges a speed set (${share.toFixed(2)} of the cruise) that its centre holds (${sv.speed.toFixed(2)} → ${sv2.toFixed(2)}), the HUD's bar marked`);
  ok(errors.length === 0, `no page errors (${errors.slice(0, 3).join(' | ') || 'none'})`);
} catch (e) {
  failed++;
  console.log('FAIL', e.message);
} finally {
  await browser.close();
}
process.exit(failed);
