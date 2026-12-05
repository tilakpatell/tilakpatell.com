/* global window, document, HTMLElement */
// The six stations going round the home sun as one (universe/systems.js's
// STATIONS_ORBIT), looked at in a browser: what a test in Node can't see.
// Each step reads the scene through its development hooks (__universe,
// __universeDebug) and says what it measured; a step that can't be done says
// so and fails.
//
//   parked  started at a station by a link, the ship parked beside it: its
//           offset from the station over 13 s by itself, then a quarter of
//           the stations' year on (__universe().worldsBy)
//   yard    the Spacedock at Projects: H opens the Hangar (its Shipyard), 15 s
//           with it open (the map frozen under it), the ship kept beside the
//           station once it shuts; Escape shuts it
//   trip    the autopilot from Projects to Contact (cruise): the seconds until the
//           trip ends (auto cleared, at Contact), and where the ship is then
//   hand    flown in by hand: put ahead of Contact on its ring, 16 short of
//           being at it, at rest, nose on it, the throttle (W) held: the seconds until it is at Contact
//   dock    docking by hand at Projects from three sides, 80 off: outside it (out from the sun, the
//           station crossing the nose), ahead of it on its ring and behind it (a chase). W held and an
//           arrow held toward it whenever the nose is over 0.06 rad off, until the ship is at it; then
//           let go, and how far it slides against the station in 8 s. The flight steps by at most
//           0.05 s a frame (runtime.js's MAX_DT), so under 20 frames a second the ship flies slower
//           than its speed while the stations keep the wall clock; here the worlds' clock is held to
//           the scene's own (state.clock, the time the ship has flown), as a device at 20 frames a
//           second or more has it, and the seconds are flown seconds, bounded at two minutes flown
//   chart   the nav map (M) at two times a quarter year apart: each station's mark, and another
//           station's card (its system line and its year)
//   home    the classic front page's mini-map (Interests' teaser, MiniMap kind="fandom") at two times a
//           quarter of the stations' year apart: which stations it shows, and how far each dot moved
//   foot    down at a station on foot (__universe().land()), if a station
//           can be landed at; another quarter year on
//   flat    the flat map (3D off) at two times, a quarter year apart: the
//           six stations' dots turned about the sun, and a saved ship's with
//           its station
//
//   node scripts/stations-orbit-check.mjs [--steps parked,yard,trip,hand,dock,chart,foot,flat,home]
//     [--quality high] [--out docs/superpowers/evidence/stations-in-orbit] [--label after]
//     [--url http://127.0.0.1:5173] [--chromium /path]
//
// It starts the dev server (the hooks are development's) unless --url names
// one. Shots and <out>/report-<label>.json. Headless Chromium draws in
// software: a scene takes a minute or more to come. Exit 1 if anything failed.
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
const TIER = typeof args.quality === 'string' ? args.quality : 'high';
const OUT = resolve(ROOT, typeof args.out === 'string' ? args.out : 'docs/superpowers/evidence/stations-in-orbit');
const LABEL = typeof args.label === 'string' ? args.label : 'after';
const STEPS = new Set((typeof args.steps === 'string' ? args.steps : 'parked,yard,trip,hand,dock,chart,foot,flat').split(','));
const STATIONS = ['home', 'experience', 'projects', 'resume', 'contact', 'terminal'];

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
const r2 = (n) => Math.round(n * 100) / 100;
const shot = async (page, name) => {
  const png = await page.screenshot({ type: 'png' });
  await sharp(png).webp({ quality: 82 }).toFile(join(OUT, name));
};
const report = { label: LABEL, tier: TIER };
const seed = (store, now = null) => [
  ([entries, at]) => {
    for (const [k, v] of entries) window.localStorage.setItem(k, v);
    window.__tpKeepFrames = true;
    if (at !== null) Date.now = () => at;
  },
  [Object.entries({ 'tp-intro': '1', 'tp-start': '"universe"', 'tp-quality': TIER, 'tp-universe-ship': '"falcon"', ...store }), now],
];

// the scene's numbers for one station: where it is, the ship, the trip, the frame's cost
const read = (page, id) =>
  page.evaluate(async (sid) => {
    const u = window.__universe();
    const w = u.worlds();
    const m = w.movers.find((x) => x.id === sid);
    // (a station held still is no mover: its place is layout.js's, the same module the scene moves in place)
    const { POSITIONS } = await import('/src/components/universe/layout.js');
    return { t: w.t, station: [...POSITIONS[sid]], year: m?.year ?? null, ship: [u.ship.x, u.ship.y, u.ship.z], speed: u.ship.speed, heading: u.ship.heading, at: u.at, auto: u.auto, calls: u.calls, triangles: u.triangles, yard: [...document.querySelectorAll('[aria-modal="true"]')].map((el) => el.className || el.getAttribute('aria-labelledby') || 'dialog').join(' ') || null, held: u.held };
  }, id);
const waitScene = async (page, id) => {
  await page.waitForFunction(() => typeof window.__universe === 'function' && window.__universe().ship && window.__universeDebug?.state?.model, null, { timeout: 300000, polling: 250 });
  await page.waitForFunction(() => window.__universeDebug?.renderer?.domElement?.parentElement?.dataset.gl === 'on', null, { timeout: 600000, polling: 500 });
  if (id) await page.waitForFunction((sid) => window.__universe().at === sid && !window.__universe().auto, id, { timeout: 300000, polling: 500 });
};
// seconds of wall clock until fn(reading) holds, polled each second; null if it never did within `limit`
const until = async (page, id, fn, limit, each = null) => {
  const t0 = Date.now();
  for (;;) {
    const r = await read(page, id);
    each?.(r, (Date.now() - t0) / 1000);
    if (fn(r)) return { secs: (Date.now() - t0) / 1000, r };
    if (Date.now() - t0 > limit * 1000) return { secs: null, r };
    await page.waitForTimeout(1000);
  }
};

const errors = [];
const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
await ctx.addInitScript(...seed({}));
const page = await ctx.newPage();
page.on('pageerror', (e) => errors.push(String(e.message ?? e)));
let quarter = 0;
let saved = null;
try {
  await page.goto(`${base}/?quality=${TIER}#/universe/projects`, { waitUntil: 'domcontentloaded', timeout: 180000 });
  await waitScene(page, 'projects');
  await page.waitForTimeout(3000);
  const a = await read(page, 'projects');
  quarter = (a.year ?? 0) / 4;
  saved = { t: a.t, station: a.station, ship: a.ship };
  report.first = { moves: a.year !== null, year: a.year, calls: a.calls, triangles: a.triangles, off: r2(len(sub(a.ship, a.station))) };
  console.log(`parked    at projects: ${report.first.off} off it; the stations ${a.year ? `go round, a year of ${(a.year / 60).toFixed(1)} min` : 'stand still'}; calls ${a.calls}, triangles ${a.triangles}`);
  if (STEPS.has('parked')) await shot(page, `${LABEL}-parked.webp`);

  if (STEPS.has('parked') && a.year) {
    await page.waitForTimeout(13000);
    const b = await read(page, 'projects');
    await page.evaluate((s) => window.__universe().worldsBy(s), quarter);
    await page.evaluate(() => window.__universe().frames(6));
    const c = await read(page, 'projects');
    await shot(page, `${LABEL}-parked-quarter.webp`);
    const off = (r) => sub(r.ship, r.station);
    report.parked = { live: { secs: r2(b.t - a.t), moved: r2(len(sub(b.station, a.station))), drift: len(sub(off(b), off(a))) }, quarter: { moved: r2(len(sub(c.station, a.station))), drift: len(sub(off(c), off(a))), at: c.at } };
    console.log(`parked    ${report.parked.live.secs} s by itself: the station went ${report.parked.live.moved}, the ship stayed within ${report.parked.live.drift.toFixed(4)}; a quarter year on: ${report.parked.quarter.moved} gone, the ship within ${report.parked.quarter.drift.toFixed(4)}, at ${c.at}`);
    if (report.parked.live.drift > 0.05 || report.parked.quarter.drift > 0.05) fail('parked: the ship was left behind');
    if (c.at !== 'projects') fail(`parked: no longer at projects (${c.at})`);
  }

  if (STEPS.has('yard')) {
    const y0 = await read(page, 'projects');
    await page.keyboard.press('h');
    const open = await until(page, 'projects', (r) => r.yard, 30);
    if (open.secs === null) {
      fail('yard: H did not open the Hangar at projects');
      if ((await read(page, 'projects')).yard) await page.keyboard.press('Escape');
    }
    else {
      await page.waitForTimeout(15000);
      const y1 = await read(page, 'projects');
      await shot(page, `${LABEL}-yard.webp`);
      await page.keyboard.press('Escape');
      const shut = await until(page, 'projects', (r) => !r.yard, 30);
      const y2 = await read(page, 'projects');
      const drift = len(sub(sub(y2.ship, y2.station), sub(y0.ship, y0.station)));
      report.yard = { opened: r2(open.secs), panel: open.r.yard, moved: r2(len(sub(y1.station, y0.station))), drift, shut: shut.secs !== null, at: y2.at, held: y1.held };
      console.log(`yard      opened (${report.yard.panel}) in ${report.yard.opened} s; 15 s open, the station went ${report.yard.moved}, the ship stayed within ${drift.toFixed(4)} of it; shut ${report.yard.shut}, at ${y2.at}`);
      if (drift > 0.05) fail('yard: the ship was left behind while the Shipyard was open');
      if (y2.at !== 'projects') fail(`yard: no longer at projects (${y2.at})`);
    }
  }

  if (STEPS.has('trip')) {
    const went = await page.evaluate(() => window.__universeDebug.travel('contact', 'cruise'));
    if (!went) fail('trip: the autopilot would not set off');
    let nearest = Infinity;
    const trip = await until(page, 'contact', (r) => !r.auto && r.at === 'contact', 300, (r) => (nearest = Math.min(nearest, len(sub(r.ship, r.station)))));
    const r = trip.r;
    report.trip = { secs: trip.secs, ended: trip.secs !== null, auto: r.auto, at: r.at, off: r2(len(sub(r.ship, r.station))), nearest: r2(nearest), speed: r2(r.speed), calls: r.calls, triangles: r.triangles };
    await shot(page, `${LABEL}-trip-end.webp`);
    console.log(`trip      projects → contact: ${trip.secs === null ? 'never ended in 300 s' : `ended in ${trip.secs.toFixed(0)} s`}; at ${r.at}, ${report.trip.off} off it, auto ${r.auto}; calls ${r.calls}`);
    if (trip.secs === null) fail(`trip: the autopilot never finished (auto ${r.auto}, at ${r.at}, ${report.trip.off} off, nearest ${report.trip.nearest})`);
  }

  if (STEPS.has('hand')) {
    // Put ahead of Contact on its ring, 16 short of being at it (its reach + 8, ship.js's ORBIT_IN), at rest,
    // nose on it, and the throttle (W) held. Ahead, because headless Chromium draws in software: a frame
    // takes so long that the flight steps a twentieth of the wall clock, while the stations go round on
    // the wall clock (the frame rate is in the report); on a real device the ship closes at 3.3 against 1.
    const put = await page.evaluate(async () => {
      const u = window.__universe();
      const c0 = [...u.worlds().movers.find((x) => x.id === 'contact').at];
      await new Promise((r) => setTimeout(r, 1000));
      const c = u.worlds().movers.find((x) => x.id === 'contact').at;
      const v = [c[0] - c0[0], c[2] - c0[2]];
      const l = Math.hypot(...v) || 1;
      const d = 23.52 + 8 + 16;
      const x = c[0] + (v[0] / l) * d;
      const z = c[2] + (v[1] / l) * d;
      const heading = Math.atan2(-(c[0] - x), -(c[2] - z));
      window.__universeDebug.state.auto = null;
      window.__universeDebug.teleport(x, c[1] + 0.3, z, heading);
      window.__universeDebug.state.yaw = -heading; // (the hook moves the ship, not the camera's yaw the stick turns toward)
      const f0 = performance.now();
      await u.frames(10);
      return { off: Math.hypot(x - c[0], z - c[2]), fps: 10000 / (performance.now() - f0) };
    });
    await page.evaluate(() => (document.activeElement instanceof HTMLElement && document.activeElement.blur(), window.focus()));
    await page.keyboard.down('w');
    const trace = [];
    const hand = await until(page, 'contact', (r) => r.at === 'contact', 90, (r, secs) => trace.push([Math.round(secs), r2(len(sub(r.ship, r.station))), r2(r.speed)]));
    await page.keyboard.up('w');
    await page.waitForTimeout(4000);
    const r = await read(page, 'contact');
    report.hand = { from: r2(put.off), fps: r2(put.fps), secs: hand.secs, at: r.at, off: r2(len(sub(r.ship, r.station))), trace };
    await shot(page, `${LABEL}-hand.webp`);
    console.log(`hand      from ${report.hand.from} ahead of contact on its ring, at ${report.hand.fps} frames a second, flown in by hand: ${hand.secs === null ? 'never at it in 90 s' : `at it in ${hand.secs.toFixed(0)} s`}; then ${report.hand.off} off, at ${r.at}`);
    if (hand.secs === null) fail(`hand: never came to contact (${JSON.stringify(trace.slice(0, 10))})`);
  }

  if (STEPS.has('dock')) {
    const FROM = 80;
    // (the worlds' clock held to the time the ship has flown: what the wall clock ran past that is taken back)
    const sync = () =>
      page.evaluate(() => {
        const now = { wall: performance.now() / 1000, sim: window.__universeDebug.state.clock };
        const was = window.__dockSync ?? now;
        window.__dockSync = now;
        const over = now.wall - was.wall - (now.sim - was.sim);
        if (over > 0) window.__universe().worldsBy(-over);
      });
    const flown = () => page.evaluate(() => window.__universeDebug.state.clock);
    report.dock = [];
    for (const side of ['outside', 'ahead', 'behind']) {
      await page.evaluate(() => (window.__dockSync = null));
      const r0 = await read(page, 'projects');
      const p = r0.station;
      const out = Math.hypot(p[0], p[2]);
      const u = [p[0] / out, p[2] / out];
      const tan = [-u[1], u[0]]; // (the way the stations go round, from +x toward +z)
      const d = side === 'outside' ? u : side === 'ahead' ? tan : [-tan[0], -tan[1]];
      await page.evaluate(
        async ([x, y, z, heading]) => {
          window.__universeDebug.state.auto = null;
          window.__universeDebug.teleport(x, y, z, heading);
          window.__universeDebug.state.yaw = -heading;
          await window.__universe().frames(4);
        },
        [p[0] + d[0] * FROM, p[1] + 0.3, p[2] + d[1] * FROM, Math.atan2(d[0], d[1])],
      );
      await page.evaluate(() => (document.activeElement instanceof HTMLElement && document.activeElement.blur(), window.focus()));
      await sync();
      const f0 = await flown();
      const w0 = Date.now();
      let held = null;
      let at = null;
      await page.keyboard.down('w');
      while ((await flown()) - f0 < 120 && Date.now() - w0 < 1500000) {
        const r = await read(page, 'projects');
        if (r.at === 'projects') {
          at = (await flown()) - f0;
          break;
        }
        const want = Math.atan2(-(r.station[0] - r.ship[0]), -(r.station[2] - r.ship[2]));
        const err = Math.atan2(Math.sin(want - r.heading), Math.cos(want - r.heading)); // (> 0: it is to the left)
        const key = err > 0.06 ? 'ArrowLeft' : err < -0.06 ? 'ArrowRight' : null;
        if (key !== held) {
          if (held) await page.keyboard.up(held);
          if (key) await page.keyboard.down(key);
          held = key;
        }
        await sync();
        await page.waitForTimeout(120);
      }
      if (held) await page.keyboard.up(held);
      await page.keyboard.up('w');
      // let go: it coasts to a stop beside the station, then 8 s more of flown time to see it stays
      const settle = async (secs) => {
        const s0 = await flown();
        while ((await flown()) - s0 < secs) (await sync(), await page.waitForTimeout(400));
      };
      await settle(6);
      const a = await read(page, 'projects');
      await settle(8);
      const b = await read(page, 'projects');
      if (side === 'outside') await shot(page, `${LABEL}-dock.webp`);
      const off = (r) => sub(r.ship, r.station);
      const row = { side, from: FROM, flown: at === null ? null : r2(at), wall: r2((Date.now() - w0) / 1000), at: b.at, off: r2(len(off(b))), slid: r2(len(sub(off(b), off(a)))) };
      report.dock.push(row);
      console.log(`dock      by hand from ${FROM} ${side}: ${at === null ? 'never at it in 120 s flown' : `at it in ${row.flown} s flown`} (${row.wall} s of wall); let go, ${row.off} off it, at ${row.at}, and slid ${row.slid} in 8 s`);
      if (at === null) fail(`dock ${side}: never came to projects by hand`);
      else if (b.at !== 'projects') fail(`dock ${side}: let go, the ship is at ${b.at}`);
      if (row.slid > 0.2) fail(`dock ${side}: let go, it slid ${row.slid} against the station`);
    }
    await page.evaluate(() => (window.__dockSync = null));
  }

  if (STEPS.has('chart')) {
    const ids = ['home', 'experience', 'projects', 'resume', 'contact', 'terminal'];
    // (a mark is a point on the chart: an li of no size, placed where its place is)
    const marks = () =>
      page.evaluate(
        (list) =>
          Object.fromEntries(
            list.map((id) => {
              const b = document.querySelector(`.navmap li[data-id="${id}"]`)?.getBoundingClientRect();
              return [id, b ? [Math.round(b.x * 10) / 10, Math.round(b.y * 10) / 10] : null];
            }),
          ),
        ids,
      );
    const r0 = await read(page, 'projects');
    const quarter = (r0.year ?? 858.26) / 4;
    await page.keyboard.press('m');
    await page.waitForSelector('.navmap', { timeout: 60000 });
    await page.waitForTimeout(2500);
    const m0 = await marks();
    await shot(page, `${LABEL}-chart-0.webp`);
    await page.evaluate((q) => (window.__universe().worldsBy(q), window.__universe().frames(6)), quarter);
    await page.waitForTimeout(2500);
    const m1 = await marks();
    await shot(page, `${LABEL}-chart-quarter.webp`);
    // another station's card, picked from the list (the ship's own has none: it is where you are)
    await page.evaluate(() => [...document.querySelectorAll('.navmap button')].find((b) => b.innerText.trim().toLowerCase().startsWith('contact'))?.click());
    await page.waitForTimeout(1200);
    const about = await page.evaluate(() => document.querySelector('.navmap-about')?.innerText ?? null);
    await shot(page, `${LABEL}-chart-card.webp`);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(800);
    await page.evaluate((q) => (window.__universe().worldsBy(-q), window.__universe().frames(4)), quarter);
    const moved = Object.fromEntries(ids.filter((id) => m0[id] && m1[id]).map((id) => [id, r2(len(sub(m1[id], m0[id])))]));
    report.chart = { quarter: r2(quarter), at: r0.at, moved, about };
    console.log(`chart     the nav map a quarter year apart, from ${r0.at}: the stations' marks moved ${JSON.stringify(moved)} px; Contact's card: ${JSON.stringify(about)}`);
    const others = Object.entries(moved).filter(([id]) => id !== r0.at);
    // (the chart places a mark only for what is in its view: two or more of the others, each one moved)
    if (others.length < 2) fail(`chart: found ${others.length} of the other stations' marks`);
    if (r0.year && others.some(([, d]) => d < 2)) fail('chart: a station’s mark did not move in a quarter of its year');
    if (r0.year && !/a year of \d+ minutes/.test(about ?? '')) fail('chart: a station’s card does not say its year');
  }

  if (STEPS.has('foot')) {
    const landed = await page.evaluate(() => window.__universe().land()).catch(() => false);
    report.foot = { landed: Boolean(landed) };
    console.log(`foot      a station ${landed ? 'can' : 'cannot'} be landed at on foot`);
  }
} catch (e) {
  fail(`scene: ${e.message}`);
}
if (errors.length) console.log(`page errors: ${JSON.stringify(errors.slice(0, 5))}`);
report.errors = errors;
await ctx.close();

// ── the flat map at two times, a quarter year apart, a ship saved beside Projects at the first ──
if (STEPS.has('flat') && saved && quarter) {
  const SECTOR = 120000;
  const sector = saved.ship.map((v) => Math.floor((v + SECTOR / 2) / SECTOR));
  const where = { sector, at: saved.ship.map((v, i) => Math.round((v - sector[i] * SECTOR) * 100) / 100), heading: 0, place: 'projects', t: saved.t, round: true };
  const flat = {};
  for (const [name, t] of [['0', saved.t], ['quarter', saved.t + quarter]]) {
    const c = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
    await c.addInitScript(...seed({ 'tp-3d': 'off', 'tp-universe-where': JSON.stringify({ v: 1, data: where }) }, Math.round(t * 1000)));
    const p = await c.newPage();
    try {
      await p.goto(`${base}/#/universe`, { waitUntil: 'domcontentloaded', timeout: 180000 });
      await p.waitForSelector('.universe-flat .minimap-ship', { timeout: 120000 });
      await p.waitForTimeout(1500);
      flat[name] = await p.evaluate((ids) => {
        const mid = (el) => {
          const b = el?.getBoundingClientRect();
          return b ? [Math.round((b.x + b.width / 2) * 10) / 10, Math.round((b.y + b.height / 2) * 10) / 10] : null;
        };
        const dots = Object.fromEntries(ids.map((id) => [id, mid([...document.querySelectorAll('.universe-flat [data-id]')].find((el) => el.dataset.id === id))]));
        return { dots, ship: mid(document.querySelector('.universe-flat .minimap-ship')) };
      }, STATIONS);
      await shot(p, `${LABEL}-flat-${name}.webp`);
    } catch (e) {
      fail(`flat ${name}: ${e.message}`);
    }
    await c.close();
  }
  report.flat = flat;
  const turned = STATIONS.filter((id) => flat['0']?.dots[id] && flat.quarter?.dots[id] && len(sub(flat['0'].dots[id], flat.quarter.dots[id])) > 2);
  const shipGap = (f) => (f?.ship && f.dots.projects ? r2(len(sub(f.ship, f.dots.projects))) : null);
  console.log(`flat      3D off, a quarter year apart: ${turned.length} of 6 stations' dots moved; the saved ship ${shipGap(flat['0'])} px from Projects' dot, then ${shipGap(flat.quarter)} px`);
  report.flat.turned = turned;
}

if (STEPS.has('home')) {
  const STATION_IDS = ['home', 'experience', 'projects', 'resume', 'contact', 'terminal'];
  const T = Math.floor(Date.now() / 1000);
  const q = quarter || 858.26 / 4;
  const mini = {};
  for (const [name, t] of [['0', T], ['quarter', T + q]]) {
    const c = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
    // (a page with no scene reads the clock once as it draws: held at a time, so two shots are two times)
    await c.addInitScript(...seed({ 'tp-start': '"home"' }, Math.round(t * 1000)));
    const p = await c.newPage();
    try {
      // (the classic front page; the teaser mounts as it is scrolled near: Home.jsx's LazyMount)
      await p.goto(`${base}/#/`, { waitUntil: 'domcontentloaded', timeout: 180000 });
      for (let i = 0; i < 60 && !(await p.$('.minimap-teaser [data-id]')); i++) {
        await p.mouse.wheel(0, 900);
        await p.waitForTimeout(700);
      }
      await p.waitForSelector('.minimap-teaser [data-id]', { state: 'attached', timeout: 60000 });
      await p.evaluate(() => document.querySelector('.minimap-teaser')?.scrollIntoView({ block: 'center' }));
      await p.waitForTimeout(1500);
      mini[name] = await p.evaluate(
        () =>
          Object.fromEntries(
            [...document.querySelectorAll('.minimap-teaser li[data-id]')].map((el) => {
              const b = el.getBoundingClientRect();
              return [el.dataset.id, [Math.round(b.x * 100) / 100, Math.round(b.y * 100) / 100]];
            }),
          ),
      );
      await sharp(await p.locator('.minimap-teaser').screenshot({ type: 'png' })).webp({ quality: 85 }).toFile(join(OUT, `${LABEL}-home-minimap-${name}.webp`));
    } catch (e) {
      fail(`home ${name}: ${e.message}`);
    }
    await c.close();
  }
  const ids = Object.keys(mini['0'] ?? {});
  const stations = ids.filter((id) => STATION_IDS.includes(id));
  const moved = Object.fromEntries(ids.filter((id) => mini.quarter?.[id]).map((id) => [id, r2(len(sub(mini.quarter[id], mini['0'][id])))]).filter(([, d]) => d > 0));
  report.home = { quarter: r2(q), dots: ids.length, stations, moved };
  console.log(`home      the home page's mini-map, ${r2(q)} s apart: ${ids.length} dots, stations among them: ${stations.length ? stations.join(', ') : 'none'}; moved: ${JSON.stringify(moved)}`);
  if (!ids.length) fail('home: the mini-map showed no dots');
}

await writeFile(join(OUT, `report-${LABEL}.json`), `${JSON.stringify(report, null, 2)}\n`);
await browser.close();
server?.kill();
console.log(failed ? `${failed} failed` : `ok: ${OUT}`);
process.exit(failed ? 1 : 0);
