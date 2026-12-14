/* global window */
// A browser check that every planet the universe map flies into has its way
// down or its crash (landing/sceneLanding.js's dives and plunge, scene.js's
// startCrash). With the dev server up (npx vite --port 5173):
//   OUT=/tmp/shots node scripts/descent-check.mjs [--planet middleearth] [--quality mid|low]
// 1. A fandom planet flown into at cruise: the dive, the burn and then the
//    cloud deck in its air's colour, and on into its world's page.
// 2. In generated space (E:1,0), the nearest giant flown at under power: its
//    line said, down into its clouds (no white-out) to a giant's crash, the
//    wave over its cloud tops and no crater, and the ship back out past its air.
// 3. The nearest rocky body there at the boost: the dive out of hand (its
//    line said), and on into its planet flight to crash there, the route's
//    state asking for the crash's way in (`arrival: 'crash'`). Re-pinned
//    2026-12-13 at the owner's ask: until then a rocky body hit at the boost
//    was the map's crash, a crater over its surface and the ship back out.
// Pictures of each go to OUT. Headless Chromium draws in software, slowly:
// the dives run on the wall clock, so a picture is the frame nearest the
// moment asked for, not the moment itself.
import { chromium } from 'playwright-core';
import { byId } from '../src/components/universe/universes.js';
import { bodyFinder } from './lib/endless-gas.mjs';

const args = process.argv.slice(2);
const flag = (name, dflt) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : dflt;
};
const planet = flag('--planet', 'middleearth');
const quality = flag('--quality', 'mid');
const out = process.env.OUT ?? '.';
const base = process.env.BASE ?? 'http://localhost:5173';
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const errors = [];
let failed = 0;
const ok = (good, what) => {
  if (!good) failed++;
  console.log(good ? 'ok  ' : 'FAIL', what);
};
const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
await ctx.addInitScript(() => {
  window.localStorage.setItem('tp-intro', '1');
  window.localStorage.setItem('tp-start', '"universe"');
  window.localStorage.setItem('tp-universe-ship', JSON.stringify('falcon'));
});
const page = await ctx.newPage();
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => m.type() === 'error' && errors.push(`${m.type()}: ${m.text()}`));
const shot = (name) => page.screenshot({ path: `${out}/descent-${name}.png`, timeout: 180000 }).catch((e) => errors.push(`shot ${name}: ${e.message}`));
const until = (fn, arg, timeout = 300000) =>
  page
    .waitForFunction(fn, arg, { timeout, polling: 50 })
    .then(() => true)
    .catch(() => false);
const open = async () => {
  await page.goto(`${base}/?quality=${quality}#/universe`, { waitUntil: 'domcontentloaded', timeout: 180000 });
  const up = await until(() => typeof window.__universe === 'function' && window.__universe().ship && window.__universeDebug?.state?.model);
  await page.waitForTimeout(2000);
  await page.keyboard.press('w');
  await until(() => window.__universeDebug.state.clock > 0.5);
  return up;
};
// the ship's distance from a body's middle, in its air's tops (1: right at the top)
const outOf = (id) =>
  page.evaluate((id) => {
    const d = window.__universeDebug;
    const b = d.landing.ball(id);
    const s = d.state.ship;
    return b && s ? Math.hypot(s.x - b.at[0], s.y - b.at[1], s.z - b.at[2]) / (b.r * 1.2) : null;
  }, id);

// 1. A fandom planet at cruise: the way down, then its world
ok(await open(), 'the map came up');
ok(await page.evaluate((id) => window.__universeDebug.diveAt(id, 5.5), planet), `${planet}: put just off its air at cruise`);
ok(await until((id) => window.__universe().diving === id, planet), `${planet}: its air takes the ship down`);
// (read as it's taken: a picture in software can take longer than the dive)
const how = await page.evaluate(() => window.__universeDebug?.landing.state().how ?? null);
ok(how === 'world', `${planet}: a dive on into its world (${how})`);
if (await until(() => window.__universeDebug.landing.state().tau >= 0.4)) await shot(`${planet}-1-burn`);
if (await until(() => window.__universeDebug.landing.state().tau >= 1.75 || !/#\/universe/.test(window.location.hash))) await shot(`${planet}-2-cloud`);
await until(() => !/#\/universe/.test(window.location.hash), null, 600000);
const to = await page.evaluate(() => window.location.hash.replace(/^#/, '').replace(/\?.*$/, ''));
// (a world whose arrival opens elsewhere than its page goes there: universes.js's `lands`, Middle-earth's the Shire)
const want = byId(planet).lands ?? byId(planet).to;
ok(to === want, `${planet}: and on into its world's page (${to}, want ${want})`);

// into generated space, E:1,0, built round the ship
await open();
await page.evaluate(() => window.__universeDebug.teleport(61000, 0, 0, -Math.PI / 2, 0));
ok(await until(() => window.__universeDebug.expanse.sector() === 'E:1,0' && window.__universeDebug.expanse.loaded().length >= 27, null, 600000), 'E:1,0 loaded');
const { findBody, intoSystem } = bodyFinder({ page, until });

// 2. The nearest giant, flown at: down into its clouds to its crash
const gas = (await findBody('gas')).found;
ok(Boolean(gas), `a giant found (${gas})`);
if (gas) {
  ok(await page.evaluate((id) => window.__universeDebug.landing.diveAt(id), gas), `${gas}: put just off its air`);
  await page.keyboard.down('w');
  const taken = await until((id) => window.__universeDebug.landing.state().id === id || window.__universeDebug.landing.state().crushed === id, gas);
  await page.keyboard.up('w');
  ok(taken, `${gas}: its air takes the ship`);
  const how = await page.evaluate(() => window.__universeDebug.landing.state().how);
  ok(how === 'crush' || how === null, `${gas}: a plunge, not a landing (${how})`);
  if (await until(() => window.__universeDebug.landing.state().tau >= 1.2 || Boolean(window.__universeDebug.state.crash))) await shot('giant-1-down');
  ok(await until((id) => window.__universeDebug.landing.state().crushed === id, gas), `${gas}: down to its crash`);
  const c = await page.evaluate(() => {
    const k = window.__universeDebug.state.crash;
    return k && { kind: k.kind, gen: k.gen, surface: Boolean(k.surface), colour: k.colour };
  });
  ok(c?.kind === 'giant' && c.gen && c.surface, `${gas}: a giant's crash, down into its clouds, its wave over them (${JSON.stringify(c)})`);
  if (await until(() => (window.__universeDebug.state.crash?.age ?? 9) >= 0.9)) await shot('giant-2-crash');
  ok(await until(() => !window.__universeDebug.state.crash), `${gas}: the crash ends`);
  const far = await outOf(gas);
  ok(far !== null && far >= 1, `${gas}: the ship back out past its air (${far?.toFixed(2)} of its top)`);
}

// planet flight: begin (scripts/flight-island.mjs removes this block: with no flight, a rocky body hit at the boost is the map's crash)
// 3. The nearest rocky body, at the boost: the hot dive, and on into its flight to crash there
// (a planet, not a moon: a small moon's air is so thin that a ship at the boost can cross it between two
// frames and strike the moon itself, the map's crash, entry.js's entering() reading where the ship is,
// not the way it came, which is the map's rule and not this step's to test)
let rock = null;
for (let k = 0; k < 5 && !rock; k++) {
  const { found } = await intoSystem(k, 'rock');
  if (found && found.split(':').length === 4) rock = found;
}
ok(Boolean(rock), `a rocky body found (${rock})`);
if (rock) {
  // (the boost held first: put in at 20, over what the drive allows, the ship is pulled down
  // hard till it's boosting, and one slow frame before the keys land can take it under
  // ENTRY.fast short of the air, which is then a landing)
  await page.keyboard.down('w');
  await page.keyboard.down('Shift');
  ok(await page.evaluate((id) => window.__universeDebug.landing.diveAt(id, 20), rock), `${rock}: put just off its air at the boost`);
  const hit = await until(() => Boolean(window.__universeDebug.state.crash) || Boolean(window.__universe().diving));
  await page.keyboard.up('Shift');
  await page.keyboard.up('w');
  const c = await page.evaluate(() => ({ diving: window.__universe().diving, crash: Boolean(window.__universeDebug.state.crash), crashed: window.__universeDebug.state.crash ? { id: window.__universeDebug.state.crash.id, kind: window.__universeDebug.state.crash.kind } : null }));
  ok(hit && c.diving === rock && !c.crash, `${rock}: at the boost, the dive out of hand, no crash on the map (${JSON.stringify(c)})`);
  await shot('rock-hot-dive');
  ok(await until(() => /#\/fly\//.test(window.location.hash)), `${rock}: on into its flight`);
  const state = await page.evaluate(() => window.history.state?.usr ?? null);
  ok(state?.arrival === 'crash' && state?.from === 'universe', `${rock}: the flight asked for the crash's way in (${JSON.stringify({ arrival: state?.arrival, from: state?.from })})`);
}
// planet flight: end

console.log(errors.length ? `${errors.length} errors:\n${[...new Set(errors)].slice(0, 30).join('\n')}` : 'no errors');
await browser.close();
process.exit(failed || errors.length ? 1 : 0);
