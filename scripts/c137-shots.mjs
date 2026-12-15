/* global window, document, getComputedStyle */
// Screenshots of Dimension C-137 (#/c-137) from where Morty stands, for
// checking how a place looks. Morty is sent to each view through the dev
// hook, the way a door sends him (window.__C137__.goto: a place that loads
// when it's entered is built first), and each shot waits till nothing's
// still loading (__C137__.ready()) and a few frames have been drawn. With
// the dev server up:
//
//   OUT=<dir> node scripts/c137-shots.mjs [name …]
//
// One PNG a view, <OUT>/<name>.png, of the world without its HUD (HUD=1
// keeps it). BASE sets the dev server (default http://127.0.0.1:5197),
// CHROME the browser (else the sandbox's Chromium, else a local Edge or
// Chrome), W and H the window (1280 × 720), FRAMES how many frames to wait
// once it's ready. Headless browsers draw in software (SwiftShader), slowly:
// the first view waits for the whole world to build. BACK=1 shoots each view
// turned round too (<name>-back.png); INFO=1 prints, first, the boot (seconds
// from the address to the first frame, and the megabytes fetched by then,
// all and only the assets: models, pictures and fonts),
// then a line a view, what the
// frame cost (the renderer's calls, triangles, geometries and textures, every
// pass), how long the place took to be ready, and how many of its crowd
// stand, the frame's time and, on one of the ten worlds, its weather as drawn;
// AT=<ms since 1970> sets the wall clock (a landing's weather is the forecast's
// by the clock); QUALITY=low|mid|high|ultra draws at that level (?quality=, lib/device:
// headless is low otherwise); STRICT=1 exits 1 on a page error, a file that
// won't load, or a place slower than READY_S seconds (150) to be ready.
import { chromium } from 'playwright-core';
import { existsSync, mkdirSync } from 'node:fs';

const BASE = process.env.BASE ?? 'http://127.0.0.1:5197';
const OUT = process.env.OUT ?? '.';
const W = Number(process.env.W ?? 1280);
const H = Number(process.env.H ?? 720);
const FRAMES = Number(process.env.FRAMES ?? 12);
const INFO = Boolean(process.env.INFO);
const BACK = Boolean(process.env.BACK);
const STRICT = Boolean(process.env.STRICT);
const READY_S = Number(process.env.READY_S ?? 150);
const QUALITY = process.env.QUALITY ? `?quality=${process.env.QUALITY}` : '';
const N = Math.PI / 2; // facing north (rules.js: a heading turns +x round to (cos face, -sin face))

// Where Morty stands for each view, as rules.js measures it: the area, and
// [x, z, face]. The camera is where the game puts it, behind him, unless
// `cam` swings it round as a drag would: [turn (radians, from behind him),
// pitch (the game's is 0.17; up to 0.95)]. `game`: Total Rickall started there
// with that seed, through the hook (__C137__.rickall), the camera behind his
// shoulder as the game has it. `fly`: in the street, the cruiser boarded and
// stood in the air at [x, y, z, yaw] (its nose (sin yaw, cos yaw)), the
// camera behind it as the game has it (the chase's rings show in flight).
// `y`: Morty stood that high, on a ledge there (Fantasy World's climb).
// (Indoors the game's camera sits 3.6 m back and is pulled in at a wall, so
// in the small rooms Morty stands where there's room behind him, and the
// camera looks down over his head.)
export const VIEWS = {
  // just in from the garage door, looking across the worktable: the portal, Portal panic, the hatch and Rick at his bench
  garage: { area: 'garage', at: [-299.4, 104.2, 1.85], cam: [0, 0.3] },
  // in the den's doorway, looking across the living room: Jerry on the couch, and Beth in the kitchen beyond
  living: { area: 'house', at: [-297.8, -6.6, -2.3], cam: [0.35, 0.3] },
  // just inside the door: Summer, her bed and her desk
  summer: { area: 'upstairs', at: [-301.4, 398.4, 2.6], cam: [0, 0.35] },
  // at the foot of the ladder, looking down the clone lab
  basement: { area: 'basement', at: [-300, 508, N] },
  // Total Rickall, where a game starts him: at the egg, turned to the living room and the crowd (seed 23: all six of the props in it)
  rickall: { area: 'house', at: [-305.7, -7.1, -0.5], game: 23 },
  // on the sidewalk at the foot of the front walk, the house and the garage ahead
  street: { area: 'street', at: [-8, -4, N] },
  // just in from Dr. Wong's door: the couch, the low table, and her in her armchair beyond
  wong: { area: 'wong', at: [-300, 902.6, N], cam: [0, 0.35] },
  // just in from Szechuan Palace's door: the tables under their lanterns, the dragon, the counter and the sauce case beyond
  szechuan: { area: 'szechuan', at: [-300, 1004.4, N], cam: [0, 0.4] },
  // out in the road before the house: Jerry's car-ship and Space Beth's ship on the lawn
  lawn: { area: 'street', at: [-5.5, 2.5, N], cam: [0, 0.12] },
  // on the far sidewalk, looking south over the houses at the Gotron and its ferret
  gotron: { area: 'street', at: [-3, 8.5, -N], cam: [0, -0.32] },
  // Rick's portal gun on the bench's arm, by the portal
  gun: { area: 'garage', at: [-301.6, 100.6, Math.PI * 0.95], cam: [0, 0.4] },
  // the multiverse's destinations (rickmorty/world/dimensions/), each from just in through its portal
  customs: { area: 'customs', at: [-400, 910.4, N], cam: [0, 0.25] },
  squanch: { area: 'squanch', at: [-400, 1016, N], cam: [0, 0.2] },
  gazorpazorp: { area: 'gazorpazorp', at: [-400, 1116, N], cam: [0, 0.2] },
  birdworld: { area: 'birdworld', at: [-400, 1216, N], cam: [0, 0.2] },
  fantasy: { area: 'fantasy', at: [-400, 1316, N], cam: [0, 0.2] },
  // Fantasy World's climb: the Stair Goblins' flight from the square, from beside it, a ring of the
  // beanstalk's shoots from on one, and the crown, level with the giants' cloud
  beanstalk: { area: 'fantasy', at: [-414.3, 1295.5, N], cam: [0, 0.3] },
  stairs: { area: 'fantasy', at: [-409, 1288, Math.PI], cam: [0, 0.2] },
  coil: { area: 'fantasy', at: [-427.51, 1282.91, N], y: 14.5, cam: [0.6, 0.15] },
  giants: { area: 'fantasy', at: [-421.9, 1281.6, N], y: 20.9, cam: [0.3, 0.05] },
  microverse: { area: 'microverse', at: [-400, 1403.4, N], cam: [0, 0.3] },
  anatomy: { area: 'anatomy', at: [-400, 1508.4, N], cam: [0, 0.25] },
  needful: { area: 'needful', at: [-400, 1601.4, N], cam: [0, 0.3] },
  jerryboree: { area: 'jerryboree', at: [-400, 1703.4, N], cam: [0, 0.3] },
  purge: { area: 'purge', at: [-400, 1816, N], cam: [0, 0.2] },
  pluto: { area: 'pluto', at: [-400, 1916, N], cam: [0, 0.2] },
  gearworld: { area: 'gearworld', at: [-400, 2016, N], cam: [0, 0.2] },
  // the sector's games: on the east clay tower's top beside its trunk, over the
  // clearing (its canopy clear of the camera); Gear World's square, facing the
  // great wheel; and Pluto's palace, facing the claims on its banners
  claytower: { area: 'birdworld', at: [-379.15, 1183.85, (-3 * Math.PI) / 4], y: 9.6, cam: [0, 0.2] },
  gearsquare: { area: 'gearworld', at: [-400, 2006, 1.107], cam: [0, 0.25] },
  palace: { area: 'pluto', at: [-400, 1892, N], cam: [0, 0.2] },
  vindicators: { area: 'vindicators', at: [-400, 2105.4, N], cam: [0, 0.3] },
  // in the middle of the hall, turned to the long window on the stars, its planet and moon
  vindicatorsout: { area: 'vindicators', at: [-398, 2100, 0], cam: [0, 0.05] },
  simulation: { area: 'simulation', at: [-400, 2215.4, N], cam: [0, 0.3] },
  storytrain: { area: 'storytrain', at: [-400, 2310.4, N], cam: [0, 0.2] },
  fortress: { area: 'fortress', at: [-400, 2413.4, N], cam: [0, 0.3] },
  froopyland: { area: 'froopyland', at: [-400, 2518, N], cam: [0, 0.2] },
  nimbus: { area: 'nimbus', at: [-400, 2618, N], cam: [0, 0.2] },
  gromflomites: { area: 'gromflomites', at: [-400, 2713.4, N], cam: [0, 0.3] },
  // the cruiser over the street, the chase's first rings ahead of it
  chase: { area: 'street', at: [-19, -8.3, N], fly: [-30, 11, -2, Math.PI / 2] },
  heistcon: { area: 'heistcon', at: [-400, 2812.4, N], cam: [0, 0.3] },
  snakeplanet: { area: 'snakeplanet', at: [-400, 2918, N], cam: [0, 0.2] },
  nuptia: { area: 'nuptia', at: [-400, 3018, N], cam: [0, 0.2] },
  gloopynoops: { area: 'gloopynoops', at: [-400, 3112.4, N], cam: [0, 0.3] },
  resort: { area: 'resort', at: [-400, 3218, N], cam: [0, 0.2] },
  schwifty: { area: 'schwifty', at: [-400, 3318, N], cam: [0, 0.2] },
  evilrick: { area: 'evilrick', at: [-400, 3415.4, N], cam: [0, 0.3] },
  cronenberg: { area: 'cronenberg', at: [-400, 3518, N], cam: [0, 0.2] },
  blooddome: { area: 'blooddome', at: [-400, 3618, N], cam: [0, 0.2] },
  prison: { area: 'prison', at: [-400, 3715.4, N], cam: [0, 0.3] },
  cablestudio: { area: 'cablestudio', at: [-400, 3813.4, N], cam: [0, 0.3] },
  dream: { area: 'dream', at: [-400, 3915.4, N], cam: [0, 0.3] },
  agency: { area: 'agency', at: [-400, 4015.4, N], cam: [0, 0.3] },
  meeseeksgolf: { area: 'meeseeksgolf', at: [-400, 4118, N], cam: [0, 0.2] },
  vat: { area: 'vat', at: [-400, 4207.4, N], cam: [0, 0.3] },
  dim35c: { area: 'dim35c', at: [-400, 4318, N], cam: [0, 0.2] },
  frundles: { area: 'frundles', at: [-400, 4418, N], cam: [0, 0.2] },
  // on Blips and Chitz's walkway, before the cabinet that plays: Plumbus Smash
  arcade: { area: 'arcade', at: [-295.5, 300, 0], cam: [0, 0.25] },
  // the agency, west of the hole in its floor and facing it: the sewer run's way in
  agencyhole: { area: 'agency', at: [-417.6, 4011.4, -1.02], cam: [0, 0.3] },
  // Heist-Con from Heistotron's plan, looking south over the booths, their alarms and the crew
  heistplan: { area: 'heistcon', at: [-394, 2790.2, -N], cam: [0, 0.35] },
};

const names = process.argv.slice(2);
for (const n of names) if (!VIEWS[n]) throw new Error(`no view ${n} (there are ${Object.keys(VIEWS).join(', ')})`);
mkdirSync(OUT, { recursive: true });

const exe = [
  process.env.CHROME,
  '/opt/pw-browsers/chromium-1194/chrome-linux/chrome',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
].find((p) => p && existsSync(p));
const browser = await chromium.launch({ executablePath: exe, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl'] });
const ctx = await browser.newContext({ viewport: { width: W, height: H } });
// (AT=<ms since 1970>: the wall clock set to that instant and running on from it, so a
// landing's weather, the forecast's by the clock, is the one asked for: rickmorty/air.js)
if (process.env.AT)
  await ctx.addInitScript((at) => {
    const real = Date.now.bind(Date);
    const off = at - real();
    Date.now = () => real() + off;
  }, Number(process.env.AT));
await ctx.addInitScript(() => {
  window.localStorage.setItem('tp-intro', '1');
  window.localStorage.setItem('tp-start', '"home"');
  window.localStorage.setItem('tp-worlds', '"load"'); // (a software browser is asked before the 3D downloads: always load)
  window.localStorage.setItem('tp-software', '"on"'); // (past the Star Wars worlds' GPU gate, lib/fit)
});
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
// (a file that won't load, by its address: the console's own line doesn't say which)
page.on('console', (m) => m.type() === 'error' && !m.text().startsWith('Failed to load resource') && errors.push(m.text()));
page.on('response', (r) => r.status() >= 400 && errors.push(`${r.status()} ${r.url()}`));
// (INFO: what was fetched before the first frame, the bytes on the wire as the network counted them)
// the code (scripts and styles, unminified on the dev server) apart from the rest (models, pictures, fonts)
let fetched = 0;
let assets = 0;
if (INFO) {
  const kind = new Map();
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Network.enable');
  cdp.on('Network.responseReceived', (e) => kind.set(e.requestId, e.type));
  cdp.on('Network.loadingFinished', (e) => {
    fetched += e.encodedDataLength;
    if (!['Script', 'Stylesheet', 'Document'].includes(kind.get(e.requestId))) assets += e.encodedDataLength;
  });
}
const opened = Date.now();
// (a cold dev server takes a while to serve the first page)
await page.goto(`${BASE}/${QUALITY}#/c-137`, { waitUntil: 'domcontentloaded', timeout: 600000 });
// the hook's there once the world's built; if it couldn't start, the page shows cards instead
await page.waitForFunction(() => window.__C137__?.goto || document.querySelector('.rm-world')?.dataset.mode === 'cards', null, { timeout: 600000, polling: 1000 });
if (!(await page.evaluate(() => Boolean(window.__C137__?.goto)))) throw new Error(`the 3D world didn't start (${errors.slice(0, 3).join('; ') || 'no errors'})`);
// (the boot: from the address to the hook, which is there once the street's first frame can be drawn)
if (INFO) console.log(JSON.stringify({ boot: true, bootS: Math.round((Date.now() - opened) / 100) / 10, fetchedMB: Math.round(fetched / 1e5) / 10, assetsMB: Math.round(assets / 1e5) / 10 }));
// the world at the top of the window, under the nav (it only draws while it's on screen)
await page.evaluate(() => document.querySelector('.rm-world')?.scrollIntoView({ block: 'start' }));
if (!process.env.HUD) await page.addStyleTag({ content: '.rm-world-stage > :not(.rm-world-canvas), .guide-btn, .guide-nudge { visibility: hidden !important; }' });

for (const name of names.length ? names : Object.keys(VIEWS)) {
  const { area, at, cam, game, fly, y } = VIEWS[name];
  await page.waitForFunction(() => window.__C137__.ready(), null, { timeout: 300000, polling: 250 });
  if (!(await page.evaluate(([a, x, z, f]) => window.__C137__.goto(a, x, z, f), [area, ...at]))) throw new Error(`${name}: Morty wouldn't go`);
  const asked = Date.now();
  await page.waitForFunction(() => window.__C137__.ready(), null, { timeout: 300000, polling: 250 });
  const readyS = (Date.now() - asked) / 1000;
  if (STRICT && readyS > READY_S) errors.push(`${name}: ${readyS.toFixed(0)} s to be ready (over ${READY_S})`);
  if (game) {
    if (!(await page.evaluate((seed) => window.__C137__.rickall(seed), game))) throw new Error(`${name}: Total Rickall wouldn't start`);
    await page.waitForFunction(() => window.__C137__.ready(), null, { timeout: 300000, polling: 250 });
  }
  // (stood there whole, where he was sent: sent to a ledge on the ground he'd be inside its column, and pushed off it)
  if (y)
    await page.evaluate(([x, z, y]) => {
      const s = window.__C137__.sim;
      s.m = { ...s.m, x, z, y, vy: 0, vx: 0, vz: 0, speed: 0, air: false };
    }, [at[0], at[1], y]);
  if (fly)
    await page.evaluate(([x, y, z, yaw]) => {
      const c = window.__C137__;
      c.board();
      c.sim.c = { ...c.sim.c, x, y, z, yaw, speed: 0, vy: 0 };
    }, fly);
  if (cam)
    await page.evaluate(([turn, pitch]) => {
      const s = window.__C137__.sim;
      s.yaw += turn;
      s.pitch = pitch;
      s.dragAt = s.t;
    }, cam);
  // a few frames drawn there (the camera settled, the figures posed), and the door's fade gone
  const f0 = await page.evaluate(() => window.__C137__.sim.frame);
  await page.waitForFunction((f) => window.__C137__.sim.frame >= f, f0 + FRAMES, { timeout: 120000, polling: 100 });
  await page.waitForFunction(() => getComputedStyle(document.querySelector('.rm-fade')).opacity === '0', null, { timeout: 10000 });
  // (a room built on the way in, a lazy one, shows a moment after the hook says it's ready)
  await page.waitForTimeout(1500);
  await page.locator('.rm-world-canvas').screenshot({ path: `${OUT}/${name}.png`, timeout: 120000 });
  console.log(`${OUT}/${name}.png`);
  if (INFO) {
    // (the busiest of a dozen frames: a level that draws every other frame reads nothing on the frame between)
    const info = await page.evaluate((a) => new Promise((done) => {
      let best = null;
      let n = 0;
      const tick = () => {
        const i = window.__C137__.api.info();
        if (!best || i.calls > best.calls) best = i;
        if (++n < 12) window.requestAnimationFrame(tick);
        else done({ ...best, crowd: window.__C137__.api.act?.(a, 'crowd') ?? null });
      };
      window.requestAnimationFrame(tick);
    }), area);
    // (the frame's time: the median gap of twenty frames drawn there; and the weather as drawn, on one of the ten worlds)
    const frameMs = await page.evaluate(() => new Promise((done) => {
      const gaps = [];
      let last = performance.now();
      const tick = () => {
        const now = performance.now();
        gaps.push(now - last);
        last = now;
        if (gaps.length < 20) window.requestAnimationFrame(tick);
        else done(gaps.sort((a, b) => a - b)[10]);
      };
      window.requestAnimationFrame(tick);
    }));
    const air = await page.evaluate(() => window.__C137__.api.air?.() ?? null);
    console.log(JSON.stringify({ view: name, readyS: Math.round(readyS), calls: info.calls, triangles: info.triangles, geometries: info.geometries, textures: info.textures, quality: info.quality, tier: info.tier, crowd: info.crowd, frameMs: Math.round(frameMs * 10) / 10, air }));
  }
  if (BACK) {
    await page.evaluate(() => {
      const s = window.__C137__.sim;
      s.yaw += Math.PI;
      s.dragAt = s.t;
    });
    const f1 = await page.evaluate(() => window.__C137__.sim.frame);
    await page.waitForFunction((f) => window.__C137__.sim.frame >= f, f1 + FRAMES, { timeout: 120000, polling: 100 });
    await page.locator('.rm-world-canvas').screenshot({ path: `${OUT}/${name}-back.png`, timeout: 120000 });
    console.log(`${OUT}/${name}-back.png`);
  }
}
if (errors.length) console.log('errors', errors.slice(0, 8));
await browser.close();
if (STRICT && errors.length) process.exit(1);
