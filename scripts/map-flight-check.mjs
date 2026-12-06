/* global window, document, requestAnimationFrame */
// A browser check of flying the ship on the universe map (lane F1:
// universe/handling.js, controls.js's padAxes): one visitor, offline, flying
// out of window.__universeDebug's state.ship.
//   a controller (a standard pad put in navigator.getGamepads): the left
//     stick up gets it going, the right stick swings the nose, and let go
//     the nose stops within a few degrees
//   the Flight assist turned off: a turn leaves it sliding across its nose
//   the Flight assist as it comes: no slide
//   its other buttons: Y the next weapon, the HUD naming LB and RB, Start
//     the menu opened and shut, → the nav map on an autopilot trip, a stick
//     taking a trip off the autopilot, the menu's chip saying Start
//   A and D set to Strafe: the left stick slides it sideways, its nose held
//   into a station slantwise, the throttle held: it meets it, and glances
//     off it rather than sticking to it
// With the dev server up (npx vite --port 5173):
//   node scripts/map-flight-check.mjs
// PORT=5175 for a dev server on another port; OUT=dir for a screenshot.
import { chromium } from 'playwright-core';

const out = process.env.OUT ?? null;
const PORT = process.env.PORT ?? '5173';
const URL = `http://localhost:${PORT}/?quality=low#/universe`;
const VIEW = { width: 960, height: 600 };
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const errors = [];
let failed = 0;
const ok = (good, what) => {
  if (!good) failed++;
  console.log(good ? 'ok  ' : 'FAIL', what);
};
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const deg = (r) => (r * 180) / Math.PI;

async function visitor(controls) {
  const ctx = await browser.newContext({ viewport: VIEW });
  await ctx.addInitScript((c) => {
    window.localStorage.setItem('tp-intro', '1');
    window.localStorage.setItem('tp-start', '"universe"');
    window.localStorage.setItem('tp-tour', '"skipped"');
    window.localStorage.setItem('tp-universe-online', JSON.stringify('off'));
    window.localStorage.setItem('tp-universe-ship', JSON.stringify('xwing'));
    window.localStorage.setItem('tp-universe-controls', JSON.stringify(c));
    window.localStorage.setItem('tp-flight-menu-tab', JSON.stringify('help')); // (the menu opens on its Help tab)
    window.localStorage.setItem('tp-worlds', JSON.stringify('load'));
    window.localStorage.setItem('tp-software', JSON.stringify('on'));
    window.sessionStorage.setItem('tp-gl-anyway', 'true');
    // a standard pad, its sticks and buttons set from the page by window.__pad
    const pad = { connected: true, mapping: 'standard', id: 'probe pad', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
    window.__pad = pad;
    navigator.getGamepads = () => [pad];
  }, controls);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto(URL);
  await page.waitForFunction(() => window.__universeDebug?.state?.ship && !window.__universeDebug.state.jump, null, { timeout: 240000, polling: 500 });
  await page.waitForTimeout(3000);
  // (the hand's: no trip, no lock, at rest and level)
  await page.evaluate(() => {
    const g = window.__universeDebug;
    g.state.auto = g.state.pending = null;
    g.state.lock = null;
    g.state.ship = { ...g.state.ship, speed: 0, pitch: 0, bank: 0, rate: 0, tipRate: 0, rollRate: 0, slip: [0, 0, 0] };
  });
  return page;
}
const ship = (page) => page.evaluate(() => ({ ...window.__universeDebug.state.ship }));
const axes = (page, a) => page.evaluate((v) => (window.__pad.axes = v), a);
// wait for the ship to have flown `secs` of its own time (software GL draws a few frames a second)
const flown = async (page, test, timeout = 60000) => page.waitForFunction(test, null, { timeout, polling: 100 });

try {
  const page = await visitor({});
  // the left stick up: it gets going
  await axes(page, [0, -1, 0, 0]);
  await flown(page, () => window.__universeDebug.state.ship.speed > 2.5);
  ok(true, `the left stick up gets it going (${(await ship(page)).speed.toFixed(2)})`);
  // the right stick over: the nose swings round; let go, it stops
  const a = await ship(page);
  await axes(page, [0, -1, 1, 0]);
  await flown(page, () => Math.abs(window.__universeDebug.state.ship.rate) > 1.5);
  const b = await ship(page);
  ok(b.rate < -1.5, `the right stick swings the nose right (rate ${b.rate.toFixed(2)})`);
  await axes(page, [0, -1, 0, 0]);
  const let0 = await ship(page);
  await flown(page, () => Math.abs(window.__universeDebug.state.ship.rate) < 0.001);
  const c = await ship(page);
  const past = deg(Math.abs(wrap(c.heading - let0.heading)));
  console.log(`swung ${deg(Math.abs(wrap(b.heading - a.heading))).toFixed(1)}°, ${past.toFixed(1)}° on after the stick was let go (read a frame after, at software GL's frame)`);
  ok(past < 25, 'and stops soon after it’s let go');
  ok((c.slip ?? [0, 0, 0]).every((v) => v === 0), 'with the assist, no slide');
  if (out) await page.screenshot({ path: `${out}/pad.png` });

  // its other buttons, each on its press (controls.js's PAD_PRESSES): Y the next weapon, RB the next
  // target's word on the HUD, Start the menu opened and shut, a stick taking a trip off the autopilot
  const press = async (pg, i) => {
    await pg.evaluate((b) => ((window.__pad.buttons[b] = { pressed: true, value: 1 }), 0), i);
    await pg.waitForTimeout(700);
    await pg.evaluate((b) => ((window.__pad.buttons[b] = { pressed: false, value: 0 }), 0), i);
    await pg.waitForTimeout(700);
  };
  await axes(page, [0, 0, 0, 0]);
  const gun0 = await page.evaluate(() => window.__universeDebug.arms().id);
  await press(page, 3);
  const gun1 = await page.evaluate(() => window.__universeDebug.arms().id);
  ok(gun1 !== gun0, `Y picks the next weapon (${gun0} → ${gun1})`);
  const caps = await page.evaluate(() => [...document.querySelectorAll('.fc-target kbd')].map((k) => k.textContent.trim()).join(' '));
  ok(/RB/.test(caps) && /LB/.test(caps), `the HUD names the controller's buttons for the targets (${caps})`);
  if (out) await page.screenshot({ path: `${out}/pad-hints.png` });
  await press(page, 9);
  const opened = await page.waitForSelector('.hud-pause.fm[role="dialog"]', { timeout: 15000 }).then(() => true, () => false);
  ok(opened, 'Start opens the menu');
  const help = opened && (await page.evaluate(() => [...document.querySelectorAll('.hud-pause.fm .fm-help-side .fm-h')].map((h) => h.textContent).join('|')));
  console.log('help headings:', help);
  ok(/The controller/.test(help || ''), 'its Help tab names the controller’s buttons');
  await page.evaluate(() => document.querySelector('.hud-pause.fm .fm-help-side')?.scrollIntoView());
  if (out) await page.screenshot({ path: `${out}/pad-help.png` });
  await press(page, 9);
  const shut = await page.waitForSelector('.hud-pause.fm[role="dialog"]', { state: 'detached', timeout: 15000 }).then(() => true, () => false);
  ok(shut, 'and Start again shuts it');
  const trip = await page.evaluate(() => {
    const g = window.__universeDebug;
    g.travel('projects', 'cruise');
    return { auto: g.state.auto?.id ?? null, pending: g.state.pending?.id ?? null, jump: g.state.jump?.phase ?? null };
  });
  console.log('the trip:', JSON.stringify(trip));
  await page.waitForTimeout(1500);
  // (on the trip, the pad's presses are heard too: → the nav map, over the trip)
  await press(page, 15);
  const chart = await page.waitForSelector('.hud-pause.fm[role="dialog"]', { timeout: 15000 }).then(() => true, () => false);
  ok(chart, '→ opens the nav map on an autopilot trip');
  await press(page, 9);
  await page.waitForSelector('.hud-pause.fm[role="dialog"]', { state: 'detached', timeout: 15000 }).catch(() => {});
  const still = await page.evaluate(() => window.__universeDebug.state.auto?.id ?? null);
  console.log('the trip after the map:', still);
  await axes(page, [0, 0, 0.8, 0]);
  const off = await flown(page, () => !window.__universeDebug.state.auto, 30000).then(() => true, () => false);
  await axes(page, [0, 0, 0, 0]);
  ok(Boolean(trip.auto) && off, 'a stick takes a trip off the autopilot');
  const chipKey = await page.evaluate(() => document.querySelector('.hud-pause-chip-key')?.textContent.trim());
  ok(chipKey === 'Start', `the menu's chip says Start with the pad flying (${chipKey})`);
  await page.context().close();

  // the assist off: a turn slides
  const drift = await visitor({ flightAssist: 0 });
  await axes(drift, [0, -1, 0, 0]);
  await flown(drift, () => window.__universeDebug.state.ship.speed > 2.5);
  await axes(drift, [0, -1, 1, 0]);
  await flown(drift, () => Math.hypot(...(window.__universeDebug.state.ship.slip ?? [0, 0, 0])) > 1);
  const d = await ship(drift);
  ok(Math.hypot(...d.slip) > 1, `with the assist off a turn slides across the nose (${Math.hypot(...d.slip).toFixed(2)} a second)`);
  if (out) await drift.screenshot({ path: `${out}/drift.png` });
  await drift.context().close();
  // A and D set to Strafe: the left stick side to side slides the ship, its nose held
  const strafe = await visitor({ ad: 'strafe' });
  const h0 = (await ship(strafe)).heading;
  await axes(strafe, [1, 0, 0, 0]);
  const slid = await flown(strafe, () => (window.__universeDebug.state.ship.side ?? 0) > 1, 60000).then(() => true, () => false);
  const st = await ship(strafe);
  await axes(strafe, [0, 0, 0, 0]);
  ok(slid && Math.abs(wrap(st.heading - h0)) < 0.01, `with A and D on Strafe, the left stick slides it sideways, nose held (${(st.side ?? 0).toFixed(2)} a second, nose ${deg(Math.abs(wrap(st.heading - h0))).toFixed(2)}°)`);
  await strafe.context().close();

  // into a station slantwise, the throttle held: it glances off it, not sticks
  const bump = await visitor({});
  const meet = await bump.evaluate(() => {
    const u = window.__universe();
    const g = window.__universeDebug;
    const p = u.park('terminal');
    g.state.auto = g.state.pending = null;
    g.state.ship = { ...g.state.ship, x: p.x, y: p.y, z: p.z, heading: p.heading + 0.22, pitch: 0, bank: 0, speed: 1.5, rate: 0, tipRate: 0, rollRate: 0, slip: [0, 0, 0], touch: null };
    window.__touched = null;
    const watch = () => {
      const s = window.__universeDebug.state.ship;
      if (s.touch && !window.__touched) window.__touched = { at: performance.now(), speed: s.speed };
      if (!window.__touchedDone) requestAnimationFrame(watch);
    };
    watch();
    return p;
  });
  await axes(bump, [0, -0.5, 0, 0]);
  const met = await flown(bump, () => window.__touched, 90000).then(() => true, () => false);
  ok(met, `flown slantwise at the station from its park (${meet.x.toFixed(0)}, ${meet.z.toFixed(0)}), it meets it`);
  if (met) {
    await bump.waitForTimeout(6000);
    const after = await ship(bump);
    ok(!after.touch && after.speed > 1, `and glances off, not stuck to it (speed ${after.speed.toFixed(2)}, up against it: ${Boolean(after.touch)})`);
  }
  await bump.evaluate(() => (window.__touchedDone = true));
  if (out) await bump.screenshot({ path: `${out}/glance.png` });
  await bump.context().close();
  ok(errors.length === 0, `no page errors (${errors.slice(0, 3).join(' | ') || 'none'})`);
} catch (e) {
  failed++;
  console.log('FAIL', e.message);
} finally {
  await browser.close();
}
process.exit(failed);
