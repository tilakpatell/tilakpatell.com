/* global window */
// The endless universe flown in a browser, on a fixed route, checking what
// can't be checked in Node: that generated space comes in round the ship in
// every direction with nothing popping, that the old rim and a sector's face
// are crossed without a seam, that a generated system is built whole as the
// ship comes in, and that the ship climbs 50,000 straight up and is never
// turned back.
//
//   node scripts/universe-endless-check.mjs [--quality mid|low] [--url http://127.0.0.1:5173] [--route] [--only a,b] [--events a,b] [--shots dir]
//
// Steps, each waited for on a condition, never a time: `start` (the default
// start with a ship), `old-rim` (from inside where the rim was to past it, on
// the pulse drive), `boundary` (across x = 60,000, till the new face is in),
// `system` (into the nearest generated system, till it's built whole) and
// `climb` (up to 50,000 above home, a few thousand a step), `map` (lane 6b's:
// ./lib/endless-map.mjs, by Ledex, the nav map's generated places at the
// neighbourhood, and its ask and the work off it timed there and at the
// universe level with the table full, each a median of 4 ms at most),
// `gargantuan` (to 15,000 past the edge of the nearest, till its mesh is
// built), `kinds` (a sweep of every kind of thing drawn near, lane 4a's, each
// from inside its reach till its drawer shows it) and `act` (E at debris
// salvages it, an ion storm drains the shields: both ./lib/endless-things.mjs),
// then `travel`
// (super speed to a generated system and the jump to one in the next sector,
// each waited for till the ship is at the place's own park, then a planet,
// which moves, carried at its park for 30 s of the wall clock) and `dock`
// (the jump to the nearest station, docked, shot, and off again) and `pick`
// (inside a generated system facing its star: its name tag shows, and a
// click on the star flies there), then on fresh pages `link` (a link to a
// generated planet starts there, and its card is on the flight menu's Map
// tab: a ship flying, the page is quiet and its side panel put away; a link
// to a planet that isn't there has its card go, no wait for ever), `flat`
// (the same with 3D off: a plain card, never a wait for ever), `terminal`
// (`fly E:9,0:0`, its one sector made on the terminal's page, timed at 4×
// CPU throttling) and `portal` (lane 4c's: Rick's cruiser out of the
// cockpit's portal). Lane 4c's too (./lib/endless-first.mjs): `start` sees
// the arrival on a desktop and a phone, `home` (after `pick`) jumps home in
// one press, and after `portal` `resume` (a reload by a system and by a
// planet, then Start over), `mini` (the saved ship with 3D off) and `link`
// with a save. `dock` also waits for the Hangar the dock opens on its
// shipyard (flying, the flight menu's Shipyard page, as market-check.mjs has
// it) and for it to stay shut after Escape. `events` (lane 4b's) forces each kind of event where a
// check forces it (the scene's events.debug.spotFor: out in generated space
// but for the Planet Remover, and the tidal pull with no black hole loaded),
// till it's going, shoots it into `--shots` (lab/universe/endless-events) and
// clears it; its kinds are `--events a,b` (`--only` splits on commas into
// steps), else every kind the scene plays. The rift and the wormhole are
// flown into (a rift out to a system round it; a wormhole 30 to 80 sectors
// on, where you came in marked), and the trader's station is jumped to (as J
// does), from 4,000 off it, till you're docked at it; a battle's two fights
// are both on and seen from near the first, and a derelict flown to wakes,
// its pirates out and a bolt of its on your shields. `life` (lane 4b's) teleports to
// five places (a generated system held by a known side, deep space between
// systems, 50,000 over the core, a sector ten million out, home), level on
// the boost, and waits till something new moves within 3,000 of the ship (a
// group of the traffic, an event, a skirmish): 20 s of the scene's clock at
// most (the spec's), or 600 s of the wall's; out in a system, and between
// two, the new groups are the system's side's (the nearer one's), looked at
// for up to 60 s of the clock. `fights` (lane 4b's: ./lib/endless-fights.mjs)
// waits for a far fight out among a generated sector's systems, then for a
// skirmish where the ship comes within 1,500 of it. `arrival` (lane 4b's:
// ./lib/endless-arrival.mjs), last, on a fresh page: the director's first
// event of a visit comes inside the gentle minute, gentle and not big. On
// `low` the events step fails if anything starts over a forced one while it
// runs. Before `arrival` come `dive` (inside a generated system, the nearest rocky
// planet or moon dived at: the page goes over to its flight, over the spot
// dived at, its ground in under the ship), `ground` (on from there: set down
// on flat ground, out of the ship and a few steps on foot, shot on a phone
// too, put a long way off till the finest ground follows, and back in),
// `back` (taken off: the page goes back to that planet, the ship parked in
// its orbit, facing it) and `gas` (./lib/endless-gas.mjs: back in the universe,
// the nearest giant flown at: its air takes the ship down into its clouds
// with its line, to its crash, the page stays and the ship comes back out). `weigh` runs only when `--only` names it: what a
// phone downloads to fly a generated planet and then walk it, in MB.
// `nebula` (lane 1's three measures, ./lib/nebula-shots.mjs) runs on a page
// of its own. `--only a,b` runs `start` and then only the steps named.
// `--route` runs every lane's steps in the spec's order instead
// (./lib/endless-route.mjs's order(): its nine legs, every thing and event,
// then the rest), its own page brought back into space between steps where
// one before parked or left it, and the ship put back at E:1,0 before `life`
// and `fights`; a step that throws fails, and the route goes on. Each step
// records a row on the page it ran on (./lib/endless-rows.mjs): the pops (the
// far layer's: a disc from nothing to whole in a frame), the Expanse's own
// time a frame against its budget, the draw calls and triangles, the places
// within 9,000 and the nearest (generated, and the site's own stations,
// worlds and wonders), the frame's time, the time to the nearest at the pulse
// drive, the page's errors, and, the nav map opened with M, whether the ship
// is on its chart (lane 6a's shipOnChart: `map`, 'ok' or 'FAIL', at each leg
// of `travel` too). Every run ends with the rows and the spec's checklist,
// leg by leg, cut to `--only` (but `start`, which every run runs; unnamed, its own checks are said not run).
//
// Exit 1 on a pop over 4 px, an error, a step that never arrives, fewer than
// three places within 9,000 or none within 6,000 (the spec's numbers), the
// ship pushed back down on the climb or off the nav map's chart, or a median
// of the chart's over 4 ms; with `--route`, also unless every leg of the
// checklist it ran passes. A step that records no row of its own gets one
// from the runner after it, judged by the checklist alone, so a run without
// `--route` exits on its steps as before. Only the checklist judges the
// Expanse's time, its whole update over the frames a row times (its budget
// is universe/budget.js's `expanseMs`): headless Chromium draws in software
// here, so it says little of a real chip.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { createServer } from 'node:net';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { findChromium } from './lib/chromium.mjs';
import { arrivalStep } from './lib/endless-arrival.mjs';
import { fightsStep } from './lib/endless-fights.mjs';
import { homeStep, linkWithSave, menuCard as openMenuCard, miniStep, nebulaStep, portalStep, resumeStep, startArrival } from './lib/endless-first.mjs';
import { flownLeg } from './lib/endless-flown.mjs';
import { bodyFinder, gasStep } from './lib/endless-gas.mjs';
import { mapStep, onChart } from './lib/endless-map.mjs';
import { checklist, checklistLines, missing, order, prepFor, rowLines, runSteps } from './lib/endless-route.mjs';
import { rowsOf } from './lib/endless-rows.mjs';
import { actStep, kindsStep } from './lib/endless-things.mjs';
import { flySteps } from './lib/fly-steps.mjs'; // planet flight

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const QUALITY = arg('quality', 'mid');
const ONLY = arg('only', null)?.split(',') ?? null;
const ROUTE_RUN = process.argv.includes('--route');
const KINDS_ASKED = arg('events', null)?.split(',').filter(Boolean) ?? null;
const SHOTS = join(ROOT, arg('shots', 'lab/universe/endless-events'));
const runs = (name) => !ONLY || ONLY.includes(name);
const freePort = () =>
  new Promise((res) => {
    const s = createServer();
    s.listen(0, '127.0.0.1', () => {
      const p = s.address().port;
      s.close(() => res(p));
    });
  });

let server = null;
let base = arg('url', null)?.replace(/\/$/, '') ?? null;
if (!base) {
  const port = await freePort();
  const vite = join(dirname(createRequire(import.meta.url).resolve('vite/package.json')), 'bin/vite.js');
  server = spawn(process.execPath, [vite, '--port', String(port), '--strictPort', '--host', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' });
  base = `http://127.0.0.1:${port}`;
  const up = Date.now();
  for (;;) {
    try {
      if ((await fetch(base)).ok) break;
    } catch {
      /* not yet */
    }
    if (Date.now() - up > 60000) throw new Error('the dev server never answered');
    await new Promise((r) => setTimeout(r, 300));
  }
}

const exe = findChromium() ?? ['/opt/pw-browsers/chromium'].find(existsSync);
if (!exe) throw new Error('no Chromium (set CHROMIUM=/path/to/chrome)');
const browser = await chromium.launch({ executablePath: exe, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl', '--js-flags=--max-old-space-size=4096'] });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
await ctx.addInitScript((q) => {
  if (window.location.protocol === 'about:') return; // (the page parked for the fresh pages' steps: no storage there)
  window.localStorage.setItem('tp-intro', '1');
  window.localStorage.setItem('tp-start', '"universe"');
  window.localStorage.setItem('tp-quality', q);
  window.localStorage.setItem('tp-universe-ship', '"falcon"');
  window.__tpKeepFrames = true;
  const t = window.location.hash.startsWith('#/universe') && setInterval(() => ((window.__universeDebug?.renderer.domElement.parentElement ?? window.document.querySelector('[data-gl]'))?.dataset.gl === 'on' ? clearInterval(t) : (window.__glOff = window.performance.now() / 1000)), 250); // (the canvas last seen hidden: lib/endless-first.mjs)
}, QUALITY);
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e.message ?? e)));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));

let failed = 0;
const fail = (what) => {
  failed++;
  console.log(`FAIL ${what}`);
};
// a step's row, on the page it ran on (the route's, or one of its own): lib/endless-rows.mjs
const { record, rows } = rowsOf({ page, fail, quality: QUALITY });
const until = (fn, arg, timeout = 240000) =>
  page
    .waitForFunction(fn, arg, { timeout, polling: 500 })
    .then(() => true)
    .catch(() => false);
const step = async (name, go, arrived, arg, more = {}) => {
  await page.evaluate(() => window.__universeDebug.farStars.pops()); // (counted from here)
  if (go) await page.evaluate(go, arg);
  const ok = await until(arrived);
  if (!ok) return fail(`${name}: never arrived`);
  await page.waitForTimeout(1500);
  return record(name, page, more);
};

// A trip to a generated place, waited for till the ship is still at the
// place's own park as it is now (a system parks in a gap past its planets'
// bands, so never a distance from its star). Both legs go to systems, which
// don't move.
const leg = async (id, drive) => {
  if (!(await until((id) => Boolean(window.__universeDebug.places.resolve(id)), id, 300000))) return fail(`travel: ${id} never loaded`);
  const from = await page.evaluate(() => {
    const s = window.__universeDebug.state.ship;
    return { at: [s.x, s.z], t0: window.__universe().t };
  });
  if (!(await page.evaluate(([id, drive]) => window.__universeDebug.travel(id, drive), [id, drive]))) return fail(`travel: ${id} by ${drive} wouldn't go`);
  const there = await until(
    ([id, from]) => {
      const d = window.__universeDebug;
      const u = window.__universe();
      if (d.state.auto || d.state.jump) return false;
      const p = d.places.parkAt(id, from.at, from.t0, u.t);
      const s = d.state.ship;
      return Boolean(p) && Math.hypot(s.x - p.x, s.y - p.y, s.z - p.z) <= 1;
    },
    [id, from],
    300000,
  );
  if (!there) return fail(`travel: never parked at ${id} by ${drive}`);
  const s = await page.evaluate(() => window.__universeDebug.state.ship);
  console.log(`travel    ${id} by ${drive}: parked at ${[s.x, s.y, s.z].map(Math.round)}`);
  // (and known from now on as a place you've been: the scene's chart, lane 6b)
  if (!(await until((id) => window.__universeDebug.charted.known().some((k) => k.id === id && k.how === 'visited'), id, 30000))) fail(`travel: ${id} isn't among the places known as visited`);
  const seen = await onChart(page); // (and the ship on the nav map's chart there)
  console.log(`travel    ${id}: ${JSON.stringify({ map: seen.map })}`);
  if (seen.why) fail(`travel: at ${id}, ${seen.why}`);
};
// a planet moves: the way-to-go marker shows it on the way, and once there
// the ship is carried with it, still at its park 30 s on
const planetLeg = async () => {
  const id = 'E:1,0:0:0';
  if (!(await until((id) => Boolean(window.__universeDebug.places.resolve(id)), id, 300000))) return fail(`travel: ${id} never loaded`);
  await page.evaluate((id) => {
    const d = window.__universeDebug;
    const p = d.places.resolve(id);
    d.teleport(p.at[0] + 1500, p.at[1], p.at[2], Math.PI / 2, 0);
  }, id);
  const from = await page.evaluate(() => {
    const s = window.__universeDebug.state.ship;
    return { at: [s.x, s.z], t0: window.__universe().t };
  });
  if (!(await page.evaluate((id) => window.__universeDebug.travel(id, 'super'), id))) return fail(`travel: ${id} wouldn't go`);
  const name = await page.evaluate((id) => window.__universeDebug.places.resolve(id).name, id);
  const marked = await until(
    (name) => {
      const nav = window.document.querySelector('.universe-nav[data-on]');
      return Boolean(nav) && window.document.querySelector('.universe-nav-name')?.textContent === name;
    },
    name,
    120000,
  );
  if (!marked) fail(`travel: the way-to-go marker never showed ${name}`);
  const parked = ([id, from]) => {
    const d = window.__universeDebug;
    const u = window.__universe();
    if (d.state.auto || d.state.jump || u.place !== id) return false;
    const p = d.places.parkAt(id, from.at, from.t0, u.t);
    const s = d.state.ship;
    return Boolean(p) && Math.hypot(s.x - p.x, s.y - p.y, s.z - p.z) <= 1;
  };
  if (!(await until(parked, [id, from], 300000))) return fail(`travel: never parked at the planet ${id}`);
  const t1 = await page.evaluate(() => window.__universe().t);
  await until((t1) => window.__universe().t >= t1 + 30, t1, 120000);
  const still = await page.evaluate(parked, [id, from]);
  if (!still) fail(`travel: left behind by the planet ${id} within 30 s`);
  else console.log(`travel    ${id} by super: parked and carried 30 s`);
};
const HANGAR = '.hangar-panel, .hud-pause'; // (the Hangar's panel, or the flight menu it's a page of while a ship flies)
const dockStep = async () => {
  if (!(await until(() => window.__universeDebug.places.stations().length > 0, null, 300000))) return fail('dock: no station loaded');
  const st = await page.evaluate(() => window.__universeDebug.places.stations()[0]);
  // (a step before may have left the ship docked, the trader's leg at this very station: 4,000 off first, as
  // that leg goes, so this trip ends in a dock of its own and opens the Hangar)
  if (await page.evaluate(() => window.__universe().docked !== null)) {
    await page.evaluate(() => {
      const d = window.__universeDebug;
      const s = d.state.ship;
      d.teleport(s.x + 4000, s.y, s.z, s.heading, 0);
    });
    if (!(await until(() => window.__universe().docked === null, null, 120000))) return fail('dock: still docked 4,000 off, before the trip');
  }
  if (!(await page.evaluate((id) => window.__universeDebug.travel(id, 'hyper'), st.id))) return fail(`dock: ${st.id} wouldn't go`);
  if (!(await until((id) => window.__universe().docked === id, st.id, 300000))) return fail(`dock: never docked at ${st.id}`);
  const out = join(ROOT, 'docs/superpowers/evidence/endless-universe-lane-3');
  mkdirSync(out, { recursive: true });
  // (a trip that ended at the station opens the Hangar on its shipyard, once: flying, the page is quiet and it's
  // the flight menu's Shipyard page, the Hangar panel's with no ship flying. Escape shuts it and it stays shut)
  const yard = await until(() => Boolean(window.document.querySelector('.hangar-panel .hangar-body[data-tab="shipyard"], .hud-pause .hangar-body[data-tab="shipyard"]')), null, 60000);
  await page.screenshot({ path: join(out, 'dock.jpg'), type: 'jpeg', quality: 80 }); // (the shot shows the Hangar the dock opened)
  console.log(`dock      docked at ${st.name} (${st.id})`);
  if (!yard) fail('dock: the Hangar never opened on its shipyard');
  else {
    await page.keyboard.press('Escape');
    if (!(await until((sel) => !window.document.querySelector(sel), HANGAR, 30000))) fail('dock: Escape left the Hangar open');
    for (let i = 0; i < 20; i++) {
      if (await page.evaluate((sel) => Boolean(window.document.querySelector(sel)), HANGAR)) {
        fail('dock: the Hangar opened again');
        break;
      }
      await page.waitForTimeout(250);
    }
    if ((await page.evaluate(() => window.__universe().docked)) !== st.id) fail('dock: no longer docked after Escape');
  }
  await page.evaluate(() => {
    const d = window.__universeDebug;
    const s = d.state.ship;
    d.teleport(s.x + 400, s.y, s.z, s.heading, 0);
  });
  if (!(await until(() => window.__universe().docked === null, null, 120000))) fail('dock: still docked 400 off');
};
const EVIDENCE = join(ROOT, 'docs/superpowers/evidence/endless-universe-lane-3');
const PLOTTING = 'Plotting a course…';
const FLAT = 'Out in the endless universe. Fly here in 3D.';
// a page of its own, as a fresh visitor with a ship (and anything else set before it loads)
const freshPage = async (more = {}, opts = {}) => {
  const c = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1, ...opts });
  await c.addInitScript(
    ([q, more]) => {
      window.localStorage.setItem('tp-intro', '1');
      window.localStorage.setItem('tp-start', '"universe"');
      window.localStorage.setItem('tp-quality', q);
      window.localStorage.setItem('tp-universe-ship', '"falcon"');
      for (const [k, v] of Object.entries(more)) window.localStorage.setItem(k, v);
    },
    [QUALITY, more],
  );
  const p = await c.newPage();
  p.on('pageerror', (e) => errors.push(String(e.message ?? e)));
  p.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  return p;
};
const waitOn = (p, fn, arg, timeout = 300000) =>
  p
    .waitForFunction(fn, arg, { timeout, polling: 500 })
    .then(() => true)
    .catch(() => false);
const title = () => window.document.querySelector('.universe-panel .universe-title')?.textContent ?? null;
// (the route's own page parked, so a fresh page's scene isn't drawn beside it in software)
let parked = false;
const quiet = async () => {
  if (parked) return;
  parked = true;
  await page.goto('about:blank');
};
// (a ship flying, the page is quiet: a card is on the flight menu's Map tab, opened last: ./lib/endless-first.mjs)
const menuCard = (p) => openMenuCard(p, { waitOn });
const linkStep = async () => {
  const id = 'E:1,0:0:0';
  await quiet();
  const p = await freshPage();
  await p.goto(`${base}/?quality=${QUALITY}#/universe/${id}`, { waitUntil: 'domcontentloaded', timeout: 180000 });
  // (the name once the scene knows the place: its sector loaded round the ship, or fetched for the link)
  if (!(await waitOn(p, (id) => Boolean(window.__universeDebug?.places.resolve(id)), id))) return fail(`link: ${id} never found`);
  const name = await p.evaluate((id) => window.__universeDebug.places.resolve(id).name, id);
  if (!(await waitOn(p, (id) => window.__universe?.().place === id, id))) return fail(`link: never at ${id}`);
  // (its row first, lane 4c's: the menu open offline holds the scene still and takes no M, so the nav map wouldn't open)
  await record('link', p);
  if (!(await menuCard(p))) return fail('link: no card (the flight menu’s Map tab never came)');
  const carded = ([id, name]) => window.document.querySelector('.hud-pause .universe-panel .universe-title')?.textContent === name && window.__universe().place === id;
  if (!(await waitOn(p, carded, [id, name], 60000))) return fail(`link: at ${id}, but no card for ${name} on the menu’s Map tab`);
  mkdirSync(EVIDENCE, { recursive: true });
  await p.screenshot({ path: join(EVIDENCE, 'card.jpg'), type: 'jpeg', quality: 80 });
  console.log(`link      ${id}: started at ${name}, its card on the flight menu’s Map tab`);
  // (a place that isn't there: the card goes, it doesn't wait for ever)
  await p.goto(`${base}/?quality=${QUALITY}#/universe/E:1,0:0:99`, { waitUntil: 'domcontentloaded', timeout: 180000 });
  await p.reload({ waitUntil: 'domcontentloaded', timeout: 180000 });
  const up = await waitOn(p, () => typeof window.__universe === 'function' && Boolean(window.__universe().ship && window.__universeDebug?.state?.model), null);
  if (!up) fail('link: E:1,0:0:99: the map never came up');
  else if (!(await menuCard(p))) fail('link: E:1,0:0:99: the flight menu’s Map tab never came');
  else if (!(await waitOn(p, (plotting) => window.document.querySelector('.hud-pause .universe-panel .universe-title')?.textContent !== plotting, PLOTTING))) fail('link: E:1,0:0:99 stuck plotting');
  await p.context().close();
};
const flatStep = async () => {
  const id = 'E:1,0:0:0';
  await quiet();
  const p = await freshPage({ 'tp-3d': 'off' });
  await p.goto(`${base}/?quality=${QUALITY}#/universe/${id}`, { waitUntil: 'domcontentloaded', timeout: 180000 });
  const ok = await waitOn(p, ([id, flat]) => Boolean(window.document.querySelector('.universe-flat')) && window.document.querySelector('.universe-panel .universe-title')?.textContent === id && window.document.querySelector('.universe-panel')?.textContent.includes(flat), [id, FLAT], 120000);
  if (!ok) return fail('flat: no plain card with 3D off');
  for (let i = 0; i < 20; i++) {
    if ((await p.evaluate(title)) === PLOTTING) return fail('flat: plotting with no scene');
    await p.waitForTimeout(1000);
  }
  mkdirSync(EVIDENCE, { recursive: true });
  await p.screenshot({ path: join(EVIDENCE, 'card-flat.jpg'), type: 'jpeg', quality: 80 });
  console.log(`flat      ${id}: a plain card with 3D off, no wait`);
  await p.context().close();
};
const terminalStep = async () => {
  await quiet();
  const p = await freshPage();
  await p.goto(`${base}/#/terminal`, { waitUntil: 'domcontentloaded', timeout: 180000 });
  const cdp = await p.context().newCDPSession(p);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  // (the tasks from the command to the terminal's own navigation to the universe, 400 ms on: the
  // universe page's load after it is another page's, not the terminal's)
  await p.evaluate(() => {
    window.__tasks = [];
    window.__navAt = Infinity;
    const mark = () => (window.__navAt = Math.min(window.__navAt, window.performance.now()));
    window.addEventListener('hashchange', mark);
    for (const k of ['pushState', 'replaceState']) {
      const was = window.history[k].bind(window.history);
      window.history[k] = (...a) => (mark(), was(...a));
    }
    new window.PerformanceObserver((l) => window.__tasks.push(...l.getEntries().map((e) => [e.startTime, e.duration]))).observe({ type: 'longtask', buffered: false });
  });
  const input = p.locator('input').first();
  await input.waitFor({ timeout: 120000 });
  await input.fill('fly E:9,0:0');
  await p.evaluate(() => (window.__from = window.performance.now())); // (from the command on: the page's own start is behind it)
  await input.press('Enter');
  if (!(await waitOn(p, () => window.document.body.textContent.includes('Setting course for'), null, 120000))) return fail('terminal: no course set for E:9,0:0');
  await waitOn(p, () => window.__navAt < Infinity, null, 30000);
  await p.waitForTimeout(500); // (a task's entry comes after it ends)
  const ms = await p.evaluate(() => window.__tasks.filter(([at, d]) => at + d >= window.__from && at < window.__navAt).reduce((m, [, d]) => Math.max(m, d), 0));
  console.log(`terminal  fly E:9,0:0 at 4× throttling: longest task ${Math.round(ms)} ms`);
  if (ms > 1500) fail(`terminal: a ${Math.round(ms)} ms task`);
  await p.context().close();
};
const pickStep = async () => {
  const id = 'E:1,0:0';
  await page.evaluate(() => window.__universeDebug.teleport(61000, 0, 0, -Math.PI / 2, 0));
  if (!(await until((id) => Boolean(window.__universeDebug.places.resolve(id)), id, 300000))) return fail(`pick: ${id} never loaded`);
  // (inside its reach, on +z, facing the star: heading 0 looks along −z)
  const name = await page.evaluate((id) => {
    const d = window.__universeDebug;
    const sys = d.places.resolve(id);
    d.teleport(sys.at[0], sys.at[1], sys.at[2] + sys.src.row.reach * 0.6, 0, 0);
    d.state.yaw = 0; // (the map turned back square to the ship, as an arrival leaves it: a step before may have turned it)
    return sys.name;
  }, id);
  const tagged = await until(
    (name) => [...window.document.querySelectorAll('.universe-place-tag[data-on] b')].some((b) => b.textContent === name),
    name,
    300000,
  );
  if (!tagged) return fail(`pick: no name tag for ${name}`);
  // (the camera eases round to the ship’s new heading over a second or so, the map’s yaw with it:
  // the click waits till the star’s point holds still, or it lands where the star was)
  const settled = await until(
    (id) => {
      const d = window.__universeDebug;
      const p = d.places.screen(id);
      const was = window.__pickWas;
      window.__pickWas = p && [p.x, p.y];
      return Boolean(p && was && Math.hypot(p.x - was[0], p.y - was[1]) < 1);
    },
    id,
    30000,
  );
  if (!settled) return fail(`pick: ${name}'s point never held still`);
  const pt = await page.evaluate((id) => {
    const d = window.__universeDebug;
    const p = d.places.screen(id);
    const r = d.renderer.domElement.getBoundingClientRect(); // (its points are the canvas's own)
    return p && { x: r.left + p.x, y: r.top + p.y, z: p.z };
  }, id);
  if (!pt || !(pt.z > 0)) return fail(`pick: ${id} isn't on screen`);
  // (a click on the flight, not on the panel or a tag over it)
  const over = await page.evaluate(([x, y]) => window.document.elementFromPoint(x, y)?.tagName ?? null, [pt.x, pt.y]);
  if (over !== 'CANVAS') return fail(`pick: ${name}'s point is under ${over}, not the canvas`);
  await page.mouse.click(pt.x, pt.y);
  if (!(await until((id) => (window.__universeDebug.state.auto?.id ?? window.__universeDebug.state.jump?.id) === id, id, 60000))) return fail(`pick: a click on ${name} didn't fly there`);
  const out = join(ROOT, 'docs/superpowers/evidence/endless-universe-lane-3');
  mkdirSync(out, { recursive: true });
  await page.screenshot({ path: join(out, 'pick.jpg'), type: 'jpeg', quality: 80 });
  console.log(`pick      ${name} tagged, and a click flies there`);
};
// Every kind of event forced where a check forces it, one at a time: there
// (lane 2's teleport, the sectors round it loaded, and out in generated space
// its system built and lit), forced (the dev hook, for the spot's side), till
// it's going (registered, or its own sign), shot, and cleared. A wait gives up
// after 30 s of the scene's clock or 120 s of the wall's, whichever first.
const eventsStep = async () => {
  const kinds = KINDS_ASKED ?? (await page.evaluate(() => window.__universeDebug.events.kinds()));
  mkdirSync(SHOTS, { recursive: true });
  const clock = () => page.evaluate(() => window.__universeDebug.state.clock);
  // (true once fn says so; false after 30 s of the scene's clock or 120 s of the wall's)
  const capped = async (fn, arg) => {
    const c0 = await clock();
    const t0 = Date.now();
    for (;;) {
      if (await page.evaluate(fn, arg)) return true;
      if ((await clock()) > c0 + 30 || Date.now() - t0 > 120000) return false;
      await page.waitForTimeout(500);
    }
  };
  // what says each is going: registered, or its own sign
  const going = (kind) => {
    const d = window.__universeDebug;
    if (d.events.running().some((r) => r.kind === kind)) return true;
    const sign = { rift: () => Boolean(d.pieces.riftAt), leviathan: () => d.leviathans.busy, meteors: () => d.meteors.count > 0, minefield: () => d.mines.count > 0, escort: () => Boolean(d.escort()), eclipse: () => Boolean(d.eclipse()) }[kind];
    return Boolean(sign?.());
  };
  console.log(`events    ${kinds.length} kinds: ${kinds.join(', ')}`);
  for (const kind of kinds) {
    const spot = await page.evaluate((kind) => window.__universeDebug.events.spotFor(kind), kind);
    if (!spot) {
      fail(`events: ${kind}: no spot`);
      continue;
    }
    const c0 = await clock();
    await page.evaluate((p) => window.__universeDebug.teleport(p.x, p.y, p.z, p.heading, 0), spot);
    // (its sectors round it, a frame on, and out there what's round it gathered and the system beside it built
    // and lighting it; a spot out between the systems, 2,000 past the nearest's reach, as a wreck's can be, has none)
    const there = await until(
      ([p, c0]) => {
        const d = window.__universeDebug;
        if (d.expanse.loaded().length < 27 || d.state.clock <= c0) return false;
        if (!p.out) return true;
        const n = d.expanse.nearestSystem([p.x, p.y, p.z]);
        const beside = n && n.dist - (n.system.reach ?? 0) <= 2000;
        return Boolean(n) && (!beside || d.expanse.stars().some((s) => s.id === n.system.id)) && d.events.zones().length > 0;
      },
      [spot, c0],
      300000,
    );
    if (!there) {
      fail(`events: ${kind}: never got there (${JSON.stringify(spot)})`);
      continue;
    }
    // (a forced one registers as it's forced: most are going at once, read before a frame can end them)
    const { started, registered, ids } = await page.evaluate(([kind, side]) => {
      const d = window.__universeDebug;
      d.state.shield = 100;
      const started = d.happen(kind, side ? { side } : undefined);
      const on = d.events.running();
      return { started, registered: on.some((r) => r.kind === kind), ids: on.map((r) => r.id) };
    }, [kind, spot.side]);
    const on = registered || (await capped(going, kind));
    const here = await page.evaluate(() => {
      const h = window.__universeDebug.events.here();
      return { system: h.system?.id ?? null, holder: h.holder?.side ?? null, core: h.core };
    });
    const where = `out: ${spot.out}, side: ${spot.side ?? 'own'}, at ${[spot.x, spot.y, spot.z].map(Math.round)}, here ${JSON.stringify(here)}`;
    if (!on) {
      fail(`events: ${kind} never came (happen gave ${started}; ${where})`);
      await page.evaluate(() => window.__universeDebug.events.clear());
      continue;
    }
    const r = registered && (await page.evaluate((kind) => window.__universeDebug.events.running().find((x) => x.kind === kind) ?? null, kind));
    await page.screenshot({ path: join(SHOTS, `events-${kind}.jpg`), type: 'jpeg', quality: 80 });
    // (the sun the eclipse crosses)
    const sun = kind === 'eclipse' ? await page.evaluate(() => window.__universeDebug.eclipse()?.star?.id ?? null) : null;
    console.log(`event     ${kind.padEnd(10)} ok   ${where}${registered ? `, registered${r ? ` at ${r.at.map(Math.round)}` : ''}` : ', by its sign'}${sun ? `, across ${sun}` : ''}`);
    await flownLeg(kind, { page, fail, until, capped, shots: SHOTS }); // (into the rift or the wormhole, or to the trader's deal: lib/endless-flown.mjs)
    // (on a phone's budget nothing starts over it while it runs: one the director started before the force may be there too)
    const now = await page.evaluate(() => window.__universeDebug.events.running().map((r) => r.kind + '|' + r.id));
    const over = now.filter((x) => !ids.includes(x.split('|')[1]));
    if (QUALITY === 'low' && now.length > 1 && over.length) fail(`events: ${kind}: ${over.map((x) => x.split('|')[0])} started over it on low (${now.length} at once)`);
    // (cleared, and what it brought gone with it: the next one starts clean)
    await page.evaluate(() => {
      const d = window.__universeDebug;
      d.events.clear();
      d.hunters?.clear();
      d.meteors.clear();
      d.mines.clear();
      d.pieces.closeRift();
    });
    if (!(await capped(() => window.__universeDebug.events.running().length === 0, null))) fail(`events: ${kind} still registered after a clear`);
  }
};
// Something moves within 20 s of flying anywhere: see the top
const lifeStep = async () => {
  const places = await page.evaluate(() => {
    const d = window.__universeDebug;
    const s = d.state.ship;
    const systems = [...d.expanse.sectors().values()].flatMap((x) => x.systems ?? []);
    const off = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
    const gapOf = (p) => Math.min(...systems.map((y) => off(p, y.at) - y.reach));
    const nearest = (p) => systems.reduce((a, y) => (off(p, y.at) - y.reach < off(p, a.at) - a.reach ? y : a)).id;
    const away = (v) => Math.atan2(-v[0], -v[2]); // (the heading whose nose is along v: orient.js's forward)
    // (one held by a side, another side's first: the Falcon flies for the Star Wars side)
    const held = systems.filter((y) => ['federation', 'dea', 'empire'].includes(y.faction?.id)).sort((a, b) => (a.faction.id === 'empire') - (b.faction.id === 'empire') || off(a.at, [s.x, s.y, s.z]) - off(b.at, [s.x, s.y, s.z]))[0];
    const out = (v, by) => held.at.map((c, i) => c + v[i] * (held.reach + by));
    const dirs = [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, 1, 0], [0, -1, 0]];
    // (and the system it was picked by still the nearest a little way on: the ship flies on till something moves)
    const margin = (p) => {
      const g = systems.map((y) => off(p, y.at) - y.reach).sort((a, b) => a - b);
      return (g[1] ?? Infinity) - g[0];
    };
    const deep = dirs.map((v) => ({ v, at: out(v, 9000) })).find((o) => gapOf(o.at) >= 5000 && margin(o.at) >= 3000) ?? { v: [1, 0, 0], at: out([1, 0, 0], 9000) };
    return [
      { name: 'held', at: out([1, 0, 0], 500), heading: away([1, 0, 0]), system: held.id, faction: held.faction.id },
      { name: 'deep', at: deep.at, heading: away(deep.v), system: nearest(deep.at), gap: Math.round(gapOf(deep.at)) },
      { name: 'above', at: [0, 50000, 0], heading: 0 },
      { name: 'far', at: [1e7, 0, 0], heading: 0 },
      { name: 'home', at: [s.x, s.y, s.z], heading: away([s.x, 0, s.z]) }, // (out of the home system: the start faces the sun, and a boost at it can end in a crash whose way back undoes the next step's teleport)
    ];
  });
  const took = [];
  for (const p of places) {
    // (what was there before: nothing flying from before the teleport counts)
    const was = await page.evaluate((p) => {
      const d = window.__universeDebug;
      const was = { id: Math.max(0, ...d.traffic.groups.map((g) => g.id)), events: d.events.running().map((r) => r.id), skirmish: Boolean(d.skirmishes?.active), c0: d.state.clock };
      d.teleport(p.at[0], p.at[1], p.at[2], p.heading, 0);
      Object.assign(d.state.keys, { up: true, boost: true });
      return was;
    }, p);
    const t0 = Date.now();
    let moved = null;
    let checked = 0;
    let since = null; // (the newest group when the events first had the place: the ones after are its)
    const bad = new Set();
    for (;;) {
      const r = await page.evaluate((was) => {
        const d = window.__universeDebug;
        const s = d.state.ship;
        const life = d.events.life();
        const here = d.events.here();
        const groups = d.traffic.groups.filter((g) => g.id > was.id && g.lead && s && Math.hypot(g.lead[0] - s.x, g.lead[1] - s.y, g.lead[2] - s.z) <= 3000);
        return { clock: d.state.clock - was.c0, newest: Math.max(0, ...d.traffic.groups.map((g) => g.id)), groups: groups.map((g) => ({ id: g.id, kind: g.kind, everyday: !g.event, port: g.port })), events: d.events.running().filter((e) => !was.events.includes(e.id)).map((e) => e.kind), skirmish: Boolean(d.skirmishes?.active) && !was.skirmish, life: life && { system: life.system?.id ?? null, side: life.side?.id ?? null, kinds: life.side ? [...life.side.traffic, ...life.side.civil] : null }, holder: here.holder?.side ?? null };
      }, was);
      // (out there, the groups once the events have the place: the system's side's)
      const had = Boolean(p.system) && r.life?.system === p.system;
      if (had && since === null) since = r.newest;
      const theirs = had ? r.groups.filter((g) => g.everyday && g.id > since) : [];
      if (p.system) {
        for (const g of theirs) if (r.life.kinds && !r.life.kinds.includes(g.kind) && !bad.has(g.id)) bad.add(g.id) && fail(`life: at ${p.name}, a ${g.kind} flew for ${r.life.side}'s ${r.life.system}`);
        checked = Math.max(checked, theirs.length);
        if (p.name === 'held' && had && r.holder !== r.life.side) fail(`life: held by ${r.holder}, but ${r.life.side}'s ships fly`);
      }
      if (!moved && (r.groups.length || r.events.length || r.skirmish)) {
        moved = { clock: +r.clock.toFixed(2), groups: r.groups.length, events: r.events, skirmish: r.skirmish, life: r.life && { system: r.life.system, side: r.life.side }, holder: r.holder };
        await page.evaluate(() => Object.assign(window.__universeDebug.state.keys, { up: false, boost: false })); // (off the pulse drive: the place stays the place)
      }
      if (moved && (checked || !p.system)) break;
      if (moved ? r.clock > 60 || Date.now() - t0 > 900000 : r.clock > 20 || Date.now() - t0 > 600000) break;
      await page.waitForTimeout(500);
    }
    await page.evaluate(() => Object.assign(window.__universeDebug.state.keys, { up: false, boost: false }));
    if (!moved || moved.clock > 20) fail(`life: nothing moved within 20 s at ${p.name} (${p.at.map(Math.round)})`);
    else if (p.system && !checked) fail(`life: at ${p.name}, no group came once the events had the place`);
    took.push({ place: p.name, s: moved?.clock ?? null });
    console.log(`life      ${p.name.padEnd(6)} ${moved ? `${moved.clock} s` : 'NOTHING'} ${JSON.stringify({ at: p.at.map(Math.round), ...(p.system ? { system: p.system, faction: p.faction, gap: p.gap } : {}), ...moved, checked })}`);
  }
  console.log(`life      ${JSON.stringify(took)}`);
};
const travelStep = async () => {
  // (over the face into E:1,0 first, so its sector is loaded round the ship)
  await page.evaluate(() => window.__universeDebug.teleport(61000, 0, 0, -Math.PI / 2, 0));
  if (!(await until(() => Boolean(window.__universeDebug.places.resolve('E:1,0:0')), null, 300000))) return fail('travel: E:1,0 never loaded');
  await page.evaluate(() => {
    const d = window.__universeDebug;
    const sys = d.places.resolve('E:1,0:0');
    const span = sys.src.row.reach;
    d.teleport(sys.at[0] + span + 1500, sys.at[1], sys.at[2], Math.PI / 2, 0);
  });
  await leg('E:1,0:0', 'super');
  await leg('E:2,0:0', 'hyper');
  await planetLeg();
};

// into a generated system for a body of a kind (`dive`'s and `gas`'s, lane 5b's: ./lib/endless-gas.mjs)
const { findBody } = bodyFinder({ page, until });
// The route's own page back in the universe, in E:1,0 with its 27 sectors in, where a step
// before left it parked (a fresh page's step) or on another page; `again`, put back there
// wherever it is (--route's, before `life` and `fights`): whether it came
const inSpace = async (what, again = false) => {
  const on = await page.evaluate(() => window.location.hash.startsWith('#/universe'));
  if (on && !again) return true;
  if (!on) parked = false;
  if (!on) await page.goto(`${base}/?quality=${QUALITY}#/universe`, { waitUntil: 'domcontentloaded', timeout: 180000 });
  const up = await until(() => typeof window.__universe === 'function' && window.__universe().ship && window.__universeDebug?.state?.model, null, 300000);
  if (!up) fail(`${what}: the map never came back up`);
  else await page.evaluate(() => window.__universeDebug.teleport(61000, 0, 0, -Math.PI / 2, 0));
  const loaded = up && (await until(() => window.__universeDebug.expanse.sector() === 'E:1,0' && window.__universeDebug.expanse.loaded().length >= 27, null, 300000));
  if (up && !loaded) fail(`${what}: E:1,0 never loaded`);
  return loaded;
};
// planet flight: begin
// `dive`, `ground`, `back` and `weigh`: the planet flight's, on its island (./lib/fly-steps.mjs)
const flightSteps = flySteps({ page, until, fail, inSpace, findBody, browser, base, quality: QUALITY, errors, park: () => (parked = true), root: ROOT });
// planet flight: end

const loaded27 = () => window.__universeDebug.expanse.loaded().length >= 27;
let saved = null; // (the resume's save, for lane 3's link run again over it)
// Every step, in the script's own order (a run without --route keeps it): each records its row through
// `record`, or the runner records one after it (./lib/endless-route.mjs's runSteps)
const STEPS = {
  start: async () => {
    if (runs('start')) await startArrival({ page, freshPage, record, waitOn, fail, base, quality: QUALITY }); // (lane 4c's: a first visit's arrival)
    await step('start', null, loaded27, null, runs('start') ? {} : { own: false }); // (else its row is lane 2's alone, and the checklist says so)
  },
  'old-rim': () => step('old-rim', () => window.__universeDebug.teleport(47000, 0, 0, -Math.PI / 2, 0), () => window.__universeDebug.state.ship.x >= 46000 && window.__universeDebug.expanse.loaded().length >= 27),
  boundary: async () => {
    await page.evaluate(() => window.__universeDebug.teleport(53000, 0, 0, -Math.PI / 2, 0));
    await step('boundary', () => window.__universeDebug.teleport(61000, 0, 0, -Math.PI / 2, 0), () => window.__universeDebug.expanse.sector() === 'E:1,0' && window.__universeDebug.expanse.loaded().length >= 27);
  },
  system: () =>
    step(
      'system',
      () => {
        const d = window.__universeDebug;
        const s = d.state.ship;
        const n = d.expanse.nearestSystem([s.x, s.y, s.z]);
        const a = n.system.at;
        d.teleport(a[0], a[1] + n.system.reach * 0.3, a[2] + n.system.reach * 0.8, 0, -0.25);
      },
      () => window.__universeDebug.expanse.built().size > 0,
    ),
  climb: async () => {
    // the climb: 5,000 at a time, never pushed back down
    let lowest = Infinity;
    for (let y = 5000; y <= 50000; y += 5000) {
      await page.evaluate((y) => window.__universeDebug.teleport(0, y, 3000, 0, 0.6), y);
      await page.waitForTimeout(400);
      const at = await page.evaluate(() => window.__universeDebug.state.ship.y);
      if (at < y - 50) lowest = Math.min(lowest, at - y);
    }
    if (lowest < 0) fail(`climb: pushed back down by ${Math.round(-lowest)}`);
    await step('climb', null, loaded27);
  },
  map: () => mapStep({ page, fail, until, shots: SHOTS }), // (lane 6b's: ./lib/endless-map.mjs)
  gargantuan: async () => {
    // a gargantuan (lane 4a's): the nearest in the 3 × 3 × 3, from 15,000 past its edge, till its mesh is up
    const giant = await page.evaluate(() => {
      const s = window.__universeDebug.state.ship;
      let best = null;
      for (const sec of window.__universeDebug.expanse.sectors().values())
        for (const g of [...(sec.extras?.gargantuan ?? []), ...(sec.extras?.arrival ?? [])]) {
          const d = Math.hypot(g.at[0] - s.x, g.at[1] - s.y, g.at[2] - s.z);
          if (!best || d < best.d) best = { id: g.id, kind: g.kind, at: g.at, size: g.size, d };
        }
      return best;
    });
    if (!giant) return fail('gargantuan: none in the 3 × 3 × 3');
    const shown = (id) => {
      let on = false;
      window.__universeDebug.scene.traverse((o) => {
        if (o.name === `gargantuan:${id}` && o.visible) on = true;
      });
      return on;
    };
    const r = await step('gargantuan', (g) => window.__universeDebug.teleport(g.at[0], g.at[1], g.at[2] + g.size + 15000, 0, 0), () => window.__universeDebug.expanse.loaded().length >= 27, giant);
    if (r && !(await until(shown, giant.id, 120000))) fail(`gargantuan: ${giant.kind} ${giant.id} never built near`);
    else if (r) console.log(`          ${giant.kind} ${giant.id} built, ${Math.round(giant.d)} off at the start`);
  },
  kinds: () => kindsStep({ page, until, fail }), // (lane 4a's: ./lib/endless-things.mjs)
  act: () => actStep({ page, until, fail }),
  events: eventsStep,
  life: lifeStep,
  fights: () => fightsStep({ page, fail, until, shots: SHOTS }),
  travel: travelStep,
  dock: dockStep,
  pick: pickStep,
  home: () => homeStep({ page, step, until, fail }), // (lane 4c's: ./lib/endless-first.mjs)
  flat: flatStep,
  terminal: terminalStep,
  portal: () => portalStep({ page, freshPage, quiet, record, base, quality: QUALITY, fail, shots: SHOTS }), // (lane 4c's: ./lib/endless-first.mjs)
  resume: async () => (saved = await resumeStep({ quiet, freshPage, record, waitOn, menuCard, fail, base, quality: QUALITY })),
  mini: () => miniStep({ freshPage, quiet, waitOn, base, quality: QUALITY, fail }),
  link: async () => {
    await linkStep();
    await linkWithSave({ freshPage, quiet, waitOn, menuCard, base, quality: QUALITY, fail, saved }); // (lane 3's, again with a save behind it)
  },
  nebula: () => nebulaStep({ freshPage, quiet, record, waitOn, fail, base, quality: QUALITY }), // (lane 1's: ./lib/endless-first.mjs)
  dive: flightSteps.dive, // planet flight
  ground: flightSteps.ground, // planet flight
  back: flightSteps.back, // planet flight
  weigh: flightSteps.weigh, // planet flight
  gas: () => gasStep({ page, until, fail, inSpace, findBody }),
  arrival: () => arrivalStep({ freshPage, quiet, record, base, quality: QUALITY, fail, shots: SHOTS }),
};
const wanted = (s) => s === 'start' || (s === 'weigh' ? Boolean(ONLY?.includes('weigh')) : runs(s));
const NAMES = ROUTE_RUN ? ['start', ...order(ONLY).filter((s) => s !== 'start'), ...(ONLY?.includes('weigh') ? ['weigh'] : [])] : Object.keys(STEPS).filter(wanted);
// (the route's own page in the universe, with a scene: a row can be read off it)
const onRoute = () => page.evaluate(() => window.location.hash.startsWith('#/universe') && Boolean(window.__universeDebug?.farStars));
const before = async (name) => {
  const prep = prepFor(name, { route: ROUTE_RUN });
  if (prep) await inSpace(name, prep === 'e10');
  if (await onRoute().catch(() => false)) await page.evaluate(() => window.__universeDebug.farStars.pops()); // (a row's pops are its own step's)
};

try {
  const lost = [...missing(Object.keys(STEPS)), ...missing(Object.keys(STEPS), ONLY ?? [])];
  if (lost.length) throw new Error(`no such step in the check: ${lost.map((m) => (m.lane ? `${m.step} (lane ${m.lane}’s plan)` : m.step)).join(', ')}`);
  await page.goto(`${base}/?quality=${QUALITY}#/universe`, { waitUntil: 'domcontentloaded', timeout: 180000 });
  if (!(await until(() => typeof window.__universe === 'function' && window.__universe().ship && window.__universeDebug?.state?.model, null, 300000))) throw new Error('the map never came up');
  await runSteps(NAMES, { steps: STEPS, before, onRoute, record, fail, failed: () => failed, errors, rows, stop: !ROUTE_RUN });
} catch (e) {
  fail(String(e.message ?? e));
} finally {
  if (errors.length) fail(`errors: ${JSON.stringify(errors.slice(0, 8))}`);
  await browser.close();
  server?.kill();
}
const list = checklist(rows, { only: ONLY });
for (const line of [...rowLines(rows).map((l) => `row       ${l}`), ...checklistLines(list)]) console.log(line);
console.log(failed ? `${failed} failed` : ROUTE_RUN && !list.ok ? 'the checklist failed' : 'ok');
process.exit(failed || (ROUTE_RUN && !list.ok) ? 1 : 0);
