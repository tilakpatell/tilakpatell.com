/* global window */
// A browser check of the fine aim (universe/controls.js: easeKeys, pointBy;
// docs/superpowers/specs/2026-12-03-fine-aim-design.md) on the universe
// map, or with --galaxy in a galaxy system: one visitor, offline, flying by
// hand out of window.__universeDebug's (or __galaxyDebug's) state.ship.
//   a tap of → turns the nose a nudge, and far less than with Key easing off
//   a mouse drag to the right turns it by the angle the pointer moved on the
//     screen (the camera's radians a pixel), and it stops there
//   a drag up tips the nose up
//   a drag while the autopilot flies ends no trip and points nothing
// With the dev server up (npx vite --port 5173):
//   node scripts/fine-aim-check.mjs [--galaxy] [--system yavin]
// PORT=5175 for a dev server on another port; OUT=dir for a screenshot.
import { chromium } from 'playwright-core';

const args = process.argv.slice(2);
const flag = (name, dflt) => {
  const i = args.indexOf(name);
  return i >= 0 ? args.splice(i, 2)[1] : dflt;
};
const galaxy = args.includes('--galaxy');
const system = flag('--system', 'yavin');
const out = process.env.OUT ?? null;
const PORT = process.env.PORT ?? '5173';
const BASE = `http://localhost:${PORT}/?quality=low#`;
const PATH = galaxy ? `/galaxy/${system}` : '/universe';
const DEBUG = galaxy ? '__galaxyDebug' : '__universeDebug';
const VIEW = { width: 960, height: 600 };
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });

const errors = [];
let failed = 0;
const ok = (good, what) => {
  if (!good) failed++;
  console.log(good ? 'ok  ' : 'FAIL', what);
};
// a visitor with a ship, and these flight settings kept (controls.js's CONTROLS_KEY)
async function visitor(controls) {
  const ctx = await browser.newContext({ viewport: VIEW });
  await ctx.addInitScript((c) => {
    window.localStorage.setItem('tp-intro', '1');
    window.localStorage.setItem('tp-start', '"universe"');
    window.localStorage.setItem('tp-tour', '"skipped"');
    window.localStorage.setItem('tp-universe-online', JSON.stringify('off'));
    window.localStorage.setItem('tp-universe-ship', JSON.stringify('xwing'));
    window.localStorage.setItem('tp-universe-controls', JSON.stringify(c));
    window.localStorage.setItem('tp-worlds', JSON.stringify('load')); // (the 3D without the gate's asking: software GL is slow)
    window.localStorage.setItem('tp-software', JSON.stringify('on'));
    window.sessionStorage.setItem('tp-gl-anyway', 'true');
    window.sessionStorage.setItem('tp-galaxy-intro', '1');
  }, controls);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto(BASE + PATH);
  // (flying, and out of the jump it came in on: the galaxy's ship arrives out of hyperspace, and no hand flies that)
  await page.waitForFunction((d) => window[d]?.state?.ship && !window[d].state.jump, DEBUG, { timeout: 240000, polling: 500 });
  await page.waitForTimeout(3000);
  return page;
}
// the ship at rest in the hand's keeping, level, and which way it points
const rest = (page) =>
  page.evaluate((d) => {
    const g = window[d];
    g.state.auto = g.state.pending = null;
    g.state.point = null;
    g.state.lock = null;
    g.state.ship = { ...g.state.ship, speed: 0, pitch: 0, bank: 0, rate: 0, tipRate: 0, rollRate: 0 };
  }, DEBUG);
const nose = (page) => page.evaluate((d) => ({ heading: window[d].state.ship.heading, pitch: window[d].state.ship.pitch || 0, point: window[d].state.point ? { ...window[d].state.point } : null, auto: window[d].state.auto?.id ?? null }), DEBUG);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
// how far a tap of → turns it (radians to the right)
async function tap(page, ms) {
  await rest(page);
  await page.waitForTimeout(400);
  const a = await nose(page);
  await page.keyboard.down('ArrowRight');
  await page.waitForTimeout(ms);
  await page.keyboard.up('ArrowRight');
  await page.waitForTimeout(1200);
  const b = await nose(page);
  return -wrap(b.heading - a.heading);
}
// a mouse drag from the middle of the view by (dx, dy) px, in steps, held a moment, let go, and left to settle
async function drag(page, dx, dy) {
  const a = await nose(page);
  const [cx, cy] = [VIEW.width / 2, VIEW.height / 2];
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  for (let i = 1; i <= 10; i++) {
    await page.mouse.move(cx + (dx * i) / 10, cy + (dy * i) / 10);
    await page.waitForTimeout(20);
  }
  const mid = await nose(page);
  await page.mouse.up();
  await page.waitForTimeout(3500);
  const b = await nose(page);
  return { right: -wrap(b.heading - a.heading), up: b.pitch - a.pitch, mid, end: b };
}

try {
  // ── the keys: a tap, eased and not ──
  // (one visitor at a time: a page behind another hears no key)
  const TAP = 120;
  const off = await visitor({ ease: 0 });
  const swing = await tap(off, TAP);
  await off.context().close();
  const eased = await visitor({});
  const nudge = await tap(eased, TAP);
  console.log(`a ${TAP} ms tap of →: ${nudge.toFixed(3)} rad eased, ${swing.toFixed(3)} rad with Key easing off`);
  ok(nudge > 0.002 && nudge < 0.12, `a tap nudges the nose to the right (${nudge.toFixed(3)} rad)`);
  ok(nudge < swing * 0.6, `and well under what it turned all at once (${swing.toFixed(3)} rad)`);

  // ── the mouse: a drag points the nose ──
  const page = eased;
  const perPx = await page.evaluate((d) => (2 * Math.tan((window[d].camera.fov * Math.PI) / 360)) / window[d].renderer.domElement.clientHeight, DEBUG);
  await rest(page);
  await page.waitForTimeout(400);
  const side = await drag(page, 180, 0);
  const want = 180 * perPx;
  console.log(`a 180 px drag to the right: ${side.right.toFixed(3)} rad (the pointer moved ${want.toFixed(3)}), ${side.up.toFixed(3)} up`);
  ok(side.mid.point?.held === true, 'held, the drag is the aim');
  ok(Math.abs(side.right - want) < want * 0.12, `the nose came right by the angle the pointer moved (${side.right.toFixed(3)} of ${want.toFixed(3)} rad)`);
  ok(Math.abs(side.up) < 0.02, 'and stayed level');
  ok(side.end.point === null, 'let go and there, the aim is done');

  await rest(page);
  await page.waitForTimeout(400);
  const lift = await drag(page, 0, -120);
  ok(Math.abs(lift.up - 120 * perPx) < 120 * perPx * 0.15, `a drag up tips the nose up by it (${lift.up.toFixed(3)} of ${(120 * perPx).toFixed(3)} rad)`);
  if (out) await page.screenshot({ path: `${out}/fine-aim${galaxy ? '-galaxy' : ''}.png` });

  // ── the autopilot's flying: a drag ends no trip ──
  await rest(page);
  const going = await page.evaluate(
    ([d, galaxy]) => {
      const g = window[d];
      if (galaxy) {
        const id = Object.keys(g.state.space?.goals ?? {})[0];
        return id ? (g.goTo?.(id), g.state.auto?.id ?? null) : null;
      }
      g.travel('projects', 'cruise');
      return g.state.auto?.id ?? g.state.pending?.id ?? null;
    },
    [DEBUG, galaxy],
  );
  if (going) {
    await page.waitForTimeout(600);
    const [cx, cy] = [VIEW.width / 2, VIEW.height / 2];
    await page.mouse.move(cx, cy);
    await page.mouse.down();
    for (let i = 1; i <= 8; i++) await page.mouse.move(cx + i * 20, cy);
    const during = await nose(page);
    await page.mouse.up();
    const after = await nose(page);
    ok(during.point === null && after.auto === going, `a drag while the autopilot flies points nothing and the trip goes on (to ${after.auto})`);
  } else console.log('note no trip to try a drag against');
} catch (e) {
  failed++;
  console.log('FAIL', String(e));
}
// (the page's own noise in software GL isn't this check's)
const mine = errors.filter((e) => /controls|pointBy|pointStep|pointInput|easeKeys|is not a function|is not defined|Cannot read/.test(e));
ok(mine.length === 0, `no error of the fine aim's (${mine.length ? mine.join(' | ') : 'none'})`);
await browser.close();
process.exit(failed ? 1 : 0);
