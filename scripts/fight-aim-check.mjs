/* global window */
// A browser check of the guns' help by the hand that aims (the living
// cast's lane B: lib/combat/flight/targeting.js's ASSIST_BY and aimHand,
// the scenes' sightIn.device). Three visitors, offline, on the universe
// map: a mouse at a desktop's size, a controller (a standard pad put in
// navigator.getGamepads, its stick moved once so the map takes it as the
// hand), and touch at a tablet's size (1180 × 820, a coarse pointer). For
// each, one TIE is held still 20 units out at an angle off the nose (by the
// magnet's rule, its guns jammed), and
// the check reads whether the sight calls a shot there hot (it would bend
// all the way onto the lead):
//   a mouse: hot at 0.5°, not at 3° (its bend is no wider than a fighter looks)
//   a pad:   hot at 2.5°, not at 7°
//   touch:   hot at 4.5°, not at 11°
// and that with the lock held 12° off and no hand on anything for two
// seconds, the nose does not move (no hand, no nudge: the old guns turned it).
// Then, by touch, one saved sliver a fight (director.js's createSliver): the
// first hit that would down you leaves a sliver, the next downs you.
// With the dev server up (npx vite --port 5173):
//   node scripts/fight-aim-check.mjs
// PORT=5175 for a dev server on another port.
import { chromium } from 'playwright-core';

const PORT = process.env.PORT ?? '5173';
const URL = `http://localhost:${PORT}/?quality=low#/universe`;
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const errors = [];
let failed = 0;
const ok = (good, what) => {
  if (!good) failed++;
  console.log(good ? 'ok  ' : 'FAIL', what);
};

async function visitor({ viewport, touch = false }) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 1, hasTouch: touch, isMobile: false });
  await ctx.addInitScript(
    ({ touch }) => {
      window.localStorage.setItem('tp-intro', '1');
      window.localStorage.setItem('tp-start', '"universe"');
      window.localStorage.setItem('tp-tour', '"skipped"');
      window.localStorage.setItem('tp-universe-online', JSON.stringify('off'));
      window.localStorage.setItem('tp-universe-ship', JSON.stringify('xwing'));
      window.localStorage.setItem('tp-worlds', JSON.stringify('load'));
      window.localStorage.setItem('tp-software', JSON.stringify('on'));
      window.sessionStorage.setItem('tp-gl-anyway', 'true');
      // (a tablet: the main pointer a finger, as matchMedia says on one)
      if (touch) {
        const real = window.matchMedia.bind(window);
        window.matchMedia = (q) => (/pointer:\s*coarse/.test(q) ? { matches: true, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} } : real(q));
      }
      const pad = { connected: true, mapping: 'standard', id: 'probe pad', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
      window.__pad = pad;
      navigator.getGamepads = () => [pad];
    },
    { touch },
  );
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto(URL);
  await page.waitForFunction(() => window.__universeDebug?.state?.ship && !window.__universeDebug.state.jump, null, { timeout: 240000, polling: 500 });
  await page.waitForTimeout(3000);
  // one TIE, held where it's put by the magnet's rule (hunterRules.js's pull: dragged
  // to the point and kept there, its guns jammed); the ship at rest, level, no trip
  await page.evaluate(() => {
    const g = window.__universeDebug;
    g.state.auto = g.state.pending = null;
    g.state.ship = { ...g.state.ship, speed: 0, pitch: 0, bank: 0, rate: 0, tipRate: 0, rollRate: 0, slip: [0, 0, 0] };
    g.hunters.clear();
    g.hunters.pack('empire', g.state.ship, { kinds: ['tie'], size: 1, ace: false });
    window.__hold = (deg) => {
      const s = g.state.ship;
      const a = s.heading + (deg * Math.PI) / 180;
      const at = { x: s.x - Math.sin(a) * 20, y: s.y, z: s.z - Math.cos(a) * 20 };
      return g.hunters.pull(at, 500, 5000, 1e6, 0);
    };
    window.__hold(0);
  });
  return page;
}

// hot, with the TIE held `deg` off the nose (a few frames to settle the lock)
async function hotAt(page, deg) {
  await page.evaluate((d) => {
    window.__hold(d);
    window.__universeDebug.state.lock = null;
  }, deg);
  await page.waitForTimeout(1500);
  return page.evaluate(() => ({ hot: window.__universeDebug.state.hot, locked: Boolean(window.__universeDebug.state.lockTarget) }));
}

async function still(page) {
  await page.evaluate(() => window.__hold(12));
  await page.waitForTimeout(800);
  const h0 = await page.evaluate(() => window.__universeDebug.state.ship.heading);
  await page.waitForTimeout(2000);
  const h1 = await page.evaluate(() => window.__universeDebug.state.ship.heading);
  return Math.abs(h1 - h0) * (180 / Math.PI);
}

for (const [hand, opts, yes, no] of [
  ['mouse', { viewport: { width: 1280, height: 800 } }, 0.5, 3],
  ['pad', { viewport: { width: 1280, height: 800 } }, 2.5, 7],
  ['touch', { viewport: { width: 1180, height: 820 }, touch: true }, 4.5, 11],
]) {
  const page = await visitor(opts);
  if (hand === 'pad') {
    // (the stick moved and let go: the map now takes the pad as the hand)
    await page.evaluate(() => (window.__pad.axes[2] = 0.6));
    await page.waitForTimeout(300);
    await page.evaluate(() => {
      window.__pad.axes[2] = 0;
      const g = window.__universeDebug;
      g.state.ship = { ...g.state.ship, heading: g.state.ship.heading, rate: 0 };
    });
    await page.waitForTimeout(500);
  }
  const a = await hotAt(page, yes);
  ok(a.locked && a.hot, `${hand}: hot with a fighter ${yes}° off the nose`);
  const b = await hotAt(page, no);
  ok(b.locked && !b.hot, `${hand}: locked but not hot ${no}° off`);
  const turned = await still(page);
  ok(turned < 0.5, `${hand}: the nose stays put with the lock 12° off and no hand on anything (turned ${turned.toFixed(2)}°)`);
  await page.context().close();
}

// one saved sliver a fight (director.js's createSliver, in the scene's hurt): with a pack after you, the
// first hit that would take the shields to nothing leaves the sliver, and the next one downs you
{
  const page = await visitor({ viewport: { width: 1180, height: 820 }, touch: true });
  const shields = await page.evaluate(async () => {
    const g = window.__universeDebug;
    g.hunters.clear();
    g.hunters.pack('empire', g.state.ship, { kinds: ['tie'], size: 1, ace: false });
    window.__hold(40);
    await new Promise((r) => setTimeout(r, 1500)); // (a few frames: the fight under way)
    g.state.safeUntil = 0;
    g.hurt(500);
    const first = g.state.shield;
    g.hurt(500);
    return { first, crash: Boolean(g.state.crash) };
  });
  ok(shields.first > 0 && shields.first < 10, `touch: the first lethal hit in a fight leaves a sliver (${shields.first.toFixed(1)})`);
  ok(shields.crash, 'touch: and the next one downs you');
  await page.context().close();
}

const known = (e) => /WebGL|GPU stall|THREE\.WebGLRenderer|Failed to load resource|net::ERR/i.test(e);
ok(errors.filter((e) => !known(e)).length === 0, `no page errors${errors.length ? `: ${errors.filter((e) => !known(e)).slice(0, 3).join(' | ')}` : ''}`);
await browser.close();
console.log(failed ? `${failed} failed` : 'all ok');
process.exit(failed ? 1 : 0);
