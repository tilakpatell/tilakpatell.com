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
//     the menu opened and shut, B shutting it, → the nav map on an autopilot trip, a stick
//     taking a trip off the autopilot, the menu's chip saying Start
//   A and D set to Strafe: the left stick slides it sideways, its nose held
//   the Throttle at Set it: two taps of W set half the cruise (or a little
//     more: software GL's frames), held hands
//     off, the HUD's bar marked there; the left stick up nudges it on, its
//     centre holds it; and on a tablet (touch, 1180 × 820) the bar and its
//     mark show under the deflectors, clear of the radar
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

async function visitor(controls, { viewport = VIEW, touch = false } = {}) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 1, hasTouch: touch, isMobile: touch });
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
const flown = async (page, test, timeout = 60000, arg = null) => page.waitForFunction(test, arg, { timeout, polling: 100 });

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
  // B shuts it from its top level too: the page's controller focus's Escape to it (games/PadNavigation.jsx), the flight's
  // own poll no longer shutting it on B
  await press(page, 9);
  await page.waitForSelector('.hud-pause.fm[role="dialog"]', { timeout: 15000 }).catch(() => {});
  await press(page, 1);
  ok(await page.waitForSelector('.hud-pause.fm[role="dialog"]', { state: 'detached', timeout: 15000 }).then(() => true, () => false), 'and B shuts it from its top level (Escape to the menu)');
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

  // the Throttle at Set it: W tapped twice sets half the cruise, which it holds with the keys let go
  const setIt = async (pg) => {
    const tapW = async () => {
      await pg.keyboard.down('w');
      await pg.waitForTimeout(250);
      await pg.keyboard.up('w');
      await pg.waitForTimeout(250);
    };
    await pg.locator('canvas').first().click({ position: { x: 10, y: 10 }, force: true }).catch(() => {});
    await tapW();
    await tapW();
    // (software GL's frames are far apart, so a tap can run on past its wait: the share set is read back, and held to)
    // (the cruise as what's fitted makes it: ship.js's cruiseOf, which the HUD's mark reads too)
    const [share, fit, engines] = await pg.evaluate(() => {
      const st = window.__universeDebug.core().stats;
      return [window.__universeDebug.throttleSet.set, st.cruise ?? 1, st.core?.engines ?? 1];
    });
    const cruise = 3.3 * Math.min(1.2, Math.max(0.9, fit)) * engines;
    const half = share * cruise;
    const got = share >= 0.5 && (await flown(pg, (v) => window.__universeDebug.state.ship.speed > 0.97 * v, 60000, half).then(() => true, () => false));
    await pg.waitForTimeout(4000);
    const held = (await ship(pg)).speed;
    const mark = await pg.evaluate(() => {
      const bar = document.querySelector('.fc-speed');
      const r = bar?.getBoundingClientRect();
      return bar && { set: bar.hasAttribute('data-set'), at: bar.style.getPropertyValue('--set'), shown: Boolean(r && r.width > 0 && r.height > 0), box: r && { x: r.x, y: r.y, w: r.width, h: r.height } };
    });
    return { got, held, half, mark, share };
  };
  const set = await visitor({ throttle: 'set' });
  const sr = await setIt(set);
  ok(sr.got && Math.abs(sr.held / sr.half - 1) < 0.03, `with the Throttle at Set it, two taps of W set ${sr.share.toFixed(2)} of the cruise, held hands off (${sr.held.toFixed(3)} against ${sr.half.toFixed(3)})`);
  ok(sr.mark?.set && sr.mark.at === String(Math.round((sr.half / 12) * 50) / 50) && sr.mark.shown, `the HUD’s speed bar is marked there (${JSON.stringify(sr.mark)})`);
  await axes(set, [0, -1, 0, 0]);
  await set.waitForTimeout(1500);
  await axes(set, [0, 0, 0, 0]);
  const nudged = await set.evaluate(() => window.__universeDebug.state.ship.speed);
  await set.waitForTimeout(3000);
  const kept = await set.evaluate(() => window.__universeDebug.state.ship.speed);
  ok(nudged > sr.held * 1.05 && Math.abs(kept / nudged - 1) < 0.05, `the left stick up nudges it on, and its centre holds it (${sr.held.toFixed(2)} → ${nudged.toFixed(2)} → ${kept.toFixed(2)})`);
  if (out) await set.screenshot({ path: `${out}/set.png` });
  await set.context().close();
  // and on a tablet (touch): the bar and its mark show, clear of the radar
  const tab = await visitor({ throttle: 'set' }, { viewport: { width: 1180, height: 820 }, touch: true });
  const tr = await setIt(tab);
  const clear = await tab.evaluate(() => {
    const a = document.querySelector('.fc-speed')?.getBoundingClientRect();
    const b = document.querySelector('.fc-radar-place, .fc-radar')?.getBoundingClientRect();
    return !a || !b || a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top;
  });
  ok(tr.got && tr.mark?.set && tr.mark.shown && clear, `on a tablet, the bar and its mark show under the deflectors, clear of the radar (${JSON.stringify(tr.mark?.box)})`);
  if (out) await tab.screenshot({ path: `${out}/set-tablet.png` });
  await tab.context().close();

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
