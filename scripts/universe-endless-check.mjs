/* global window */
// The endless universe flown in a browser, on a fixed route, checking what
// can't be checked in Node: that generated space comes in round the ship in
// every direction with nothing popping, that the old rim and a sector's face
// are crossed without a seam, that a generated system is built whole as the
// ship comes in, and that the ship climbs 50,000 straight up and is never
// turned back.
//
//   node scripts/universe-endless-check.mjs [--quality mid|low] [--url http://127.0.0.1:5173] [--only a,b]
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
// after Escape. Then `dive` (inside a generated system, the nearest rocky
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

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const QUALITY = arg('quality', 'mid');
const ONLY = arg('only', null)?.split(',') ?? null;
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
const LANE_5B = join(ROOT, 'docs/superpowers/evidence/endless-universe-lane-5b');
let dived = null; // (the body the dive went into: `back` comes out to it)
// `dive`: the nearest rocky planet or moon of a generated system flown at, at cruise, under
// power (W held till it's taken: a ship that coasts slows, and is parked at the place, short of
// its air). Its air takes the ship, the entry plays, and behind its cloud the page goes over to the flight's:
// the route's id is the one dived at, and its query carries the spot (`at=`). The flight comes
// up with its ground in under the ship. (The route is read from the hash, never the landing's
// state: the page goes 350 ms after the hand-off, and the scene with it.)
const diveStep = async () => {
  if (!(await inSpace('dive'))) return;
  const { found: id, tried } = await findBody('rock');
  if (!id) return fail(`dive: no landable body in ${tried.join(', ') || 'any system loaded'}`);
  // (on the page's own clock, kept as the page goes: when the dive began, the scene's own
  // start; the first look that saw the hand-off, at its seconds into the dive, and the first
  // that saw the route change (the router pushes it: no hashchange), each up to a frame late
  // at a frame or two a second)
  await page.evaluate(() => {
    window.__dive = { began: null, handed: null, route: null };
    const watch = window.setInterval(() => {
      const d = window.__universeDebug;
      if (window.__dive.began !== null && !window.location.hash.startsWith('#/universe')) window.__dive.route ??= (window.performance.now() - window.__dive.began) / 1000;
      if (!d) return window.clearInterval(watch);
      if (d.state.dive?.generated) window.__dive.began ??= d.state.dive.start;
      const st = d.landing.state();
      if (st.handed) window.__dive.handed ??= st.tau;
    }, 50);
  });
  if (!(await page.evaluate((id) => window.__universeDebug.landing.diveAt(id), id))) return fail(`dive: ${id} wouldn't take the ship`);
  await page.keyboard.down('w');
  const taken = await until(() => Boolean(window.__universe?.().diving) || !window.location.hash.startsWith('#/universe'), null, 120000);
  await page.keyboard.up('w');
  if (!taken) return fail(`dive: ${id}'s air never took the ship`);
  if (!(await until(() => window.location.hash.startsWith('#/fly/e:'), null, 300000))) {
    const why = await page.evaluate(() => ({ hash: window.location.hash, landing: window.__universeDebug?.landing.state() ?? null, leaving: window.document.querySelector('.universe-page')?.dataset.leaving ?? null }));
    return fail(`dive: never went over to the flight from ${id} (${JSON.stringify(why)})`);
  }
  const hash = await page.evaluate(() => window.location.hash);
  const [path, query = ''] = hash.slice('#/fly/'.length).split('?');
  const { sameSpaceId } = await import('../src/lib/space/address.js'); // (either case, one place)
  if (!sameSpaceId(path, id)) fail(`dive: the route names ${path}, not ${id}`);
  dived = id;
  if (!/(?:^|&)at=-?\d/.test(query)) fail(`dive: the route carries no spot (${hash})`);
  const times = await page.evaluate(() => window.__dive);
  if (!(await until(() => Boolean(window.__FLIGHT__) && Number.isFinite(window.__FLIGHT__.groundUnder()), null, 600000))) return fail(`dive: the flight never came up over ${path}`);
  mkdirSync(LANE_5B, { recursive: true });
  await page.screenshot({ path: join(LANE_5B, 'arrive.jpg'), type: 'jpeg', quality: 80 });
  const sec = (v) => (typeof v === 'number' ? v.toFixed(2) : '?');
  console.log(`dive      ${id}: ${hash}; handed off by ${sec(times.handed)} s in, the route by ${sec(times.route)} s in; the flight up, its ground under the ship`);
};
// `ground`: on from `dive`. L as soon as the ground is in under the ship (asked again as it flies
// on, while there's nowhere flat in reach); set down within reach of where it was pressed, on the
// ground drawn there; out, and on foot till it has walked 2 m, its feet on the ground drawn; shot,
// and on a phone with the prompt in the frame; then 300 m off along its way, till the finest
// leaves have followed it; then by the ship, and back in.
const groundStep = async () => {
  const { LAND } = await import('../src/lib/land/flight/touchdown.js');
  if (!(await until(() => Boolean(window.__FLIGHT__?.landing) && Number.isFinite(window.__FLIGHT__.groundUnder()), null, 600000))) return fail('ground: no flight up to land (the `dive` step first)');
  if (!(await until(() => Boolean((window.__landFrom ??= window.__FLIGHT__.landing.land())), null, 60000))) return fail('ground: nowhere flat to set down in a minute of flying on');
  if (!(await until(() => window.__FLIGHT__.landing.phase === 'down', null, 300000))) return fail(`ground: never set down (${await page.evaluate(() => window.__FLIGHT__.landing.phase)})`);
  const down = await page.evaluate(() => ({ ship: window.__FLIGHT__.ship, under: window.__FLIGHT__.landing.walker.under(), from: window.__landFrom }));
  const off = Math.hypot(down.ship.x - down.from[0], down.ship.z - down.from[1]);
  if (off > LAND.reach + 1) fail(`ground: set down ${off.toFixed(1)} m from where L was pressed (reach ${LAND.reach})`);
  if (!(Math.abs(down.ship.y - (down.under + LAND.rest)) <= 0.5)) fail(`ground: parked ${(down.ship.y - down.under).toFixed(2)} m over the ground drawn (want ${LAND.rest})`);
  mkdirSync(LANE_5B, { recursive: true });
  await page.screenshot({ path: join(LANE_5B, 'down.jpg'), type: 'jpeg', quality: 80 });
  await page.evaluate(() => window.__FLIGHT__.landing.out());
  if (!(await until(() => window.__FLIGHT__.landing.phase === 'walk', null, 60000))) return fail('ground: never got out');
  const a = await page.evaluate(() => window.__FLIGHT__.landing.walker.at());
  await page.keyboard.down('w');
  const walked = await until((a) => {
    const b = window.__FLIGHT__.landing.walker.at();
    return Boolean(b) && Math.hypot(b[0] - a[0], b[2] - a[2]) >= 2;
  }, a, 180000);
  await page.keyboard.up('w');
  if (!walked) return fail('ground: W never walked 2 m');
  const feet = async (what) => {
    const f = await page.evaluate(() => ({ at: window.__FLIGHT__.landing.walker.at(), under: window.__FLIGHT__.landing.walker.under() }));
    if (!(Math.abs(f.at[1] - f.under) <= 0.01)) fail(`ground: ${what}, the feet ${(f.at[1] - f.under).toFixed(3)} m off the ground drawn`);
    return f.at;
  };
  const b = await feet('walking');
  await page.screenshot({ path: join(LANE_5B, 'walk.jpg'), type: 'jpeg', quality: 80 });
  // (on a phone's screen, once the page has laid itself out and drawn there, with the prompt in it)
  await page.setViewportSize({ width: 390, height: 844 });
  const framed = await until(() => {
    const c = window.document.querySelector('.fly-stage canvas');
    const r = window.document.querySelector('.fly-hud .hud-prompt')?.getBoundingClientRect();
    return Boolean(c) && c.clientWidth <= 390 && Boolean(r) && r.width > 0 && r.top >= 0 && r.bottom <= window.innerHeight && r.right <= window.innerWidth;
  }, null, 60000);
  await page.evaluate(() => new Promise((r) => window.requestAnimationFrame(() => window.requestAnimationFrame(r))));
  await page.screenshot({ path: join(LANE_5B, 'walk-phone.jpg'), type: 'jpeg', quality: 80 });
  await page.setViewportSize({ width: 1280, height: 720 });
  if (!framed) fail('ground: on a phone, the prompt was never in the frame');
  // a long way off: 300 m on along the way it walked, till the leaves under it are as fine as by the ship
  const d0 = await page.evaluate(() => window.__FLIGHT__.landing.walker.depth());
  const k = 300 / Math.hypot(b[0] - a[0], b[2] - a[2]);
  await page.evaluate(([x, z]) => window.__FLIGHT__.landing.walker.teleport(x, z), [b[0] + (b[0] - a[0]) * k, b[2] + (b[2] - a[2]) * k]);
  if (!(await until((d0) => window.__FLIGHT__.landing.walker.depth() === d0, d0, 120000))) fail(`ground: 300 m off, the ground under the walker never came to depth ${d0}`);
  await feet('300 m off');
  await page.evaluate(() => {
    const f = window.__FLIGHT__;
    f.landing.walker.teleport(f.ship.x + 6, f.ship.z);
    f.landing.board();
  });
  if (!(await until(() => window.__FLIGHT__.landing.phase === 'down', null, 60000))) return fail('ground: never got back in by the ship');
  console.log(`ground    set down ${off.toFixed(0)} m from where L was pressed, ${(down.ship.y - down.under).toFixed(2)} m over the ground; walked 2 m and 300 m off (depth ${d0}), the feet on the ground; back in`);
};
// `back`: taken off from the ground. The page goes back to the universe, to the body dived at,
// and the ship is parked in its orbit, facing it.
const backStep = async () => {
  if (!dived) return fail('back: no dive to come back from (the `dive` step first)');
  if (!(await page.evaluate(() => window.__FLIGHT__?.landing?.takeoff() ?? false))) return fail('back: the ship wouldn\'t take off');
  if (!(await until(() => window.location.hash.startsWith('#/universe/'), null, 300000))) return fail('back: the page never went back to the universe');
  const hash = await page.evaluate(() => window.location.hash);
  const { sameSpaceId } = await import('../src/lib/space/address.js');
  const id = hash.slice('#/universe/'.length).split('?')[0];
  if (!sameSpaceId(id, dived)) return fail(`back: went back to ${id}, not ${dived}`);
  const parked = await until(
    (id) => {
      const d = window.__universeDebug;
      const u = window.__universe?.();
      if (!d?.state?.ship || !u || String(u.place).toUpperCase() !== id.toUpperCase()) return false;
      const s = d.state.ship;
      const p = d.places.parkAt(id, [s.x, s.z], u.t, u.t);
      if (!p) return false;
      const c = [p.x - p.offset[0], p.y - p.offset[1], p.z - p.offset[2]];
      const to = [c[0] - s.x, c[2] - s.z];
      const facing = (-Math.sin(s.heading) * to[0] - Math.cos(s.heading) * to[1]) / Math.hypot(...to);
      return Math.hypot(s.x - c[0], s.y - c[1], s.z - c[2]) <= Math.hypot(...p.offset) + 1 && facing > 0.99;
    },
    dived,
    300000,
  );
  if (!parked) return fail(`back: never parked at ${dived}, facing it (${JSON.stringify(await page.evaluate(() => ({ place: window.__universe?.().place ?? null, ship: window.__universeDebug?.state?.ship ?? null })))})`);
  await page.screenshot({ path: join(LANE_5B, 'orbit.jpg'), type: 'jpeg', quality: 80 });
  console.log(`back      ${hash}: parked in ${dived}'s orbit, facing it`);
};
// `weigh`, only when `--only` names it: what the flight downloads on a phone (390 × 844, at this run's
// quality, the cache off), opened at Xieequu (a forest with weather and cloud, the planet the flight's
// ground was pictured on) till its ground is in and nothing is in flight for 2 s, then set down, out and
// walked (shot, ground/walk-<quality>-phone.jpg); each in MB, the code apart from the files (./lib/fly-weigh.mjs),
// and what the walk brought
const WEIGH_AT = 'e:-13,-19:0:1';
const weighStep = async () => {
  const { mb, weighFlight } = await import('./lib/fly-weigh.mjs');
  await page.goto('about:blank'); // (the route's own page parked, wherever the steps before left it)
  parked = true;
  mkdirSync(join(LANE_5B, 'ground'), { recursive: true });
  const w = await weighFlight({ browser, base, id: WEIGH_AT, quality: QUALITY, shot: join(LANE_5B, 'ground', `walk-${QUALITY}-phone.jpg`) });
  errors.push(...w.errors);
  if (w.failed) return fail(`weigh: ${w.failed}`);
  const said = (b) => `${mb(b.all)} MB (code ${mb(b.code)}, files ${mb(b.files)})`;
  const open = [...w.fly.open, ...w.walk.open];
  console.log(`weigh     #/fly/${WEIGH_AT} at ${QUALITY} on a phone: flown ${said(w.fly)}; walked ${said(w.walk)}${open.length ? `; never quiet, still in flight: ${open.slice(0, 4).join(', ')}` : ''}`);
  console.log(`          the walk brought ${w.brought.length} files: ${w.brought.slice(0, 5).map((c) => `${c.url.replace(/^https?:\/\/[^/]+/, '').split('?')[0]} ${mb(c.bytes)}`).join(', ')}`);
};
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
  if (runs('travel')) await travelStep();
  if (runs('dock')) await dockStep();
  if (runs('pick')) await pickStep();
  if (runs('link')) await linkStep();
  if (runs('flat')) await flatStep();
  if (runs('terminal')) await terminalStep();
  if (runs('dive')) await diveStep(); // planet flight
  if (runs('ground')) await groundStep(); // planet flight
  if (runs('back')) await backStep(); // planet flight
  if (ONLY?.includes('weigh')) await weighStep(); // planet flight
  if (runs('gas')) await gasStep();
} catch (e) {
  fail(String(e.message ?? e));
} finally {
  if (errors.length) fail(`errors: ${JSON.stringify(errors.slice(0, 8))}`);
  await browser.close();
  server?.kill();
}
console.log(failed ? `${failed} failed` : 'ok');
process.exit(failed ? 1 : 0);
