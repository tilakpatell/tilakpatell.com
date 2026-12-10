/* global window, document */
// A browser check of the Central Finite Curve (/curve: src/components/curve).
// With the dev server up (npx vite --port 5173):
//   OUT=/tmp/shots node scripts/curve-check.mjs
// (BASE says which server, http://localhost:5173 by default)
// It opens the Curve beside the Citadel, looks round it (the Citadel, the
// sun, the sky), flies the ship up to the wall and into it (the ripples, the
// flare and the turn back: it must end inside), opens a portal to Bird
// World and flies through it (it must come out beside Bird World, with the
// landing offered), and opens the portal home (the page must leave for the
// map). A screenshot at each (in OUT, else a folder of its own in the
// system's temp, never the checkout), what failed, and any console errors.
// Headless Chromium draws in software, slowly: the waits are long.
import { mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright-core';

const out = process.env.OUT ?? join(tmpdir(), 'curve-check');
mkdirSync(out, { recursive: true });
console.log('shots in', out);
const BASE = (process.env.BASE ?? 'http://localhost:5173').replace(/\/$/, '');
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] });
const errors = [];
const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
await ctx.addInitScript(() => {
  window.localStorage.setItem('tp-intro', '1');
  window.localStorage.setItem('tp-start', '"universe"');
  window.localStorage.setItem('tp-tour', '"skipped"');
  window.localStorage.setItem('tp-worlds', JSON.stringify('load'));
  window.localStorage.setItem('tp-software', JSON.stringify('on'));
});
const page = await ctx.newPage();
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => m.type() === 'error' && errors.push(`${m.type()}: ${m.text()}`));
let failed = 0;
const say = (ok, what) => {
  if (!ok) failed++;
  console.log(ok ? 'ok  ' : 'FAIL', what);
};
const shot = (name) => page.screenshot({ path: `${out}/${name}.png`, timeout: 180000 });
const wait = (ms) => page.waitForTimeout(ms);
const curve = (fn, arg) => page.evaluate(fn, arg);

await page.goto(`${BASE}/?quality=low#/curve`, { waitUntil: 'domcontentloaded' });
// (up once the loading screen has lifted: the scene is made before its
// ship's model and its shaders are in, and the page takes no keys till then)
const up = await page
  .waitForFunction(() => window.__CURVE__?.state && document.querySelector('.loading-veil.is-done'), null, { timeout: 240000 })
  .then(() => true)
  .catch(() => false);
say(up, 'the Curve opens');
if (!up) {
  console.log('errors', errors);
  await browser.close();
  process.exit(1);
}
await wait(6000);
await shot('1-citadel');

// a look up at the sun, and out at the sky
await curve(() => window.__CURVE__.teleport(300, 600, 300, Math.atan2(300, 300), 0.9));
await wait(3000);
await shot('2-sun-and-sky');

// up to the wall, and into it
await curve(() => window.__CURVE__.teleport(0, 0, -5600, 0, 0));
await wait(2500);
await shot('3-near-the-wall');
await curve(() => window.__CURVE__.teleport(0, 0, -6010, 0, 0));
await wait(1500);
const back = await curve(() => {
  const s = window.__CURVE__.state.ship;
  return Math.hypot(s.x, s.y, s.z);
});
say(back <= 5999, `turned back inside the wall (${back.toFixed(1)} from the middle)`);
await shot('4-meeting-the-wall');

// a portal to Bird World, flown through
await curve(() => window.__CURVE__.teleport(0, 0, 400, 0, 0));
await page.keyboard.press('j');
await wait(800);
await shot('5-portal-list');
await page.getByRole('button', { name: 'Bird World' }).click();
await wait(1500);
await shot('6-portal-open');
const through = await curve(() => {
  const c = window.__CURVE__;
  const p = c.state.portal;
  if (!p) return false;
  // put the ship just short of it, nose on, and fly it in
  c.state.ship = { ...c.state.ship, x: p.at[0] - p.normal[0] * 2, y: p.at[1] - p.normal[1] * 2, z: p.at[2] - p.normal[2] * 2, speed: 6 };
  return true;
});
say(through, 'the portal opened ahead');
await page.keyboard.down('w');
const arrived = await page
  .waitForFunction(() => window.__CURVE__.where().near === 'birdworld', null, { timeout: 60000, polling: 250 })
  .then(() => true)
  .catch(() => false);
await page.keyboard.up('w');
say(arrived, 'came out beside Bird World, its landing offered');
await wait(1500);
await shot('7-bird-world');
const prompt = await page.getByText('Land on').count();
say(prompt > 0, 'the prompt says “Land on”');

// home
await page.keyboard.press('u');
await wait(500);
await curve(() => {
  const c = window.__CURVE__;
  const p = c.state.portal;
  c.state.ship = { ...c.state.ship, x: p.at[0] - p.normal[0] * 2, y: p.at[1] - p.normal[1] * 2, z: p.at[2] - p.normal[2] * 2, speed: 6 };
});
await page.keyboard.down('w');
const left = await page
  .waitForFunction(() => window.location.hash.startsWith('#/universe'), null, { timeout: 60000, polling: 250 })
  .then(() => true)
  .catch(() => false);
await page.keyboard.up('w');
say(left, 'the portal home leaves for the map');
await wait(3000);
await shot('8-home');

const real = errors.filter((e) => !/Failed to load resource|favicon|net::ERR/i.test(e));
say(real.length === 0, `no console errors${real.length ? `: ${real.slice(0, 5).join(' | ')}` : ''}`);
console.log(failed ? `${failed} failed` : 'all ok');
await browser.close();
process.exit(failed ? 1 : 0);
