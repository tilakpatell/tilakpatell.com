/* global window */
// The endless universe flown in a browser, on a fixed route, checking what
// can't be checked in Node: that generated space comes in round the ship in
// every direction with nothing popping, that the old rim and a sector's face
// are crossed without a seam, that a generated system is built whole as the
// ship comes in, and that the ship climbs 50,000 straight up and is never
// turned back.
//
//   node scripts/universe-endless-check.mjs [--quality mid|low] [--url http://127.0.0.1:5173] [--only a,b] [--events a,b] [--shots dir]
//
// Steps, each waited for on a condition, never a time: `start` (the default
// start with a ship), `old-rim` (from inside where the rim was to past it, on
// the pulse drive), `boundary` (across x = 60,000, till the new face is in),
// `system` (into the nearest generated system, till it's built whole) and
// `climb` (up to 50,000 above home, a few thousand a step), `gargantuan` (to
// 15,000 past the edge of the nearest, till its mesh is built), `kinds` (a
// sweep of every kind of thing drawn near, lane 4a's, each from inside its
// reach till its drawer shows it) and `act` (E at debris salvages it, an ion
// storm drains the shields), then `travel`
// (super speed to a generated system and the jump to one in the next sector,
// each waited for till the ship is at the place's own park, then a planet,
// which moves, carried at its park for 30 s of the wall clock) and `dock`
// (the jump to the nearest station, docked, shot, and off again) and `pick`
// (inside a generated system facing its star: its name tag shows, and a
// click on the star flies there), then on fresh pages `link` (a link to a
// generated planet starts there with its card), `flat` (the same with 3D
// off: a plain card, never a wait for ever) and `terminal` (`fly E:9,0:0`,
// its one sector made on the terminal's page, timed at 4× CPU throttling).
// `dock` also waits for the hangar to open on its shipyard and stay shut
// after Escape. `events` (lane 4b's) forces each kind of event where a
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
// its orbit, facing it) and `gas` (back in the universe,
// the nearest giant flown at: the ship turned back out of its air with its
// line, and the page stays). `weigh` runs only when `--only` names it: what a
// phone downloads to fly a generated planet and then walk it, in MB.
// `--only a,b` runs `start` and then only the steps named. Each records the
// pops (the far layer's: a disc from nothing to whole in a frame), the
// Expanse's own time a frame, the draw calls and triangles, the places within
// 9,000 and the nearest (generated, and the site's own stations, worlds and
// wonders), and the page's errors.
//
// Exit 1 on a pop over 4 px, an error, a step that never arrives, fewer than
// three places within 9,000 or none within 6,000 (the spec's numbers), or the
// ship pushed back down on the climb. The Expanse's time is printed, not
// judged: headless Chromium draws in software here, so it says little of a
// real chip (its budget is universe/budget.js's `expanseMs`).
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
import { flownLeg } from './lib/endless-flown.mjs';
import { flySteps } from './lib/fly-steps.mjs'; // planet flight

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const QUALITY = arg('quality', 'mid');
const ONLY = arg('only', null)?.split(',') ?? null;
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
const until = (fn, arg, timeout = 240000) =>
  page
    .waitForFunction(fn, arg, { timeout, polling: 500 })
    .then(() => true)
    .catch(() => false);
const read = () =>
  page.evaluate(() => {
    const d = window.__universeDebug;
    const ex = d.expanse;
    const s = d.state.ship;
    const here = s ? [s.x, s.y, s.z] : [0, 0, 0];
    // (the places round the ship: the generated ones, and the site's own, its stations, worlds and wonders)
    const around = ex.around(here, 9000);
    const own = [...d.planets.map((p) => p.group.position.toArray()), ...d.wonders.map((w) => w.at)];
    for (const p of own) {
      const dist = Math.hypot(p[0] - here[0], p[1] - here[1], p[2] - here[2]);
      if (dist <= 9000) around.count++;
      around.nearest = Math.min(around.nearest, dist);
    }
    return { at: here.map(Math.round), sector: ex.sector(), loaded: ex.loaded().length, built: [...ex.built()], workMs: +ex.workMs().toFixed(2), discs: d.farStars.discs.count(), calls: d.renderer.info.render.calls, tris: d.renderer.info.render.triangles, around, pops: d.farStars.pops() };
  });
const step = async (name, go, arrived, arg) => {
  await page.evaluate(() => window.__universeDebug.farStars.pops()); // (counted from here)
  if (go) await page.evaluate(go, arg);
  const ok = await until(arrived);
  if (!ok) return fail(`${name}: never arrived`);
  await page.waitForTimeout(1500);
  const r = await read();
  console.log(`${name.padEnd(9)} ${JSON.stringify(r)}`);
  if (r.pops.px > 4) fail(`${name}: a pop of ${Math.round(r.pops.px)} px`);
  if (r.around.count < 3) fail(`${name}: ${r.around.count} places within 9,000 (want 3)`);
  if (r.around.nearest > 6000) fail(`${name}: the nearest place is ${Math.round(r.around.nearest)} off (want 6,000 or less)`);
  return r;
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
const dockStep = async () => {
  if (!(await until(() => window.__universeDebug.places.stations().length > 0, null, 300000))) return fail('dock: no station loaded');
  const st = await page.evaluate(() => window.__universeDebug.places.stations()[0]);
  if (!(await page.evaluate((id) => window.__universeDebug.travel(id, 'hyper'), st.id))) return fail(`dock: ${st.id} wouldn't go`);
  if (!(await until((id) => window.__universe().docked === id, st.id, 300000))) return fail(`dock: never docked at ${st.id}`);
  const out = join(ROOT, 'docs/superpowers/evidence/endless-universe-lane-3');
  mkdirSync(out, { recursive: true });
  await until(() => Boolean(window.document.querySelector('.hangar-panel')), null, 30000); // (the shot shows the hangar the dock opened)
  await page.screenshot({ path: join(out, 'dock.jpg'), type: 'jpeg', quality: 80 });
  console.log(`dock      docked at ${st.name} (${st.id})`);
  // (a trip that ended at the station opens the hangar on its shipyard, once: Escape shuts it and it stays shut)
  if (!(await until(() => Boolean(window.document.querySelector('.hangar-panel .hangar-body[data-tab="shipyard"]')), null, 60000))) fail('dock: the hangar never opened');
  else {
    await page.keyboard.press('Escape');
    if (!(await until(() => !window.document.querySelector('.hangar-panel'), null, 30000))) fail('dock: Escape left the hangar open');
    for (let i = 0; i < 20; i++) {
      if (await page.evaluate(() => Boolean(window.document.querySelector('.hangar-panel')))) {
        fail('dock: the hangar opened again');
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
const freshPage = async (more = {}) => {
  const c = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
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
const linkStep = async () => {
  const id = 'E:1,0:0:0';
  await quiet();
  const p = await freshPage();
  await p.goto(`${base}/?quality=${QUALITY}#/universe/${id}`, { waitUntil: 'domcontentloaded', timeout: 180000 });
  if (!(await waitOn(p, ([plotting]) => {
    const t = window.document.querySelector('.universe-panel .universe-title')?.textContent;
    return Boolean(t) && (t === plotting || Boolean(window.__universeDebug?.places.resolve('E:1,0:0:0')));
  }, [PLOTTING]))) return fail('link: no card');
  // (the name once the scene knows the place: its sector loaded round the ship, or fetched for the link)
  if (!(await waitOn(p, (id) => Boolean(window.__universeDebug?.places.resolve(id)), id))) return fail(`link: ${id} never found`);
  const name = await p.evaluate((id) => window.__universeDebug.places.resolve(id).name, id);
  if (!(await waitOn(p, ([id, name]) => window.document.querySelector('.universe-panel .universe-title')?.textContent === name && window.__universe?.().place === id, [id, name]))) return fail(`link: never at ${id} with its card`);
  mkdirSync(EVIDENCE, { recursive: true });
  await p.screenshot({ path: join(EVIDENCE, 'card.jpg'), type: 'jpeg', quality: 80 });
  console.log(`link      ${id}: started at ${name}, its card up`);
  // (a place that isn't there: the card goes, it doesn't wait for ever)
  await p.goto(`${base}/?quality=${QUALITY}#/universe/E:1,0:0:99`, { waitUntil: 'domcontentloaded', timeout: 180000 });
  await p.reload({ waitUntil: 'domcontentloaded', timeout: 180000 });
  if (!(await waitOn(p, (plotting) => typeof window.__universe === 'function' && window.document.querySelector('.universe-panel .universe-title')?.textContent !== plotting, PLOTTING))) fail('link: E:1,0:0:99 stuck plotting');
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
      { name: 'home', at: [s.x, s.y, s.z], heading: s.heading },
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

// Into the k-th nearest generated system of those loaded round the ship (0, the nearest), as
// the `system` step goes into the nearest, and wait till it's built whole and its orbit maps
// are in; then what the landing finds there (`nearest(kind)`). Its id, and that find.
const intoSystem = async (k, kind) => {
  const id = await page.evaluate((k) => {
    const d = window.__universeDebug;
    const s = d.state.ship;
    const all = [];
    for (const sec of d.expanse.sectors().values()) for (const sys of sec.systems) all.push({ sys, dist: Math.hypot(sys.at[0] - s.x, sys.at[1] - s.y, sys.at[2] - s.z) });
    all.sort((a, b) => a.dist - b.dist);
    const sys = all[k]?.sys;
    if (!sys) return null;
    d.teleport(sys.at[0], sys.at[1] + sys.reach * 0.3, sys.at[2] + sys.reach * 0.8, 0, -0.25);
    return sys.id;
  }, k);
  if (!id) return { id: null, found: null };
  const built = await until((id) => window.__universeDebug.expanse.built().has(id) && window.__universeDebug.landing.pending() === 0, id, 300000);
  if (!built) return { id, found: null };
  return { id, found: await page.evaluate((kind) => window.__universeDebug.landing.nearest(kind), kind) };
};
// up to five systems, nearest first, till one has a body of the kind; the ids tried
const findBody = async (kind) => {
  const tried = [];
  for (let k = 0; k < 5; k++) {
    const { id, found } = await intoSystem(k, kind);
    if (!id) break;
    tried.push(id);
    if (found) return { found, tried };
  }
  return { found: null, tried };
};
// The route's own page back in the universe, in E:1,0 with its 27 sectors in, where a step
// before left it parked (a fresh page's step) or on another page: whether it came
const inSpace = async (what) => {
  if (await page.evaluate(() => window.location.hash.startsWith('#/universe'))) return true;
  parked = false;
  await page.goto(`${base}/?quality=${QUALITY}#/universe`, { waitUntil: 'domcontentloaded', timeout: 180000 });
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
// `gas`: back in the universe, inside a generated system, the nearest giant flown at under
// power (W held till it's turned). Its air turns the ship back out with its line, the page
// stays, and the ship stays out of its air.
const gasStep = async () => {
  if (!(await inSpace('gas'))) return;
  const { found: id, tried } = await findBody('gas');
  if (!id) return fail(`gas: no giant in ${tried.join(', ') || 'any system loaded'}`);
  if (!(await page.evaluate((id) => window.__universeDebug.landing.diveAt(id), id))) return fail(`gas: ${id} wouldn't take the ship`);
  await page.keyboard.down('w');
  const turned = await until((id) => window.__universeDebug.landing.state().turned === id, id, 300000);
  await page.keyboard.up('w');
  if (!turned) return fail(`gas: never turned back from ${id}`);
  // (thirty frames on: the page still the universe's, the ship still out of the giant's air)
  const held = await page.evaluate(
    (id) =>
      new Promise((done) => {
        let n = 0;
        let worst = Infinity;
        const look = () => {
          const d = window.__universeDebug;
          const b = d?.landing.ball(id);
          const s = d?.state.ship;
          if (!window.location.hash.startsWith('#/universe') || !b || !s) return done({ ok: false, n, hash: window.location.hash });
          worst = Math.min(worst, Math.hypot(s.x - b.at[0], s.y - b.at[1], s.z - b.at[2]) / (b.r * 1.2));
          if (++n >= 30) return done({ ok: worst >= 1, n, worst });
          window.requestAnimationFrame(look);
        };
        window.requestAnimationFrame(look);
      }),
    id,
  );
  if (!held.ok) return fail(`gas: ${JSON.stringify(held)}`);
  console.log(`gas       ${id}: turned back, and out of its air for ${held.n} frames (at ${held.worst.toFixed(2)} of its air's top at the nearest)`);
};

try {
  await page.goto(`${base}/?quality=${QUALITY}#/universe`, { waitUntil: 'domcontentloaded', timeout: 180000 });
  if (!(await until(() => typeof window.__universe === 'function' && window.__universe().ship && window.__universeDebug?.state?.model, null, 300000))) throw new Error('the map never came up');
  const loaded27 = () => window.__universeDebug.expanse.loaded().length >= 27;
  await step('start', null, loaded27);
  if (runs('old-rim')) await step('old-rim', () => window.__universeDebug.teleport(47000, 0, 0, -Math.PI / 2, 0), () => window.__universeDebug.state.ship.x >= 46000 && window.__universeDebug.expanse.loaded().length >= 27);
  if (runs('boundary')) await page.evaluate(() => window.__universeDebug.teleport(53000, 0, 0, -Math.PI / 2, 0));
  if (runs('boundary')) await step('boundary', () => window.__universeDebug.teleport(61000, 0, 0, -Math.PI / 2, 0), () => window.__universeDebug.expanse.sector() === 'E:1,0' && window.__universeDebug.expanse.loaded().length >= 27);
  if (runs('system')) await step(
    'system',
    () => {
      const d = window.__universeDebug;
      const s = d.state.ship;
      const n = d.expanse.nearestSystem([s.x, s.y, s.z]);
      const a = n.system.at;
      d.teleport(a[0], a[1] + n.system.reach * 0.3, a[2] + n.system.reach * 0.8, 0, -0.25);
    },
    () => window.__universeDebug.expanse.built().size > 0,
  );
  if (runs('climb')) {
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
  }
  if (runs('gargantuan')) {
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
    if (!giant) fail('gargantuan: none in the 3 × 3 × 3');
    else {
      const shown = (id) => {
        let on = false;
        window.__universeDebug.scene.traverse((o) => {
          if (o.name === `gargantuan:${id}` && o.visible) on = true;
        });
        return on;
      };
      const r = await step(
        'gargantuan',
        (g) => window.__universeDebug.teleport(g.at[0], g.at[1], g.at[2] + g.size + 15000, 0, 0),
        () => window.__universeDebug.expanse.loaded().length >= 27,
        giant,
      );
      if (r && !(await until(shown, giant.id, 120000))) fail(`gargantuan: ${giant.kind} ${giant.id} never built near`);
      else if (r) console.log(`          ${giant.kind} ${giant.id} built, ${Math.round(giant.d)} off at the start`);
    }
  }
  if (runs('kinds')) {
    // every kind of thing drawn near (lane 4a's dev sweep): the nearest of each in the 3 × 3 × 3, from
    // inside its reach, till its drawer shows it. (The lattice's kinds in THING_KINDS' order.)
    const LATTICE = ['rock', 'ice', 'derelict', 'rogue', 'outpost', 'beacon', 'relay', 'monolith'];
    const KINDS = ['outpost', 'beacon', 'relay', 'monolith', 'comet', 'field', 'icefield', 'rig', 'debris', 'fleet', 'shipyard', 'storm', 'herd', 'swarm', 'pulsar', 'magnetar', 'protostar', 'wormhole'];
    for (const kind of KINDS) {
      const spot = await page.evaluate(
        ([kind, lattice]) => {
          const s = window.__universeDebug.state.ship;
          const k = lattice.indexOf(kind);
          // (where a mover is now: gen/paths.js's pathAt, restated, on the shared clock)
          const t = Date.now() / 1000;
          const frac = (x) => x - Math.floor(x);
          const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
          const now = (r) => {
            const p = r.path;
            if (!p) return r.at;
            if (p.type === 'kepler') {
              const M = 2 * Math.PI * (frac(t / p.period) + p.phase);
              let E = M + p.e * Math.sin(M);
              for (let i = 0; i < 30; i++) E -= (E - p.e * Math.sin(E) - M) / (1 - p.e * Math.cos(E));
              const a = p.q / (1 - p.e);
              const x = a * (Math.cos(E) - p.e);
              const y = a * Math.sqrt(1 - p.e * p.e) * Math.sin(E);
              const side = cross(p.normal, p.peri);
              return [0, 1, 2].map((i) => p.focus[i] + x * p.peri[i] + y * side[i]);
            }
            const th = 2 * Math.PI * frac(p.revs * frac(t / 65536) + p.phase);
            const side = cross(p.normal, p.ref);
            return [0, 1, 2].map((i) => p.centre[i] + Math.cos(th) * p.radius * p.ref[i] + Math.sin(th) * p.radius * side[i]);
          };
          let best = null;
          const take = (at, size, reach) => {
            const d = Math.hypot(at[0] - s.x, at[1] - s.y, at[2] - s.z);
            if (!best || d < best.d) best = { at, size, reach, d };
          };
          for (const sec of window.__universeDebug.expanse.sectors().values()) {
            if (k >= 0) {
              const t = sec.things;
              for (let i = 0; i < t.count; i++) if (t.kind[i] === k) take([0, 1, 2].map((a) => sec.origin[a] + t.at[i * 3 + a]), t.size[i], 30 * t.size[i]);
            } else for (const rows of Object.values(sec.extras ?? {})) for (const r of rows) if (r.kind === kind) take(now(r), r.size, 8 * r.size);
          }
          return best;
        },
        [kind, LATTICE],
      );
      if (!spot) {
        console.log(`kind      ${kind}: none in the 3 × 3 × 3`);
        continue;
      }
      await page.evaluate((p) => window.__universeDebug.teleport(p.at[0], p.at[1], p.at[2] + Math.max(p.size * 2.5, p.reach * 0.4), 0, 0), spot);
      const drawn = await until(
        (kind) => {
          let n = 0;
          window.__universeDebug.scene.traverse((o) => {
            if (o.name?.startsWith(`things:${kind}:`) && o.visible) n += o.count ?? 1;
          });
          return n > 0;
        },
        kind,
        90000,
      );
      console.log(`kind      ${kind.padEnd(9)} ${drawn ? 'drawn' : 'NOT drawn'}`);
      if (!drawn) fail(`kind: ${kind} never drawn near`);
    }
  }
  if (runs('act')) {
    // what you can do (lane 4a's): E at a debris field salvages it; an ion storm drains the shields
    const nearest = (kind) =>
      page.evaluate((kind) => {
        const s = window.__universeDebug.state.ship;
        let best = null;
        for (const sec of window.__universeDebug.expanse.sectors().values())
          for (const r of sec.extras?.[kind] ?? []) {
            const d = Math.hypot(r.at[0] - s.x, r.at[1] - s.y, r.at[2] - s.z);
            if (!best || d < best.d) best = { at: r.at, size: r.size, path: r.path ?? null, d };
          }
        return best;
      }, kind);
    const debris = await nearest('debris');
    if (debris) {
      await page.evaluate((p) => window.__universeDebug.teleport(p.at[0], p.at[1], p.at[2], 0, 0), debris);
      const said = await until(() => /^E: /.test(window.__universeDebug.state.note?.text ?? ''), null, 60000);
      await page.keyboard.press('e');
      const done = said && (await until(() => /^Salvaged /.test(window.__universeDebug.state.note?.text ?? ''), null, 30000));
      console.log(`act       salvage ${done ? 'ok' : 'NOT done'}`);
      if (!done) fail('act: E at debris never salvaged it');
    }
    const storm = await nearest('storm');
    if (storm) {
      // (its middle on its loop now, as the sweep works it out; the drain is 4 a second)
      await page.evaluate((p) => {
        const q = p.path;
        const fr = (x) => x - Math.floor(x);
        const th = 2 * Math.PI * fr(q.revs * fr(Date.now() / 1000 / 65536) + q.phase);
        const side = [q.normal[1] * q.ref[2] - q.normal[2] * q.ref[1], q.normal[2] * q.ref[0] - q.normal[0] * q.ref[2], q.normal[0] * q.ref[1] - q.normal[1] * q.ref[0]];
        const c = [0, 1, 2].map((i) => q.centre[i] + Math.cos(th) * q.radius * q.ref[i] + Math.sin(th) * q.radius * side[i]);
        window.__universeDebug.state.shield = 100;
        window.__universeDebug.teleport(c[0], c[1], c[2], 0, 0);
      }, storm);
      const drained = await until(() => window.__universeDebug.state.shield < 99, null, 60000);
      console.log(`act       storm drain ${drained ? 'ok' : 'NOT seen'}`);
      if (!drained) fail('act: an ion storm never drained the shields');
    }
  }
  if (runs('events')) await eventsStep();
  if (runs('life')) await lifeStep();
  if (runs('fights')) await fightsStep({ page, fail, until, shots: SHOTS });
  if (runs('travel')) await travelStep();
  if (runs('dock')) await dockStep();
  if (runs('pick')) await pickStep();
  if (runs('link')) await linkStep();
  if (runs('flat')) await flatStep();
  if (runs('terminal')) await terminalStep();
  if (runs('dive')) await flightSteps.dive(); // planet flight
  if (runs('ground')) await flightSteps.ground(); // planet flight
  if (runs('back')) await flightSteps.back(); // planet flight
  if (ONLY?.includes('weigh')) await flightSteps.weigh(); // planet flight
  if (runs('gas')) await gasStep();
  if (runs('arrival')) await arrivalStep({ freshPage, quiet, base, quality: QUALITY, fail, shots: SHOTS });
} catch (e) {
  fail(String(e.message ?? e));
} finally {
  if (errors.length) fail(`errors: ${JSON.stringify(errors.slice(0, 8))}`);
  await browser.close();
  server?.kill();
}
console.log(failed ? `${failed} failed` : 'ok');
process.exit(failed ? 1 : 0);
