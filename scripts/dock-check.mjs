/* global window, document */
// Docking at a generated station, played in a browser (lane 3c of the docks
// plan; lane 3e the pad and touch): the ship put in front of the nearest
// station's mouth, parked; E; the run in, the lift, out on foot in the bay,
// walked through the lobby (its outfitter, the Shipyard opened and shut: lane
// 4d) into the concourse, its job board read, up to a stall and its dialog
// opened, a counter haggled, the good bought and shut (lanes 4b, 4c and 4e:
// the loader seen taking it on at the stall for the ship), into the bar and the
// workshop, each service opened and shut (lane 4d), back to the ship, E to
// board;
// the lift up and the launch, flying again. A shot at each, with the frame's
// draw calls and triangles (renderer.info, the whole frame) and the chip's
// textures and geometries, held against half the quality level's row of
// src/lib/budgets.js inside; any page error fails it.
//
// --input says whose hands: the keys (E, W, P, E by the ship), a controller
// (X docks, the left stick walks, Y the view, X by the ship), or a finger on a
// tablet held on its side (1180 × 820, scripts/lib/devices.mjs's, its quality
// the device's own unless --quality says: the dock line tapped, the touch
// stick, the View button, and the menu's Leave the station from the
// concourse, in place of the walk back). Every room is walked in Node
// (places/insideWalk.test.js); this walks the main way.
//
//   node scripts/dock-check.mjs [--input keys|pad|touch] [--sector 0,0,3] [--quality high|auto]
//     [--out docs/superpowers/evidence/docking] [--ship falcon] [--port 5298] [--scale 1] [--patience 1]
//
// Headless Chromium draws in software: a run takes some minutes, and its frame
// times say nothing of a real chip's. --patience multiplies every wait on the
// wall's clock (a leg's walk, a phase's coming), for a machine that draws
// slower: on two cores a walk across the bay alone takes four minutes. A
// frame's draws and triangles don't change with --scale, only its pixels.
import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { adapterFor, angleFor, findChromium, launchArgs } from './lib/chromium.mjs';
import { BUDGET_ROWS, budget } from '../src/lib/budgets.js';
import { DEVICES } from './lib/devices.mjs';
import { PAD_SCRIPT, across, dockNow as dockOf, doorOf, handsFor, parkAtStation, walkTo as walk } from './lib/dock-walk.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const args = {};
const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i++) if (argv[i].startsWith('--')) args[argv[i].slice(2)] = argv[i + 1]?.startsWith('--') ? true : argv[++i];
const input = String(args.input ?? 'keys');
if (!['keys', 'pad', 'touch'].includes(input)) throw new Error(`--input is keys, pad or touch, not ${input}`);
const sector = String(args.sector ?? '0,0,3').split(',').map(Number);
let quality = String(args.quality ?? (input === 'touch' ? 'auto' : 'high'));
const ship = String(args.ship ?? 'falcon'); // (the Falcon's people are the game's, not in a checkout: the cruiser's Rick is the site's own)
const out = resolve(ROOT, args.out ?? 'docs/superpowers/evidence/docking');
const port = Number(args.port ?? 5298);
const scale = Number(args.scale ?? 1);
const patience = Math.max(1, Number(args.patience ?? 1));
let half = null;
await mkdir(out, { recursive: true });
const tablet = DEVICES.find((d) => d.id === 'tablet-landscape');

const { createServer } = await import('vite');
process.chdir(ROOT);
const server = await createServer({ root: ROOT, server: { host: '127.0.0.1', port, strictPort: true, hmr: false, watch: null }, logLevel: 'error' });
await server.listen();
const browser = await chromium.launch({ executablePath: findChromium(), args: launchArgs({ angle: angleFor(), webgpu: false, adapter: adapterFor(), uncapped: false }) });
const screen = input === 'touch' ? { width: tablet.width, height: tablet.height } : { width: 1280, height: 800 };
const ctx = await browser.newContext({ viewport: screen, screen, deviceScaleFactor: scale, ...(input === 'touch' ? { hasTouch: true, userAgent: tablet.ua } : {}) });
ctx.setDefaultNavigationTimeout(300000);
await ctx.addInitScript((ship) => {
  const set = (k, v) => window.localStorage.setItem(k, v);
  set('tp-intro', '1');
  set('tp-start', '"universe"');
  set('tp-sound', 'off');
  set('tp-worlds', JSON.stringify('load'));
  set('tp-software', JSON.stringify('on'));
  set('tp-tour', 'skipped');
  set('tp-map3d', 'force');
  set('tp-universe-ship', JSON.stringify(ship));
  window.__tpNoShaderChecks = true;
}, ship);
if (input === 'pad') await ctx.addInitScript(PAD_SCRIPT);
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
const until = (fn, arg, timeout = 300000) => page.waitForFunction(fn, arg, { timeout: timeout * patience, polling: 250 }).then(
  () => true,
  () => false,
);
const dock = () => dockOf(page);
const hands = handsFor(page, input);
// (each leg's end, how long it took and where it stopped, in the report: a leg cut off by the wall's
// clock is told from one stopped by the station)
const legs = [];
const walkTo = async (to, secs, near, done) => {
  const t0 = Date.now();
  const me = await walk(page, hands, to, secs * patience, near, done);
  const leg = { to: [to.x, to.z].map((v) => Math.round(v * 10) / 10), at: me && [me.x, me.z].map((v) => Math.round(v * 10) / 10), room: me?.room ?? null, secs: Math.round((Date.now() - t0) / 1000) };
  legs.push(leg);
  console.log('leg', JSON.stringify(leg));
  return me;
};
// one whole frame's count, every pass in it (the renderer otherwise resets at
// each render()), and its draws by object path, the most first, to say what
// the calls are (universe-check.mjs --draws's way)
const frame = () =>
  page.evaluate(async () => {
    const d = window.__universeDebug;
    const { renderer } = d;
    const draws = new Map();
    const plain = renderer.renderBufferDirect;
    renderer.renderBufferDirect = function (camera, scene, geometry, material, object) {
      const path = [];
      for (let o = object; o && path.length < 4; o = o.parent) path.unshift(o.name || o.type);
      const key = `${path.join(' / ')} · ${material.type}`;
      const index = geometry.index ? geometry.index.count : (geometry.attributes.position?.count ?? 0);
      const had = draws.get(key) ?? { calls: 0, triangles: 0 };
      had.calls += 1;
      had.triangles += Math.round((index / 3) * (object.isInstancedMesh ? object.count : 1));
      draws.set(key, had);
      return plain.apply(this, arguments);
    };
    const auto = renderer.info.autoReset;
    renderer.info.autoReset = false;
    let calls = 0;
    let triangles = 0;
    try {
      for (let i = 0; i < 8 && calls === 0; i++) {
        renderer.info.reset();
        draws.clear();
        await window.__universe().frames(1);
        ({ calls, triangles } = renderer.info.render);
      }
    } finally {
      renderer.info.autoReset = auto;
      renderer.renderBufferDirect = plain;
    }
    const m = renderer.info.memory;
    const top = [...draws].sort((a, b) => b[1].calls - a[1].calls || b[1].triangles - a[1].triangles).slice(0, 12);
    return { calls, triangles, textures: m.textures, geometries: m.geometries, draws: Object.fromEntries(top) };
  });
const rows = [];
let failed = false;
const shot = async (name, extra = {}) => {
  await page.waitForTimeout(600);
  const row = { name, ...(await frame()), phase: (await dock()).phase, ...extra, shot: `${name}.jpg` };
  await page.screenshot({ path: join(out, row.shot), quality: 82, timeout: 30000 * patience });
  rows.push(row);
  console.log(JSON.stringify({ ...row, draws: undefined }));
  return row;
};
// a stall on the concourse (lane 4b): walked up to and faced, its prompt read (its sign, the hands'
// button), opened by the hands' press (E, X, the line tapped), its rows its family's alone, its vendor
// named; the first row haggled (lane 4c: along to its Haggle and pressed, Tab and Enter, the D-pad and A,
// a tap), a counter made and said, its price come no dearer; and shut (Esc, B, its close button); the
// frames with it open counted as the rest are
// up to a spot, turned to face it, its prompt read (its word and sign, the hands' button), and opened by the
// hands' press (E, X, the line tapped); a shot as it's faced when `name` is given
const useSpot = async (spot, name = null) => {
  await walkTo({ x: spot.x, z: spot.z }, 180, 0.6);
  const me = (await dock()).me;
  const want = Math.atan2(-(spot.px - me.x), -(spot.pz - me.z));
  await page.evaluate((dx) => window.__universeDebug.dock.turn(dx, 0), Math.atan2(Math.sin(me.yaw - want), Math.cos(me.yaw - want)));
  if (!(await until((id) => window.__universeDebug.dock.now().info?.spot?.id === id, spot.id, 30000))) throw new Error(`${input}: at the ${spot.kind} (${spot.id}), and it isn't found`);
  await page.waitForTimeout(600);
  const said = await page.evaluate(() => ({ text: document.querySelector('.universe-prompt')?.textContent ?? '', cap: document.querySelector('.universe-prompt-key')?.textContent ?? null }));
  if (name) await shot(name, { prompt: said.text, spot: { id: spot.id, kind: spot.kind, family: spot.family, sign: spot.sign } });
  if (!said.text.includes(spot.sign)) throw new Error(`${input}: at the ${spot.kind} the prompt says ${said.text}`);
  if (input !== 'touch' && said.cap !== (input === 'pad' ? 'X' : 'E')) throw new Error(`${input}: at the ${spot.kind} the prompt's key is ${said.cap}`);
  if (input === 'touch') await page.tap('.universe-prompt[data-key="E"]');
  else await hands.press('board');
  return said;
};
// back off a spot the way you'd come, two metres out from its prop, as a hand would: its goods' crates
// stand either side of where you stood, and the way on is rarely straight through one of them
const stepBack = async (spot) => {
  const [dx, dz] = [spot.x - spot.px, spot.z - spot.pz];
  const l = Math.hypot(dx, dz) || 1;
  await walkTo({ x: spot.x + (dx / l) * 2, z: spot.z + (dz / l) * 2 }, 60, 0.6);
};
const stallLeg = async () => {
  const me = (await dock()).me;
  const near = (s) => Math.hypot(s.x - me.x, s.z - me.z);
  const stall = (me.spots ?? []).filter((s) => s.room === 'concourse' && s.kind === 'stall').sort((a, b) => near(a) - near(b))[0];
  if (!stall) throw new Error('the concourse has no stall');
  await useSpot(stall, '7b-at-the-stall');
  if (!(await until(() => Boolean(document.querySelector('.stall-dialog .universe-market-rows li')), null, 30000))) throw new Error(`${input}: the press at the stall opened nothing`);
  await page.waitForTimeout(800);
  const rows = await page.evaluate(() => [...document.querySelectorAll('.stall-dialog .universe-market-rows li')].map((li) => li.dataset.family));
  await shot('7c-stall', { rows: rows.length });
  if (rows.some((f) => f !== stall.family)) throw new Error(`${input}: the ${stall.family} stall shows ${rows.join(', ')}`);
  const first = () =>
    page.evaluate(() => {
      const li = document.querySelector('.stall-dialog .universe-market-rows li');
      return { good: li?.dataset.good, k: li?.querySelector('[data-haggle]')?.dataset.haggle ?? null, buy: li?.querySelector('[data-price]')?.dataset.price ?? null, said: document.querySelector('.stall-dialog [role="status"]')?.textContent ?? '', who: document.querySelector('.stall-dialog .universe-market-vendor')?.textContent ?? null, answer: (() => {
          // (the vendor's answer: on their line, not over a row, and none of it cut off)
          const a = document.querySelector('.stall-dialog .universe-market-answer');
          const v = document.querySelector('.stall-dialog .universe-market-vendor')?.getBoundingClientRect();
          if (!a || !v) return null;
          const r = a.getBoundingClientRect();
          return { text: a.textContent, onVendor: r.top >= v.top - 1 && r.bottom <= v.bottom + 1, whole: a.scrollHeight <= a.clientHeight + 1 };
        })() };
    });
  const was = await first();
  if (!was.who || was.k !== '0') throw new Error(`${input}: the stall has no vendor to haggle with (${JSON.stringify(was)})`);
  const onHaggle = () => page.evaluate(() => document.activeElement?.dataset?.haggle !== undefined);
  if (input === 'touch') await page.tap('.stall-dialog .universe-market-rows li [data-haggle]');
  else {
    // (focus starts on the first row's first button that does something, its Buy: one along is its Haggle)
    for (let i = 0; i < 6 && !(await onHaggle()); i++) await hands.press('next');
    if (!(await onHaggle())) throw new Error(`${input}: going along the stall's buttons never reached Haggle`);
    await hands.press('pick');
  }
  if (!(await until(() => (document.querySelector('.stall-dialog [role="status"]')?.textContent ?? '').length > 0, null, 15000))) throw new Error(`${input}: Haggle said nothing`);
  await page.waitForTimeout(400);
  const now = await first();
  await shot('7d-haggled', { vendor: now.who, said: now.said, buy: [was.buy, now.buy].map(Number), k: now.k, answer: now.answer });
  if (!now.answer?.onVendor || !now.answer.whole) throw new Error(`${input}: the vendor's answer isn't whole on their line (${JSON.stringify(now.answer)})`);
  if (now.k !== '1') throw new Error(`${input}: Haggle made no counter (${JSON.stringify(now)})`);
  if (was.buy && now.buy && Number(now.buy) > Number(was.buy)) throw new Error(`${input}: a counter put the price up, ${was.buy} to ${now.buy}`);
  // (lane 4e: the good bought by the hands, Buy along from Haggle or tapped, the hold one more for it)
  const held = () => page.evaluate(() => Number((document.querySelector('.stall-dialog .stall-purse-hold b')?.textContent ?? '').split('/')[0]));
  const before = await held();
  const onBuy = () => page.evaluate(() => document.activeElement?.closest?.('.universe-market-rows li') && document.activeElement.dataset.price !== undefined);
  if (input === 'touch') await page.tap('.stall-dialog .universe-market-rows li [data-price]');
  else {
    for (let i = 0; i < 12 && !(await onBuy()); i++) await hands.press('next');
    if (!(await onBuy())) throw new Error(`${input}: going along the stall's buttons never reached Buy`);
    await hands.press('pick');
  }
  if (!(await until((n) => Number((document.querySelector('.stall-dialog .stall-purse-hold b')?.textContent ?? '').split('/')[0]) === n + 1, before, 15000))) throw new Error(`${input}: Buy put nothing in the hold`);
  await shot('7d2-bought', { good: now.good, hold: [before, await held()] });
  await hands.press('back');
  if (!(await until(() => !document.querySelector('.stall-dialog'), null, 10000))) throw new Error(`${input}: the stall's dialog would not shut`);
  await stepBack(stall);
  // (a loader out from beside the ship for it: turned to the stall, it's seen come and take the crate on)
  const me2 = (await dock()).me;
  const want = Math.atan2(-(stall.px - me2.x), -(stall.pz - me2.z));
  await page.evaluate((dx) => window.__universeDebug.dock.turn(dx, 0), Math.atan2(Math.sin(me2.yaw - want), Math.cos(me2.yaw - want)));
  if (!(await until((good) => (window.__universeDebug.dock.now().me?.sleds ?? []).some((s) => s.good === good), now.good, 10000))) throw new Error(`${input}: no loader set out for the ${now.good} bought`);
  if (!(await until(({ good, x, z }) => (window.__universeDebug.dock.now().me?.sleds ?? []).some((s) => s.good === good && s.crates > 0 && Math.hypot(s.x - x, s.z - z) < 4), { good: now.good, x: stall.x, z: stall.z }, 300000))) throw new Error(`${input}: the loader never took the ${now.good} on at the stall`);
  await shot('7d3-loader', { sleds: (await dock()).me?.sleds });
};
// a station's service (lane 4d), its room's way in walked first when it's off the concourse: the job board
// (the deliveries and the station's orders, or the word that there's none), the bar (its keeper's word),
// the workshop's bench (the works, the repairs and the cover, or that there's nothing); opened, its part
// checked, shot and shut, and back out to the concourse
const WHAT = {
  jobs: '.stall-dialog[data-spot="jobs"] :is(.universe-market-jobs, .universe-market-none)',
  bar: '.stall-dialog[data-spot="bar"] .stall-bar-lines li',
  bench: '.stall-dialog[data-spot="bench"] :is(.universe-market-works, .universe-market-repair, .universe-market-none)',
};
const serviceLeg = async (kind, name) => {
  let me = (await dock()).me;
  const spot = (me.spots ?? []).find((s) => s.kind === kind);
  if (!spot) throw new Error(`${input}: the station has no ${kind}`);
  const off = spot.room !== 'concourse';
  if (off) for (const at of across(me, 'concourse', spot.room)) await walkTo(at, 180, 0.8);
  me = (await dock()).me;
  if (me.room !== spot.room) throw new Error(`${input}: walked to the ${spot.room}, and in the ${me.room}`);
  const prompt = await useSpot(spot);
  if (!(await until((sel) => Boolean(document.querySelector(sel)), WHAT[kind], 30000))) throw new Error(`${input}: the press at the ${kind} opened nothing`);
  await page.waitForTimeout(800);
  const seen = await page.evaluate((k) => {
    const d = document.querySelector(`.stall-dialog[data-spot="${k}"]`);
    return { title: d?.querySelector('.stall-title')?.firstChild?.textContent ?? null, lines: [...(d?.querySelectorAll('.stall-bar-lines li, .universe-market-none, .universe-market-jobs li, .universe-market-works li') ?? [])].map((x) => x.textContent.trim().slice(0, 140)).slice(0, 4), rows: d?.querySelectorAll('.universe-market-rows li').length ?? 0 };
  }, kind);
  await shot(name, { prompt: prompt.text, spot: { id: spot.id, kind, room: spot.room, sign: spot.sign }, seen });
  if (seen.rows) throw new Error(`${input}: the ${kind} shows goods to trade`);
  await hands.press('back');
  if (!(await until(() => !document.querySelector('.stall-dialog'), null, 10000))) throw new Error(`${input}: the ${kind}'s dialog would not shut`);
  await stepBack(spot);
  if (off) for (const at of across((await dock()).me, spot.room, 'concourse')) await walkTo(at, 180, 0.8);
};
// the outfitter, by the lift (the lobby's terminal, else the bay's): the Hangar's Shipyard, opened by the
// hands' press and shut by them (Esc, Start, the menu's close), the walk going on after
const HANGAR = '.hangar-panel .hangar-body[data-tab="shipyard"], .hud-pause .hangar-body[data-tab="shipyard"]';
const yardLeg = async (name) => {
  const me = (await dock()).me;
  const spot = (me.spots ?? []).find((s) => s.kind === 'yard');
  if (!spot) throw new Error(`${input}: the station has no outfitter`);
  if (me.room !== spot.room) throw new Error(`${input}: the outfitter is in the ${spot.room}, and the walk in the ${me.room}`);
  const prompt = await useSpot(spot);
  if (!(await until((sel) => Boolean(document.querySelector(sel)), HANGAR, 30000))) throw new Error(`${input}: the press at the outfitter opened no Shipyard`);
  await page.waitForTimeout(1200);
  await shot(name, { prompt: prompt.text, spot: { id: spot.id, kind: 'yard', room: spot.room, sign: spot.sign } });
  await hands.press('menu');
  if (!(await until((sel) => !document.querySelector(sel), HANGAR, 10000))) throw new Error(`${input}: the Shipyard would not shut`);
  await page.waitForTimeout(800);
  if ((await dock()).phase !== 'inside') throw new Error(`${input}: after the Shipyard, not walking the station`);
};
try {
  await page.goto(`http://127.0.0.1:${port}/${quality === 'auto' ? '' : `?quality=${quality}`}#/universe`, { waitUntil: 'domcontentloaded' });
  if (!(await until(() => window.__universeDebug?.state?.model && document.querySelector('.universe-map')?.dataset.gl === 'on', null, 600000))) throw new Error('the map never came');
  // (the level drawn: the one asked for, or the device's own, lib/device's, asked of the page's dev server)
  if (quality === 'auto') quality = await page.evaluate(async () => (await import('/src/lib/device.js')).device().detail);
  if (!BUDGET_ROWS[quality]) throw new Error(`the page's quality level is ${quality}, not a row of budgets.js`);
  half = { tris: budget(quality).tris / 2, calls: budget(quality).calls / 2 };
  const coarse = await page.evaluate(() => window.matchMedia('(pointer: coarse)').matches);
  console.log('the map is in', JSON.stringify({ input, quality, coarse }));
  if (input === 'touch' && !coarse) throw new Error('a touch screen was asked for, and the page is not on one');
  const st = await parkAtStation(page, sector, until);
  console.log('station', st.id, st.name, st.model, st.size);
  await until((f) => Boolean(window.__universeDebug.places.drawn()[f]), `/models/universe/stations/${st.model.replace(/^st-/, '')}.glb`, 120000);
  await shot('1-parked', { prompt: await page.evaluate(() => document.querySelector('.universe-prompt')?.textContent ?? null) });
  // E: the key, the controller's X, or the dock line tapped (a touch screen's E)
  if (input === 'touch') await page.tap('.universe-prompt[data-key="E"]');
  else await hands.press('board');
  if (!(await until(() => window.__universeDebug.dock.now().phase === 'runIn', null, 10000))) throw new Error(`${input}: the press did not dock`);
  await page.waitForTimeout(1500);
  await shot('2-running-in');
  if (!(await until(() => window.__universeDebug.dock.now().phase === 'lift', null, 120000))) throw new Error('never reached the lift');
  await page.waitForTimeout(700);
  await shot('3-lift');
  if (!(await until(() => window.__universeDebug.dock.now().phase === 'inside', null, 180000))) throw new Error('the lift never came down');
  await page.waitForTimeout(1500);
  const bay = await shot('4-bay');
  let me = (await dock()).me;
  // through the lobby into the concourse
  const toLobby = doorOf(me, 'bay', 'lobby');
  await walkTo({ x: toLobby.x, z: toLobby.z + 3 }, 300); // (across the bay, the ship in view: the longest leg, near three minutes drawn in software)
  await walkTo({ x: toLobby.x, z: toLobby.z - 3 }, 180);
  await shot('5-lobby');
  me = (await dock()).me;
  if (me.room !== 'lobby') throw new Error(`${input}: walked to the lobby, and in the ${me.room}`);
  // (the outfitter by the lift, lane 4d: where the lobby has it; a station whose lobby has no terminal has it in the bay)
  if ((me.spots ?? []).some((s) => s.kind === 'yard' && s.room === 'lobby')) {
    await yardLeg('5b-outfitter');
    me = (await dock()).me;
  }
  const toConcourse = doorOf(me, 'lobby', 'concourse');
  await walkTo({ x: toConcourse.x, z: toConcourse.z + 2 }, 180);
  await walkTo({ x: toConcourse.x, z: toConcourse.z - 3 }, 180);
  // (turned to look along it, east: the rooms off it)
  await page.evaluate(() => window.__universeDebug.dock.turn(Math.PI / 2, 0));
  await page.waitForTimeout(1200);
  const concourse = await shot('6-concourse');
  if ((await dock()).me.room !== 'concourse') throw new Error(`${input}: walked to the concourse, and not in it`);
  // first person, the same way (P, Y, the View button), and back
  const eyes = () => page.evaluate(() => window.__universeDebug.dock.now().info?.eyes ?? null);
  await hands.press('view');
  await page.waitForTimeout(800);
  if ((await eyes()) !== true) throw new Error(`${input}: the view press did not put you in your own eyes`);
  await shot('7-first-person');
  await hands.press('view');
  await serviceLeg('jobs', '7e-job-board');
  await stallLeg();
  await serviceLeg('bar', '7f-bar');
  await serviceLeg('bench', '7g-workshop');
  if (input === 'touch') {
    // the menu's Leave the station, from where you are
    await page.tap('.hud-pause-chip');
    if (!(await until(() => Boolean(document.querySelector('.fm-foot-leave')), null, 20000))) throw new Error('the menu has no Leave the station');
    await shot('8-menu');
    await page.tap('.fm-foot-leave');
    if (!(await until(() => window.__universeDebug.dock.now().phase === 'rise', null, 10000))) throw new Error('Leave the station did not leave');
  } else {
    // back to the ship, and E (or X) beside it
    await walkTo({ x: toConcourse.x, z: toConcourse.z + 2 }, 180);
    await walkTo({ x: toLobby.x, z: toLobby.z - 2 }, 180);
    await walkTo({ x: toLobby.x, z: toLobby.z + 3 }, 180);
    me = (await dock()).me;
    await walkTo({ x: me.pad.x + 10, z: me.pad.z }, 180, 2, (now) => now.info?.near);
    // (the prompt names the hands' own button: the keys' E, a controller's X)
    const cap = await page.evaluate(() => document.querySelector('.universe-prompt-key')?.textContent ?? null);
    await shot('8-by-the-ship', { prompt: cap });
    if (cap !== (input === 'pad' ? 'X' : 'E')) throw new Error(`${input}: by the ship the prompt says ${cap}`);
    await hands.press('board');
    if (!(await until(() => window.__universeDebug.dock.now().phase === 'rise', null, 5000))) throw new Error(`${input}: the press by the ship did not board`);
  }
  await page.waitForTimeout(800);
  await shot('9-rise');
  if (!(await until(() => window.__universeDebug.dock.now().phase === 'launch', null, 300000))) throw new Error('the lift never came up');
  await page.waitForTimeout(600);
  await shot('10-launch');
  if (!(await until(() => window.__universeDebug.dock.now().phase === null, null, 300000))) throw new Error('never cleared the field');
  await page.waitForTimeout(2500);
  await shot('11-flying');
  for (const r of [bay, concourse]) {
    r.within = r.calls <= half.calls && r.triangles <= half.tris;
    if (!r.within) failed = true;
  }
} catch (e) {
  failed = true;
  errors.push(String(e));
  await page.screenshot({ path: join(out, 'failed.jpg'), quality: 80 }).catch(() => {});
  console.log('FAILED', String(e));
} finally {
  if (errors.length) failed = true;
  await writeFile(join(out, 'report.json'), JSON.stringify({ input, quality, ship, half, sector, rows, legs, errors }, null, 2));
  await browser.close();
  await server.close();
}
console.log(failed ? 'dock-check: failed' : 'dock-check: ok');
process.exit(failed ? 1 : 0);
