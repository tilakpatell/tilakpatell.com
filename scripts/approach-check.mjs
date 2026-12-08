/* global window, requestAnimationFrame, KeyboardEvent */
// A browser check of E at a planet (universe/landing/approach.js, scene.js's
// goIn). With the dev server up (npx vite --port 5173):
//   OUT=/tmp/shots node scripts/approach-check.mjs [--planet middleearth] [--crash breakingbad] [--ship falcon]
// It parks off a planet, still, and presses E: the ship should fly itself in,
// slowly (seconds, the old camera zoom was 0.6 s), its air take it as one flown
// in by hand (the dive: landing/sceneLanding.js) and the page go on into that
// world, with no crash. Then it parks off another at the boost and presses E:
// the ship should go in faster than it was going, into the ground, a crash,
// and the page on into that world from there. The ship's distance from the
// planet (in its radii) and its speed are logged as it goes. Screenshots go to OUT.
// Headless Chromium draws in software, slowly: the waits are long. The times
// are the run's own (landing/approach.js's run.t): the ship flies on the wall
// clock (handling.js's catchUp), not the scene's frames.
import { chromium } from 'playwright-core';
import { byId } from '../src/components/universe/universes.js';

const args = process.argv.slice(2);
const flag = (name, dflt) => {
  const i = args.indexOf(name);
  return i >= 0 ? args.splice(i, 2)[1] : dflt;
};
const ship = flag('--ship', 'falcon');
const planet = flag('--planet', 'middleearth');
const crashInto = flag('--crash', 'breakingbad');
const out = process.env.OUT ?? '.';
const base = process.env.BASE ?? 'http://localhost:5173';
const AIR = 1.2; // (entry.js's AIR: its imports want the bundler, so it isn't read here)
const URL = `${base}/?quality=low#/universe`;
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const errors = [];
let failed = 0;
const ok = (good, what) => {
  if (!good) failed++;
  console.log(good ? 'ok  ' : 'FAIL', what);
};
const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
await ctx.addInitScript((s) => {
  window.localStorage.setItem('tp-intro', '1');
  window.localStorage.setItem('tp-start', '"universe"');
  window.localStorage.setItem('tp-universe-ship', JSON.stringify(s));
}, ship);
const page = await ctx.newPage();
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => m.type() === 'error' && errors.push(`${m.type()}: ${m.text()}`));
const shot = (name) => page.screenshot({ path: `${out}/approach-${name}.png`, timeout: 180000 });
const open = async () => {
  await page.goto(URL, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => typeof window.__universe === 'function' && window.__universe().ship, null, { timeout: 180000 });
  await page.waitForTimeout(3000);
  await page.keyboard.press('w');
  await page.waitForFunction(() => window.__universeDebug.state.clock > 0.5, null, { timeout: 600000, polling: 250 }).catch(() => null);
};
const leftFor = async () => {
  await page.waitForFunction(() => !/#\/universe/.test(window.location.hash), null, { timeout: 600000, polling: 100 }).catch(() => null);
  return page.evaluate(() => window.location.hash.replace(/^#/, '').replace(/\?.*$/, ''));
};
// parked off a planet, nose at it, at `speed`, and (once it's at it) E pressed in the same frame's
// time, so the speed it's going is the one E reads; then each frame watched till the page goes
const pressAt = async (id, speed) => {
  // (just off its air, level, still: diveAt's, which puts it on the planet's +x side, AIR × r + 0.6 out; then half as far again)
  const top = byId(id).size * AIR + 0.6;
  await page.evaluate(
    ({ id, top }) => {
      const d = window.__universeDebug;
      d.diveAt(id, 0);
      const sh = d.state.ship;
      d.state.ship = { ...sh, x: sh.x + top * 0.5, speed: 0 };
    },
    { id, top },
  );
  await page.waitForFunction((id) => window.__universe().landable === id, id, { timeout: 600000, polling: 100 }).catch(() => null);
  return page.evaluate(
    ({ id, speed }) => {
      const d = window.__universeDebug;
      const seen = (window.__seen = { log: [], t: 0, dove: false, crash: false, zoom: false, foot: false, modes: new Set() });
      const watch = () => {
        const u = window.__universe?.();
        const s = d.state.ship;
        const run = d.approach();
        if (run) seen.modes.add(run.mode), (seen.t = run.t); // (the run's own seconds: the ship flies on the wall clock, handling.js's catchUp, not the scene's frames)
        if (u?.diving === id) seen.dove = seen.dove || { t: seen.t };
        if (u?.crash) seen.crash = seen.crash || { t: seen.t, speed: d.state.crash?.speed ?? null };
        if (u?.foot) seen.foot = true;
        if (d.state.dive && !d.state.dive.generated) seen.zoom = true; // (the page's old camera dive)
        if (s && run) seen.log.push({ t: run.t, r: Math.hypot(s.x - run.at[0], s.y - run.at[1], s.z - run.at[2]) / run.r, speed: s.speed, run: run.mode });
        if (/#\/universe/.test(window.location.hash)) requestAnimationFrame(watch);
      };
      d.state.ship = { ...d.state.ship, speed };
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'e' }));
      window.dispatchEvent(new KeyboardEvent('keyup', { key: 'e' }));
      watch();
      return d.approach();
    },
    { id, speed },
  );
};
const seenNow = () => page.evaluate(() => ({ ...window.__seen, modes: [...window.__seen.modes] }));
const brief = (log) => log.filter((_, i) => i % Math.max(1, Math.floor(log.length / 12)) === 0 || i === log.length - 1).map((f) => `${f.t.toFixed(2)} s: ${f.r.toFixed(2)} radii out, ${f.speed.toFixed(1)} a second`);

// 1. Still, at a planet: E flies it in slowly, its air takes it, on into the world
await open();
const a = await pressAt(planet, 0);
await page.waitForFunction(() => window.__universeDebug.approach(), null, { timeout: 60000, polling: 30 }).catch(() => null);
await page.waitForTimeout(1500);
await shot(`${planet}-1-flying-in`);
await page.waitForFunction((id) => window.__universe().diving === id || window.__universe().crash, planet, { timeout: 900000, polling: 30 }).catch(() => null);
await shot(`${planet}-2-dive`);
const to = await leftFor();
let seen = await seenNow();
console.log(`${planet}: E pressed, ${a ? 'flying in' : 'nothing flying'}:`, brief(seen.log).join(' · '));
const took = seen.dove ? seen.dove.t : null;
ok(seen.modes.includes('glide') && !seen.modes.includes('crash'), `${planet}: E at a standstill glides in (${seen.modes})`);
ok(!seen.zoom, `${planet}: no camera zoom in its place`);
ok(took !== null && took > 2.5, `${planet}: slowly, ${took?.toFixed(2)} s from E to its air`);
ok(!seen.crash && !seen.foot, `${planet}: no crash nor a landing on the way (crash ${JSON.stringify(seen.crash)})`);
ok(to === byId(planet).to, `${planet}: on into its world (${to}, want ${byId(planet).to})`);
const fastest = Math.max(...seen.log.filter((f) => f.run).map((f) => f.speed));
ok(fastest <= 9.05, `${planet}: never over the approach's cruise on the way in (${fastest.toFixed(2)})`);
await page.waitForTimeout(2500);
await shot(`${planet}-3-world`);

// 2. At the boost: E takes it in hard, faster than it was going, a crash, on into the world
await open();
const b = await pressAt(crashInto, 12);
await page.waitForFunction(() => window.__universe().crash || !/#\/universe/.test(window.location.hash), null, { timeout: 900000, polling: 30 }).catch(() => null);
await page.waitForTimeout(600);
await shot(`${crashInto}-crash`);
const hash = await leftFor();
seen = await seenNow();
console.log(`${crashInto}: E pressed, ${b ? 'flying in' : 'nothing flying'}:`, brief(seen.log).join(' · '));
ok(seen.modes.includes('crash') && !seen.modes.includes('glide'), `${crashInto}: E at the boost goes in hard (${seen.modes})`);
ok(Boolean(seen.crash) && !seen.dove && !seen.foot, `${crashInto}: a crash, never a dive (crash ${JSON.stringify(seen.crash)}, dove ${seen.dove})`);
ok(seen.crash && seen.crash.speed > 12 * 1.5, `${crashInto}: into the ground faster than it went (${seen.crash?.speed?.toFixed?.(1)} against 12)`);
ok(seen.crash && seen.crash.t < 3, `${crashInto}: fast, ${seen.crash?.t?.toFixed?.(2)} s from E to the ground`);
ok(hash === (byId(crashInto).crashTo ?? byId(crashInto).to), `${crashInto}: on into its world from the crash (${hash})`);

console.log(errors.length ? `${errors.length} errors:\n${[...new Set(errors)].slice(0, 30).join('\n')}` : 'no errors');
await browser.close();
process.exit(failed || errors.length ? 1 : 0);
