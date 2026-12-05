/* global window, document */
// The six stations going round the home sun, proved in a browser: what a
// closure copied, no test in Node can see. Each step opens the universe as a
// visitor would and reads where things are from the scene's development
// hooks, at the clock as it runs and moved on a quarter of the stations' year
// (__universe().worldsBy):
//
//   first    a first visit: the arrival, and its first minute left running
//   parked   /universe/<station> opens beside it; the ship stays at its park for
//            ten seconds by itself and a quarter of a year on; the card says its year
//   save     the save written there, resumed a quarter of a year later: the same
//            offset from where the station is then
//   link     /universe/<another station>, opened a quarter of a year on
//   chart    the nav map (M): each station's mark where the station is, at two times
//   flat     the flat map (3D off) at two times: the stations' dots and a saved ship
//   trip     an autopilot trip from the home system's edge to a station on the far
//            side of the sun: it ends parked beside the station where it has got to
//   dock     docking by hand: W held, the arrows steering as a pilot's eye would,
//            from 80 off a station that drifts a unit a second, until the ship is
//            at it, and then let go. The scene steps the ship by at most 0.05 s a
//            frame (runtime.js's MAX_DT), so under 20 frames a second the ship flies
//            slower than its speed while the worlds keep the wall clock: software GL
//            draws two or three a second, and the station would outrun the ship eight
//            times over. So here the worlds' clock is held to the scene's own (the time
//            the ship has flown, state.clock), as a device at 20 frames a second or more
//            has it
//
//   node scripts/stations-orbit-check.mjs [--label after] [--only first,parked] [--station projects]
//     [--quality high] [--out lab/universe/stations-in-orbit] [--url http://127.0.0.1:5173] [--chromium /path]
//
// It starts the dev server (the hooks are development's) unless --url names
// one. Shots and report-<label>.json go to --out. Run it once with
// systems.js's STATIONS_ORBIT off and --label before for the numbers the
// stations' going round is held against (the trip's and the docking's
// seconds, the draw calls). Headless Chromium draws in software: the scene
// takes minutes to come. Exit 1 if anything is left behind.
import { spawn } from 'node:child_process';
import { mkdir, readdir, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { createServer } from 'node:net';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import sharp from 'sharp';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const args = {};
const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i++) {
  if (!argv[i].startsWith('--')) continue;
  const next = argv[i + 1];
  if (next === undefined || next.startsWith('--')) args[argv[i].slice(2)] = true;
  else args[argv[i].slice(2)] = argv[++i];
}
const STATION = typeof args.station === 'string' ? args.station : 'projects';
const OTHER = STATION === 'contact' ? 'home' : 'contact';
const TIER = typeof args.quality === 'string' ? args.quality : 'high';
const LABEL = typeof args.label === 'string' ? args.label : 'after';
const OUT = resolve(ROOT, typeof args.out === 'string' ? args.out : 'lab/universe/stations-in-orbit');
const ONLY = typeof args.only === 'string' ? new Set(args.only.split(',')) : null;
const want = (step) => !ONLY || ONLY.has(step);

const freePort = () =>
  new Promise((res) => {
    const s = createServer();
    s.listen(0, '127.0.0.1', () => {
      const p = s.address().port;
      s.close(() => res(p));
    });
  });
let server = null;
let base = typeof args.url === 'string' ? args.url.replace(/\/$/, '') : null;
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
    if (Date.now() - up > 60000) {
      server.kill();
      throw new Error('the dev server never answered');
    }
    await new Promise((r) => setTimeout(r, 300));
  }
}

const exe =
  args.chromium ??
  process.env.CHROMIUM ??
  process.env.CHROME ??
  (await readdir('/opt/pw-browsers').catch(() => []))
    .filter((n) => /^chromium-\d+$/.test(n))
    .flatMap((n) => [`/opt/pw-browsers/${n}/chrome-linux64/chrome`, `/opt/pw-browsers/${n}/chrome-linux/chrome`])
    .find(existsSync);
if (!exe) throw new Error('no Chromium (set CHROMIUM=/path/to/chrome)');
const browser = await chromium.launch({ executablePath: exe, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl', '--js-flags=--max-old-space-size=4096'] });
await mkdir(OUT, { recursive: true });

let failed = 0;
const fail = (what) => {
  failed++;
  console.log(`FAIL ${what}`);
};
const sub = (a, b) => a.map((v, i) => v - b[i]);
const len = (v) => Math.hypot(...v);
const r2 = (v) => v.map((n) => Math.round(n * 100) / 100);
const r3 = (n) => Math.round(n * 1000) / 1000;
const shot = async (page, name) => sharp(await page.screenshot({ type: 'png' })).webp({ quality: 82 }).toFile(join(OUT, `${LABEL}-${name}.webp`));
const report = { label: LABEL, station: STATION, tier: TIER };

// a context seeded as a visitor's browser: `store` its localStorage, `ahead` the seconds its clock runs ahead of this machine's
const open = async (store = {}, { ahead = 0, at = null } = {}) => {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  await ctx.addInitScript(
    ([entries, skew, fixed]) => {
      for (const [k, v] of entries) if (window.localStorage.getItem(k) === null) window.localStorage.setItem(k, v);
      window.__tpKeepFrames = true;
      const real = Date.now.bind(Date);
      if (fixed !== null) Date.now = () => fixed;
      else if (skew) Date.now = () => real() + skew * 1000;
    },
    [Object.entries({ 'tp-intro': '1', 'tp-start': '"universe"', 'tp-quality': TIER, 'tp-universe-ship': '"falcon"', ...store }), ahead, at],
  );
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e.message ?? e)));
  return { ctx, page, errors };
};
const scene = async (page, hash) => {
  await page.goto(`${base}/?quality=${TIER}#${hash}`, { waitUntil: 'domcontentloaded', timeout: 180000 });
  await page.waitForFunction(() => typeof window.__universe === 'function' && window.__universe().ship && window.__universeDebug?.state?.model, null, { timeout: 300000, polling: 250 });
  await page.waitForFunction(() => window.__universeDebug?.renderer?.domElement?.parentElement?.dataset.gl === 'on', null, { timeout: 600000, polling: 500 });
};
// where everything is: the worlds' clock, each station, the ship, where it is at, the frame's cost
const read = (page) =>
  page.evaluate(() => {
    const u = window.__universe();
    const w = u.worlds();
    return { drawn: window.__universeDebug.stations?.() ?? {}, t: w.t, movers: Object.fromEntries(w.movers.map((m) => [m.id, m.at])), years: Object.fromEntries(w.movers.map((m) => [m.id, m.year])), ship: [u.ship.x, u.ship.y, u.ship.z], heading: u.ship.heading, speed: u.ship.speed, at: u.at, auto: u.auto, start: u.start, calls: u.calls, triangles: u.triangles };
  });
// (every station's place as the scene draws it, whether or not it goes round: its planet's group)
const laid = (page) => page.evaluate(() => window.__universeDebug.stations?.() ?? {});
const by = (page, seconds) => page.evaluate((s) => (window.__universe().worldsBy(s), window.__universe().frames(6)), seconds);
const finish = async ({ ctx, errors }, step) => {
  if (errors.length) fail(`${step}: page errors ${JSON.stringify(errors.slice(0, 3))}`);
  await ctx.close();
};
const DOCK_FROM = 80;
const SIX = ['home', 'experience', 'projects', 'resume', 'contact', 'terminal'];
const placeOf = (r, s, id) => r.movers[id] ?? s[id];
let quarter = 215;
let saved = null;

// ── a first visit: the arrival, and its first minute ──
if (want('first')) {
  const c = await open();
  try {
    await scene(c.page, '/universe');
    await c.page.waitForTimeout(4000);
    const a = await read(c.page);
    const sa = await laid(c.page);
    await shot(c.page, 'first-0');
    await c.page.waitForTimeout(60000);
    const b = await read(c.page);
    const sb = await laid(c.page);
    await shot(c.page, 'first-60');
    if (a.years[STATION]) quarter = a.years[STATION] / 4;
    await by(c.page, quarter);
    const q = await read(c.page);
    await shot(c.page, 'first-quarter');
    const went = SIX.map((id) => len(sub(placeOf(b, sb, id), placeOf(a, sa, id))));
    report.first = { start: a.start, at: a.at, seconds: r3(b.t - a.t), shipMoved: r3(len(sub(b.ship, a.ship))), stationsWent: went.map(r3), calls: [a.calls, b.calls, q.calls], triangles: [a.triangles, b.triangles, q.triangles] };
    console.log(`first     a ${a.start}; in ${report.first.seconds} s the ship moved ${report.first.shipMoved} and the stations went ${JSON.stringify(report.first.stationsWent)}; calls ${report.first.calls}, triangles ${report.first.triangles}`);
    if (a.start !== 'arrival') fail(`first: the start was a ${a.start}, not an arrival`);
    if (a.at !== null || b.at !== null) fail(`first: the ship arrived at ${a.at ?? b.at}`);
    if (report.first.shipMoved > 0.01) fail(`first: the ship moved ${report.first.shipMoved} in its first minute with no hand on it`);
  } catch (e) {
    fail(`first: ${e.message}`);
  }
  await finish(c, 'first');
}

// ── parked: the link opens beside it, and the ship stays at its park ──
if (want('parked') || want('save') || want('chart')) {
  const c = await open();
  try {
    await scene(c.page, `/universe/${STATION}`);
    await c.page.waitForFunction((id) => window.__universe().at === id && !window.__universe().auto, STATION, { timeout: 300000, polling: 500 });
    await c.page.waitForTimeout(3000);
    const a = await read(c.page);
    const sa = await laid(c.page);
    if (a.years[STATION]) quarter = a.years[STATION] / 4;
    await shot(c.page, 'parked-0');
    await c.page.waitForTimeout(10000);
    const a2 = await read(c.page);
    const sa2 = await laid(c.page);
    // (the save the scene wrote beside it, at most five seconds old)
    await c.page.waitForTimeout(6000);
    saved = await c.page.evaluate(() => window.localStorage.getItem('tp-universe-where'));
    const sv = await read(c.page);
    const ssv = await laid(c.page);
    if (want('chart')) {
      // (a mark is a point on the chart: an li of no size, placed where its place is)
      const marks = () =>
        c.page.evaluate((ids) => {
          const mid = (el) => {
            const b = el?.getBoundingClientRect();
            return b ? [Math.round((b.x + b.width / 2) * 10) / 10, Math.round((b.y + b.height / 2) * 10) / 10] : null;
          };
          return Object.fromEntries(ids.map((id) => [id, mid(document.querySelector(`.navmap li[data-id="${id}"]`))]));
        }, SIX);
      await c.page.keyboard.press('m');
      await c.page.waitForSelector('.navmap', { timeout: 60000 });
      await c.page.waitForTimeout(2500);
      const m0 = await marks();
      await shot(c.page, 'chart-0');
      await by(c.page, quarter);
      await c.page.waitForTimeout(2500);
      const m1 = await marks();
      await shot(c.page, 'chart-quarter');
      // (the chart is drawn from the ship, which is carried with its station: every other station's mark goes round)
      const moved = Object.fromEntries(SIX.filter((id) => m0[id] && m1[id]).map((id) => [id, r3(len(sub(m1[id], m0[id])))]));
      // another station's card on the nav map (the one the ship is at has none: it is where you are), picked
      // from the list: its page's line, then its ring and its year
      await c.page.evaluate((name) => [...document.querySelectorAll('.navmap button')].find((b) => b.innerText.trim().toLowerCase().startsWith(name))?.click(), OTHER);
      await c.page.waitForTimeout(1200);
      const about = await c.page.evaluate(() => document.querySelector('.navmap-about')?.innerText ?? null);
      await shot(c.page, 'chart-card');
      report.chart = { marksMoved: moved, marks0: m0, marks1: m1, about };
      console.log(`chart     the stations' marks went ${JSON.stringify(moved)} px in a quarter of a year; ${OTHER}'s card: ${JSON.stringify(about)}`);
      const others = Object.entries(moved).filter(([id]) => id !== STATION);
      if (others.length < 2) fail('chart: the stations’ marks were not found on the nav map');
      if (a.years[STATION] && others.some(([, d]) => d < 2)) fail('chart: a station’s mark did not move in a quarter of its year');
      if (moved[STATION] > 2) fail(`chart: the ship's own station moved ${moved[STATION]} px on a chart drawn from the ship`);
      if (a.years[STATION] && !/a year of \d+ minutes/.test(about ?? '')) fail('chart: the station’s card does not say its year');
      await c.page.keyboard.press('Escape');
      await c.page.waitForTimeout(800);
      await by(c.page, -quarter);
    }
    await by(c.page, quarter);
    const b = await read(c.page);
    const sb = await laid(c.page);
    await shot(c.page, 'parked-quarter');
    const off = (r, s) => sub(r.ship, placeOf(r, s, STATION));
    report.parked = {
      year: a.years[STATION] ?? null,
      park: r3(len(off(a, sa))),
      live: { seconds: r3(a2.t - a.t), stationWent: r3(len(sub(placeOf(a2, sa2, STATION), placeOf(a, sa, STATION)))), shipDrift: r3(len(sub(off(a2, sa2), off(a, sa)))) },
      quarter: { stationWent: r3(len(sub(placeOf(b, sb, STATION), placeOf(a, sa, STATION)))), shipDrift: r3(len(sub(off(b, sb), off(a, sa)))), at: b.at },
      calls: [a.calls, b.calls],
      triangles: [a.triangles, b.triangles],
    };
    report.saved = { where: saved && JSON.parse(saved), off: r2(off(sv, ssv)), t: sv.t };
    console.log(`parked    at ${a.at}, ${report.parked.park} off its middle; in ${report.parked.live.seconds} s it went ${report.parked.live.stationWent} and the ship stayed within ${report.parked.live.shipDrift}; a quarter of a year on (${Math.round(quarter)} s) it had gone ${report.parked.quarter.stationWent} and the ship was ${report.parked.quarter.shipDrift} from its place; calls ${report.parked.calls}, triangles ${report.parked.triangles}`);
    // (what is drawn is where the map says: each station's group against layout.js's place for it)
    const drawnOff = Math.max(...SIX.filter((id) => b.movers[id]).map((id) => len(sub(b.movers[id], b.drawn[id]))), 0);
    report.parked.drawnOff = drawnOff;
    if (drawnOff > 1e-6) fail(`parked: a station is drawn ${drawnOff} from where the map has it`);
    if (a.at !== STATION || b.at !== STATION) fail(`parked: the ship is not at ${STATION} (${a.at}, then ${b.at})`);
    if (report.parked.live.shipDrift > 0.05) fail(`parked: the ship drifted ${report.parked.live.shipDrift} from its park in ten seconds`);
    if (report.parked.quarter.shipDrift > 0.05) fail(`parked: the ship was left ${report.parked.quarter.shipDrift} behind`);
    if (a.years[STATION] && report.parked.live.stationWent < 5) fail('parked: the station did not go round by itself');
  } catch (e) {
    fail(`parked: ${e.message}`);
  }
  await finish(c, 'parked');
}

// ── the save, resumed a quarter of a year later ──
if (want('save') && saved && report.saved) {
  const c = await open({ 'tp-universe-where': saved }, { ahead: quarter });
  try {
    await scene(c.page, '/universe');
    await c.page.waitForTimeout(4000);
    const a = await read(c.page);
    const sa = await laid(c.page);
    await shot(c.page, 'save-resumed');
    const off = sub(a.ship, placeOf(a, sa, STATION));
    report.save = { start: a.start, at: a.at, off: r2(off), was: report.saved.off, drift: r3(len(sub(off, report.saved.off))), stationWent: r3(len(sub(placeOf(a, sa, STATION), sub(sub(a.ship, off), [0, 0, 0])))) };
    console.log(`save      resumed as a ${a.start} at ${a.at}: ${JSON.stringify(report.save.off)} from the station, ${JSON.stringify(report.save.was)} when saved (${report.save.drift} apart)`);
    if (a.start !== 'resume') fail(`save: the start was a ${a.start}, not a resume`);
    if (a.at !== STATION) fail(`save: resumed at ${a.at}, not ${STATION}`);
    if (report.save.drift > 0.1) fail(`save: resumed ${report.save.drift} from the offset it was saved at`);
  } catch (e) {
    fail(`save: ${e.message}`);
  }
  await finish(c, 'save');
}

// ── /universe/<another station>, opened a quarter of a year on ──
if (want('link')) {
  const c = await open({}, { ahead: quarter });
  try {
    await scene(c.page, `/universe/${OTHER}`);
    await c.page.waitForFunction((id) => window.__universe().at === id && !window.__universe().auto, OTHER, { timeout: 300000, polling: 500 });
    await c.page.waitForTimeout(3000);
    const a = await read(c.page);
    const sa = await laid(c.page);
    await shot(c.page, 'link');
    report.link = { station: OTHER, at: a.at, park: r3(len(sub(a.ship, placeOf(a, sa, OTHER)))) };
    console.log(`link      /universe/${OTHER} a quarter of a year on: at ${a.at}, ${report.link.park} off its middle`);
    if (a.at !== OTHER) fail(`link: opened at ${a.at}, not ${OTHER}`);
    if (report.link.park > 45) fail(`link: opened ${report.link.park} off the station`);
  } catch (e) {
    fail(`link: ${e.message}`);
  }
  await finish(c, 'link');
}

// ── an autopilot trip to a station on the far side of the sun ──
if (want('trip')) {
  const c = await open();
  try {
    await scene(c.page, '/universe');
    await c.page.waitForTimeout(3000);
    const a = await read(c.page);
    const sa = await laid(c.page);
    // (the station furthest from the ship: the longest way, round the sun)
    const goal = SIX.reduce((x, y) => (len(sub(placeOf(a, sa, y), a.ship)) > len(sub(placeOf(a, sa, x), a.ship)) ? y : x));
    const went = await c.page.evaluate((id) => window.__universeDebug.travel(id, 'super'), goal);
    const t0 = Date.now();
    await c.page.waitForFunction((id) => window.__universe().at === id && !window.__universe().auto, goal, { timeout: 600000, polling: 250 });
    const seconds = (Date.now() - t0) / 1000;
    const b = await read(c.page);
    const sb = await laid(c.page);
    await shot(c.page, 'trip-arrived');
    await c.page.waitForTimeout(10000);
    const b2 = await read(c.page);
    const sb2 = await laid(c.page);
    const off = (r, s) => sub(r.ship, placeOf(r, s, goal));
    report.trip = { goal, went, far: Math.round(len(sub(placeOf(a, sa, goal), a.ship))), seconds: r3(seconds), clock: r3(b.t - a.t), stationWent: r3(len(sub(placeOf(b, sb, goal), placeOf(a, sa, goal)))), park: r3(len(off(b, sb))), after: { seconds: r3(b2.t - b.t), shipDrift: r3(len(sub(off(b2, sb2), off(b, sb)))), at: b2.at } };
    console.log(`trip      to ${goal}, ${report.trip.far} away: ${report.trip.clock} s on the clock (${report.trip.seconds} s of wall), the station went ${report.trip.stationWent} meanwhile; parked ${report.trip.park} off its middle, and ${report.trip.after.shipDrift} from there ten seconds later`);
    if (!went) fail('trip: the autopilot would not go');
    if (b.at !== goal || b2.at !== goal) fail(`trip: ended at ${b.at}, then ${b2.at}`);
    if (report.trip.park > 40) fail(`trip: parked ${report.trip.park} off the station`);
    if (report.trip.after.shipDrift > 0.05) fail(`trip: the parked ship drifted ${report.trip.after.shipDrift}`);
  } catch (e) {
    fail(`trip: ${e.message}`);
  }
  await finish(c, 'trip');
}

// ── docking by hand ──
if (want('dock')) {
  const c = await open();
  try {
    await scene(c.page, '/universe');
    await c.page.waitForTimeout(3000);
    report.dock = [];
    // from three sides: out from the sun (the station crossing the nose), ahead of it (it comes to you) and behind it (a chase)
    for (const side of ['out', 'ahead', 'behind']) {
      const a = await read(c.page);
      const sa = await laid(c.page);
      const p = placeOf(a, sa, STATION);
      const r = Math.hypot(p[0], p[2]);
      const u = [p[0] / r, p[2] / r];
      const tan = [-u[1], u[0]]; // (the way it goes round: from +x toward +z)
      const d = side === 'out' ? u : side === 'ahead' ? tan : [-tan[0], -tan[1]];
      const from = { x: p[0] + d[0] * DOCK_FROM, y: p[1] + 0.3, z: p[2] + d[1] * DOCK_FROM, heading: Math.atan2(d[0], d[1]) };
      const put = await c.page.evaluate((pose) => window.__universeDebug.moveTo(pose), from);
      await c.page.waitForTimeout(1500);
      const s0 = await read(c.page);
      // a pilot's eye and hand: W held, an arrow tapped toward the station whenever the nose is more than a few degrees off it
      const t0 = Date.now();
      let arrived = null;
      let held = null;
      // (the worlds' clock held to the time the ship has flown: what the wall clock ran past that is taken back)
      const sync = () =>
        c.page.evaluate(() => {
          const st = window.__universeDebug.state;
          const now = { wall: performance.now() / 1000, sim: st.clock };
          const was = window.__dockSync ?? now;
          window.__dockSync = now;
          const over = now.wall - was.wall - (now.sim - was.sim);
          if (over > 0) window.__universe().worldsBy(-over);
        });
      await c.page.evaluate(() => (window.__dockSync = null));
      await sync();
      await c.page.keyboard.down('w');
      const flownFrom = await c.page.evaluate(() => window.__universeDebug.state.clock);
      // (bounded by the time the ship has flown, two minutes, not by the wall: software GL flies a second in eight)
      while ((await c.page.evaluate(() => window.__universeDebug.state.clock)) - flownFrom < 120 && Date.now() - t0 < 1500000) {
        const now = await c.page.evaluate((id) => {
          const u2 = window.__universe();
          const w = u2.worlds().movers.find((m) => m.id === id)?.at ?? window.__universeDebug.stations()[id];
          return { at: u2.at, ship: [u2.ship.x, u2.ship.z], heading: u2.ship.heading, station: [w[0], w[2]], t: u2.worlds().t };
        }, STATION);
        if (now.at === STATION) {
          arrived = now;
          break;
        }
        const want2 = Math.atan2(-(now.station[0] - now.ship[0]), -(now.station[1] - now.ship[1]));
        const err = Math.atan2(Math.sin(want2 - now.heading), Math.cos(want2 - now.heading)); // (> 0: it is to the left)
        const key = err > 0.06 ? 'ArrowLeft' : err < -0.06 ? 'ArrowRight' : null;
        if (key !== held) {
          if (held) await c.page.keyboard.up(held);
          if (key) await c.page.keyboard.down(key);
          held = key;
        }
        await sync();
        await c.page.waitForTimeout(120);
      }
      if (held) await c.page.keyboard.up(held);
      await c.page.keyboard.up('w');
      const seconds = (Date.now() - t0) / 1000;
      if (side === 'out') await shot(c.page, 'dock-arrived');
      // let go: it coasts to a stop beside the station and stays
      for (let i = 0; i < 24; i++) (await sync(), await c.page.waitForTimeout(500));
      const b = await read(c.page);
      const sb = await laid(c.page);
      for (let i = 0; i < 16; i++) (await sync(), await c.page.waitForTimeout(500));
      const b2 = await read(c.page);
      const sb2 = await laid(c.page);
      if (side === 'out') await shot(c.page, 'dock-let-go');
      const off = (rr, s) => sub(rr.ship, placeOf(rr, s, STATION));
      const row = { side, put, seconds: r3(seconds), flown: arrived ? r3(arrived.t - s0.t) : null, at: b2.at, gap: r3(len(off(b2, sb2))), settled: r3(len(sub(off(b2, sb2), off(b, sb)))), speed: r3(b2.speed) };
      report.dock.push(row);
      console.log(`dock      by hand from ${DOCK_FROM} ${side}: at the station in ${row.flown} s flown (${row.seconds} s of wall); let go, it is ${row.gap} off its middle, at ${row.at}, and moved ${row.settled} against it in the last eight seconds`);
      if (!arrived) fail(`dock ${side}: never reached the station by hand`);
      if (b2.at !== STATION) fail(`dock ${side}: let go, the ship is at ${b2.at}`);
      if (row.settled > 0.2) fail(`dock ${side}: let go, the ship slid ${row.settled} against the station in eight seconds`);
    }
  } catch (e) {
    fail(`dock: ${e.message}`);
  }
  await finish(c, 'dock');
}

// ── the flat map at two times, a ship saved beside the station at the first ──
if (want('flat')) {
  const flat = {};
  const T = Math.floor(Date.now() / 1000);
  const where = report.saved?.where ?? null;
  for (const [name, t] of [['0', report.saved?.t ?? T], ['quarter', (report.saved?.t ?? T) + quarter]]) {
    // (a page with no scene reads the clock once as it draws: held at a time, so two shots are two times)
    const c = await open({ 'tp-3d': 'off', ...(where ? { 'tp-universe-where': JSON.stringify(where) } : {}) }, { at: Math.round(t * 1000) });
    try {
      await c.page.goto(`${base}/#/universe`, { waitUntil: 'domcontentloaded', timeout: 180000 });
      await c.page.waitForSelector('.universe-flat [data-id]', { state: 'attached', timeout: 120000 });
      await c.page.waitForTimeout(1500);
      flat[name] = await c.page.evaluate((ids) => {
        const mid = (el) => {
          const b = el?.getBoundingClientRect();
          return b ? [Math.round((b.x + b.width / 2) * 10) / 10, Math.round((b.y + b.height / 2) * 10) / 10] : null;
        };
        return { stations: Object.fromEntries(ids.map((id) => [id, mid(document.querySelector(`.universe-flat .minimap-item[data-id="${id}"]`))])), ship: mid(document.querySelector('.universe-flat .minimap-ship')) };
      }, SIX);
      await shot(c.page, `flat-${name}`);
    } catch (e) {
      fail(`flat ${name}: ${e.message}`);
    }
    await finish(c, `flat ${name}`);
  }
  const moved = SIX.filter((id) => flat['0']?.stations[id] && flat.quarter?.stations[id]).map((id) => r3(len(sub(flat.quarter.stations[id], flat['0'].stations[id]))));
  report.flat = { ...flat, moved };
  if (moved.length < 6) fail(`flat: found ${moved.length} of the six stations’ dots`);
  else if (moved.every((d) => d < 1)) fail('flat: no station’s dot moved in a quarter of a year');
  console.log(`flat      3D off: the stations' dots went ${JSON.stringify(moved)} px; the saved ship ${JSON.stringify(flat['0']?.ship)} → ${JSON.stringify(flat.quarter?.ship)}`);
}

await writeFile(join(OUT, `report-${LABEL}.json`), `${JSON.stringify(report, null, 2)}\n`);
await browser.close();
server?.kill();
console.log(failed ? `${failed} failed` : `ok: ${OUT}`);
process.exit(failed ? 1 : 0);
