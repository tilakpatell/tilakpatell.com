/* global window, document, requestAnimationFrame */
// How smooth the worlds draw, measured in a real browser on the real
// graphics chip: every frame's time, and what the graphics chip was sent in
// it (shaders linked, pictures and buffers uploaded, draws and triangles),
// so a hitch can be told from a slow scene and a hitch's cause named.
//
//   node scripts/perf-probe.mjs [journey ...]      (all of them with none named)
//   node scripts/perf-probe.mjs --list
//
// With BASE unset it starts its own Vite (on 5294) and stops it after; with
// BASE set (a dev server already up) it uses that. CHROME is the Chromium
// to drive (Playwright's own on a Mac, on Metal, uncapped: no vsync, no
// frame-rate limit, so a frame's time is what it cost). VIEW is the window
// (default 1470x956@2, a 13" laptop's retina screen), QUALITY pins the
// device tier (?quality=), GPU picks the backend a 'nodes' world draws on
// (?gpu=webgl|webgpu: a port's frame-time table is two runs of the same
// journey; a 'glsl' world is on the classic renderer either way, and each
// journey's report names the backend it was actually drawn on), OUT is
// where the JSON report goes; CAP=on keeps vsync (software GL: below).
// planet flight: begin
// FLY picks the /fly journey's planet (default Hoth).
// planet flight: end
// Each journey prints a table: a row per phase (load, idle, move...), with the frame
// times' spread (p50 to max, and `stdev`, the frame-to-frame deltas'
// standard deviation, pauses over 250 ms dropped: how even the pace was), the hitches (frames over 50 and 100 ms), what the worst
// frames were spent on, and `sizes`, the 3D canvases resized (each one
// waits on the graphics chip: a stall with no GL call named in it).
import { chromium } from 'playwright-core';
import { mkdirSync, writeFileSync } from 'node:fs';
import { joinTakes, late, mdRow, playOf, summarise } from './lib/perf-stats.mjs';
import { HEAVY } from './lib/perf-routes.mjs';
import { hot, recorder } from './lib/perf-recorder.mjs';
import { dockNow, doorOf, handsFor, parkAtStation, walkTo } from './lib/dock-walk.mjs';

const argv = process.argv.slice(2);
const profile = Boolean(process.env.PROFILE);
const trace = Boolean(process.env.TRACE);
const out = process.env.OUT ?? '.';
const quality = process.env.QUALITY ?? '';
const gpu = ['webgl', 'webgpu'].includes(process.env.GPU) ? process.env.GPU : null;
const [vw, vh, vdpr] = (process.env.VIEW ?? '1470x956@2').match(/(\d+)x(\d+)(?:@([\d.]+))?/).slice(1).map(Number);

// ── the journeys ──
// Each is (page, mark, h) => ..., h has the helpers. A phase runs from one
// mark to the next; the journey's last mark ends the last phase.
const wait = (page, ms) => page.waitForTimeout(ms);
const hold = async (page, key, ms) => {
  await page.keyboard.down(key);
  await wait(page, ms);
  await page.keyboard.up(key);
};
const canvasUp = (page, timeout = 180000) => page.waitForFunction(() => [...document.querySelectorAll('canvas')].some((c) => c.width > 300 && c.height > 200), null, { timeout });

// a world page: the load (from the address to its first frames), resting, then walking about
// (click: false where a click on the screen's middle would do something,
// Middle-earth's map flying into the place under it)
const worldPage = (route, { ready = canvasUp, move = 'KeyW', click = true } = {}) =>
  async function (page, mark) {
    mark('load');
    await page.goto(`${this.base}/${this.q}#${route}`, { waitUntil: 'domcontentloaded' });
    await ready(page);
    mark('settle');
    await wait(page, 4000);
    mark('idle');
    await wait(page, 6000);
    mark('move');
    if (click) await page.mouse.click(vw / 2, vh / 2).catch(() => {});
    await hold(page, move, 3000);
    await hold(page, 'KeyA', 1500);
    await hold(page, move, 3000);
    mark('end');
  };

const JOURNEYS = {
  // planet flight: begin (scripts/flight-island.mjs removes this block)
  // the planet flight (/fly/hoth): the ground streamed in at the start, then
  // 300 m/s north for 14 s, from the range onto the plains (a biome boundary
  // at z ≈ 1000), into the glacier (z ≈ −500), over Echo Base (z −800) and
  // back onto the plains (z ≈ −1550), and a long
  // bank round (the ship's dev hook, expanse/flight/module.js's __FLIGHT__)
  async fly(page, mark) {
    mark('load');
    // (FLY names another planet to fly)
    await page.goto(`${this.base}/${this.q}#/fly/${process.env.FLY ?? 'hoth'}`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.__FLIGHT__ && window.__RUNTIME__?.status === 'on', null, { timeout: 240000 });
    mark('settle');
    await page.waitForFunction(() => window.__FLIGHT__.stats().leaves > 100, null, { timeout: 120000 }).catch(() => {});
    await wait(page, 4000);
    mark('idle');
    await wait(page, 4000);
    mark('fly');
    await page.evaluate(() => (window.__FLIGHT__.ship = { speed: 300, pitch: 0, roll: 0 }));
    await page.keyboard.down('ShiftLeft');
    await wait(page, 14000);
    mark('bank');
    await hold(page, 'KeyD', 1200);
    await wait(page, 6000);
    await page.keyboard.up('ShiftLeft');
    mark('end');
  },
  // planet flight: end
  // a first visit's intro, from the address: the welcome, the crawl (CRAWL
  // seconds of it, 12 by default, then skipped), the cockpit (INTRO_RIDE
  // picks the vehicle: falcon, xwing, cruiser, rv) sat in and looked about,
  // the launch through the flash, and the universe map it comes out on
  async intro(page, mark) {
    mark('load');
    await page.goto(`${this.base}/${this.q}`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.welcome .btn-primary', { timeout: 120000 });
    mark('welcome');
    await wait(page, 2500);
    await page.click('.welcome .btn-primary');
    mark('crawl');
    await wait(page, Number(process.env.CRAWL ?? 12) * 1000);
    await page.keyboard.press('Escape');
    mark('board');
    await page.waitForSelector('.cockpit', { timeout: 240000 });
    if (process.env.INTRO_RIDE) {
      const n = ['falcon', 'xwing', 'cruiser', 'rv'].indexOf(process.env.INTRO_RIDE) + 1;
      if (n > 0) await page.keyboard.press(String(n));
    }
    await page.waitForSelector('.cockpit[data-ready]', { timeout: 240000 });
    mark('seated');
    await wait(page, 3000);
    mark('look');
    for (let i = 0; i <= 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      await page.mouse.move(vw / 2 + Math.cos(a) * vw * 0.35, vh / 2 + Math.sin(a) * vh * 0.25);
      await wait(page, 120);
    }
    mark('launch');
    await page.keyboard.press('Space');
    await page.waitForSelector('.cockpit', { state: 'detached', timeout: 120000 });
    mark('out');
    await wait(page, 6000);
    mark('end');
  },
  async universe(page, mark) {
    mark('load');
    await page.goto(`${this.base}/${this.q}#/universe`, { waitUntil: 'domcontentloaded' });
    // (the ship is there as the map is made; the map is on screen when its
    // box says so, data-gl="on" from useScene or useWorld alike: timed from
    // the ship, a map on the runtime was measured behind its loading screen)
    await page.waitForFunction(() => typeof window.__universe === 'function' && window.__universe().ship && document.querySelector('.universe-map')?.dataset.gl === 'on', null, { timeout: 300000 });
    mark('settle');
    await wait(page, 4000);
    mark('idle');
    await wait(page, 6000);
    mark('fly');
    await hold(page, 'KeyW', 4000);
    await hold(page, 'ArrowLeft', 2000);
    await page.keyboard.down('ShiftLeft');
    await hold(page, 'KeyW', 3000);
    await page.keyboard.up('ShiftLeft');
    mark('end');
  },
  // the map at its busiest, phase by phase, so a hitch is named by what
  // brought it: packs of hunters on the ship, the director's fights and
  // set pieces, a hyperspace jump to a wonder, a teleport into the
  // Expanse (a sector's things arriving at once) and a death with its
  // respawn. Its phases are the owner's three: bots, jumping, spawning.
  async universeStress(page, mark) {
    const until = (fn, arg, timeout = 120000) =>
      page
        .waitForFunction(fn, arg, { timeout, polling: 100 })
        .then(() => true)
        .catch(() => false);
    mark('load');
    await page.goto(`${this.base}/${this.q}#/universe`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => typeof window.__universe === 'function' && window.__universe().ship && window.__universeDebug?.state?.model && document.querySelector('.universe-map')?.dataset.gl === 'on', null, { timeout: 300000 });
    mark('settle');
    await wait(page, 4000);
    mark('cruise');
    await page.keyboard.down('KeyW');
    await wait(page, 3000);
    mark('bots');
    await page.evaluate(() => {
      const d = window.__universeDebug;
      const s = d.state.ship;
      for (const f of ['empire', 'pirates', 'empire']) d.hunters?.pack(f, s, { size: 6 });
      for (const id of ['battle', 'meteors', 'escort']) d.director?.soon(id);
    });
    await hold(page, 'ArrowLeft', 2000);
    await page.keyboard.down('KeyF');
    await wait(page, 6000);
    await page.keyboard.up('KeyF');
    await page.keyboard.up('KeyW');
    mark('jump');
    const to = await page.evaluate(() => {
      const d = window.__universeDebug;
      const w = d.wonders.find((x) => x.id === 'ember') ?? d.wonders[0];
      d.travel(w.id, 'hyper');
      return w.id;
    });
    await until(() => Boolean(window.__universeDebug.state.jump), null, 30000);
    await until(() => !window.__universeDebug.state.jump, null, 180000);
    mark(`arrive:${to}`);
    await wait(page, 5000);
    mark('teleport');
    await page.evaluate(() => window.__universeDebug.teleport(61000, 0, 0, -Math.PI / 2, 0));
    await wait(page, 8000);
    mark('respawn');
    await page.evaluate(() => window.__universeDebug.hurt(100000));
    await until(() => Boolean(window.__universeDebug.state.crash), null, 30000);
    await until(() => !window.__universeDebug.state.crash && window.__universeDebug.state.ship, null, 180000);
    mark('after');
    await wait(page, 5000);
    mark('end');
  },
  // the jump to hyperspace alone, with nothing else going on: a hop to a
  // world of the map and a long jump to a wonder, each from the ship coming
  // round to its drop out (`jump:<id>`), then the seconds after it lands
  // (`out:<id>`), so a hitch in the jump is not one of a fight's
  async universeJump(page, mark) {
    const until = (fn, arg, timeout = 120000) =>
      page
        .waitForFunction(fn, arg, { timeout, polling: 100 })
        .then(() => true)
        .catch(() => false);
    mark('load');
    await page.goto(`${this.base}/${this.q}#/universe`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => typeof window.__universe === 'function' && window.__universe().ship && window.__universeDebug?.state?.model && document.querySelector('.universe-map')?.dataset.gl === 'on', null, { timeout: 300000 });
    mark('settle');
    await wait(page, 6000);
    for (const id of ['marvel', 'ember']) {
      // (the drive charges between two jumps: asked again till it takes)
      await until((to) => Boolean(window.__universeDebug.state.jump) || (window.__universeDebug.travel(to, 'hyper'), false), id, 60000);
      mark(`jump:${id}`);
      await until(() => !window.__universeDebug.state.jump, null, 180000);
      mark(`out:${id}`);
      await wait(page, 5000);
    }
    mark('end');
  },
  async galaxy(page, mark) {
    mark('load');
    await page.goto(`${this.base}/${this.q}#/galaxy/tatooine`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.__galaxyDebug?.state?.ship && window.__RUNTIME__?.status === 'on', null, { timeout: 240000 });
    mark('settle');
    await wait(page, 4000);
    mark('idle');
    await wait(page, 5000);
    mark('fly');
    await hold(page, 'KeyW', 4000);
    await hold(page, 'ArrowLeft', 2000);
    mark('end');
  },
  // the galaxy's flown trip: down to Tatooine's surface, a walk, and back up
  async travel(page, mark) {
    await page.goto(`${this.base}/${this.q}#/galaxy/tatooine`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.__galaxyDebug?.state?.ship && window.__RUNTIME__?.status === 'on', null, { timeout: 240000 });
    await wait(page, 4000);
    await page.evaluate(() => {
      const { state } = window.__galaxyDebug;
      const r = state.sys.body.r;
      Object.assign(state.ship, { x: r * 1.6, y: r * 0.2, z: 0, speed: 0 });
    });
    await page.waitForSelector('.galaxy-land', { timeout: 120000 });
    mark('dive');
    await page.click('.galaxy-land');
    await page.waitForFunction(() => window.location.hash.includes('/surface'), null, { timeout: 300000 });
    mark('landing');
    const phase = () => page.evaluate(() => document.querySelector('.surface-page')?.dataset.phase ?? null);
    for (let i = 0; i < 40 && (await phase()) === 'landing'; i++) {
      await page.keyboard.press('Space');
      await wait(page, 1000);
    }
    await page.waitForFunction(() => document.querySelector('.surface-page')?.dataset.phase === 'walk', null, { timeout: 300000 });
    mark('walk');
    await hold(page, 'KeyW', 4000);
    await hold(page, 'KeyA', 1500);
    await hold(page, 'KeyW', 3000);
    mark('climb');
    await page.evaluate(() => document.querySelector('.surface-world')?.click());
    await page.waitForFunction(() => /#\/galaxy\/[a-z]+$/.test(window.location.hash), null, { timeout: 300000 });
    mark('space');
    await wait(page, 6000);
    mark('end');
  },
  // into planets' air (landing/sceneLanding.js, as scripts/descent-check.mjs
  // flies them): a fandom planet's dive (DIVE names it, Middle-earth unless
  // told) on into its world's page; then in generated space (E:1,0) the
  // nearest giant's plunge to its crash, the ship back out beside it, and the
  // nearest rocky body hit at the boost, its hot dive on into its flight
  async descent(page, mark) {
    const id = process.env.DIVE ?? 'middleearth';
    const until = (fn, arg, timeout = 300000) =>
      page
        .waitForFunction(fn, arg, { timeout, polling: 50 })
        .then(() => true)
        .catch(() => false);
    // (the second leg on a fresh page: the map stays mounted under the world
    // the dive went into, and a change of hash back to it found it held)
    const open = async (fresh = false) => {
      if (fresh) await this.fresh('#/universe');
      else await page.goto(`${this.base}/${this.q}#/universe`, { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => typeof window.__universe === 'function' && window.__universe().ship && window.__universeDebug?.state?.model && document.querySelector('.universe-map')?.dataset.gl === 'on', null, { timeout: 300000 });
      await wait(page, 2000);
      await page.keyboard.press('KeyW');
      await until(() => window.__universeDebug.state.clock > 0.5);
    };
    mark('load');
    await open();
    mark('settle');
    await wait(page, 4000);
    mark('cruise');
    await hold(page, 'KeyW', 3000);
    if (!(await page.evaluate((id) => window.__universeDebug.diveAt(id, 5.5), id))) throw new Error(`no dive into ${id}`);
    if (!(await until((id) => window.__universe().diving === id, id, 60000))) throw new Error(`${id}'s air didn't take the ship`);
    mark('dive');
    if (!(await until(() => !/#\/universe/.test(window.location.hash), null, 120000))) throw new Error(`${id}'s dive went nowhere`);
    mark('world');
    await wait(page, 3000);
    mark('reload');
    await open(true);
    await page.evaluate(() => window.__universeDebug.teleport(61000, 0, 0, -Math.PI / 2, 0));
    if (!(await until(() => window.__universeDebug.expanse.sector() === 'E:1,0' && window.__universeDebug.expanse.loaded().length >= 27, null, 600000))) throw new Error('E:1,0 never loaded');
    const { bodyFinder } = await import('./lib/endless-gas.mjs');
    const { findBody } = bodyFinder({ page, until });
    const gas = (await findBody('gas')).found;
    if (!gas) throw new Error('no giant in E:1,0');
    await page.evaluate((id) => window.__universeDebug.landing.diveAt(id), gas);
    mark('approach');
    await page.keyboard.down('KeyW');
    await until((id) => window.__universeDebug.landing.state().id === id || window.__universeDebug.landing.state().crushed === id, gas, 60000);
    await page.keyboard.up('KeyW');
    mark('plunge');
    await until((id) => window.__universeDebug.landing.state().crushed === id, gas, 60000);
    mark('crash');
    await until(() => !window.__universeDebug.state.crash, null, 120000);
    mark('back');
    await wait(page, 3000);
    const rock = (await findBody('rock')).found;
    if (!rock) throw new Error('no rocky body in E:1,0');
    await page.evaluate((id) => window.__universeDebug.landing.diveAt(id, 20), rock);
    mark('boost');
    await page.keyboard.down('KeyW');
    await page.keyboard.down('ShiftLeft');
    await until(() => Boolean(window.__universeDebug.state.crash) || Boolean(window.__universe().diving), null, 60000);
    await page.keyboard.up('ShiftLeft');
    await page.keyboard.up('KeyW');
    mark('hit');
    await until(() => !window.__universeDebug.state.crash, null, 120000);
    mark('back2');
    await wait(page, 3000);
    mark('end');
  },
  // down onto a planet of the universe map and out on foot (footScene.js):
  // set down from just off it by the dev hook, as scripts/landing-check.mjs
  // does, the crew out, a walk, then back to the ship, in and up, and a
  // while in space after. LAND names the planets (music's, with its lamps,
  // and Middle-earth's, unless told), one after another on the one page.
  async landing(page, mark) {
    const ids = (process.env.LAND ?? 'music,middleearth').split(',').filter(Boolean);
    mark('load');
    await page.goto(`${this.base}/${this.q}#/universe`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => typeof window.__universe === 'function' && window.__universe().ship, null, { timeout: 240000 });
    mark('settle');
    await wait(page, 4000);
    for (const id of ids) {
      // just off the planet, on its sunny side, still
      // (__universeDebug.planets is the planet powers' now, cataclysm/play.js:
      // the place is home.at's, the size the universe's own row's)
      const ok = await page.evaluate(async (id) => {
        const d = window.__universeDebug;
        const at = d.home.at(id);
        if (!at) return false;
        const { byId } = await import('/src/components/universe/universes.js');
        const [x, y, z] = at;
        const r = byId(id)?.size ?? 18;
        d.state.ship = { ...d.state.ship, x: x + r * 1.25, y: y + r * 0.3, z: z + r * 0.25, speed: 0, vy: 0 };
        return true;
      }, id);
      if (!ok) throw new Error(`no planet ${id}`);
      await wait(page, 2500);
      mark(`land:${id}`);
      if (!(await page.evaluate((id) => window.__universeDebug.startFoot({ id }), id))) throw new Error(`couldn't land on ${id}`);
      await page.waitForFunction(() => window.__universeDebug.foot.phase === 'walk', null, { timeout: 300000, polling: 200 });
      mark(`walk:${id}`);
      await hold(page, 'KeyW', 4000);
      await hold(page, 'KeyA', 1500);
      await hold(page, 'KeyW', 3000);
      // (back by the ship, the dev hook's way, and in)
      mark(`lift:${id}`);
      await page.evaluate(() => {
        const f = window.__universeDebug.foot;
        const S = f.debug;
        S.me = { ...S.me, n: S.spot.n };
        return f.board();
      });
      await page.waitForFunction(() => !window.__universeDebug.foot.phase, null, { timeout: 300000, polling: 200 });
      mark(`space:${id}`);
      await wait(page, 6000);
    }
    mark('end');
  },
  // a dock at a generated station (the docks plan's lane 3e): parked by the
  // mouth of the nearest station in DOCK_SECTOR (0,0,3 by default: Dykry
  // Dock, the universe's own), E, the run in and the lift (the inside built
  // under it), out on foot through the lobby into the concourse and back by
  // the ship, E, the lift up and the launch, flying again
  async dock(page, mark) {
    const sector = (process.env.DOCK_SECTOR ?? '0,0,3').split(',').map(Number);
    const until = (fn, arg, timeout) => page.waitForFunction(fn, arg, { timeout, polling: 250 }).then(() => true, () => false);
    const phase = (want, timeout = 300000) => page.waitForFunction((w) => window.__universeDebug.dock.now().phase === w, want, { timeout, polling: 100 });
    const hands = handsFor(page, 'keys');
    mark('load');
    await page.goto(`${this.base}/${this.q}#/universe`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => typeof window.__universe === 'function' && window.__universe().ship && document.querySelector('.universe-map')?.dataset.gl === 'on', null, { timeout: 300000 });
    await parkAtStation(page, sector, until);
    mark('parked');
    await wait(page, 4000);
    mark('runIn');
    await page.keyboard.press('e');
    await phase('lift');
    mark('lift');
    await phase('inside');
    mark('walk');
    let me = (await dockNow(page)).me;
    const toLobby = doorOf(me, 'bay', 'lobby');
    await walkTo(page, hands, { x: toLobby.x, z: toLobby.z + 3 }, 30);
    await walkTo(page, hands, { x: toLobby.x, z: toLobby.z - 3 }, 30);
    me = (await dockNow(page)).me;
    const toConcourse = doorOf(me, 'lobby', 'concourse');
    await walkTo(page, hands, { x: toConcourse.x, z: toConcourse.z + 2 }, 30);
    await walkTo(page, hands, { x: toConcourse.x, z: toConcourse.z - 6 }, 30);
    await walkTo(page, hands, { x: toConcourse.x, z: toConcourse.z + 2 }, 30);
    await walkTo(page, hands, { x: toLobby.x, z: toLobby.z - 2 }, 30);
    await walkTo(page, hands, { x: toLobby.x, z: toLobby.z + 3 }, 30);
    await walkTo(page, hands, { x: me.pad.x + 10, z: me.pad.z }, 40, 2, (now) => now.info?.near);
    mark('rise');
    await hands.press('board');
    await phase('launch');
    mark('launch');
    await phase(null);
    mark('flying');
    await wait(page, 5000);
    mark('end');
  },
  surface: worldPage('/galaxy/tatooine/surface', { ready: (p) => p.waitForFunction(() => document.querySelector('.surface-page')?.dataset.phase === 'walk' || document.querySelector('.surface-page')?.dataset.phase === 'landing', null, { timeout: 240000 }) }),
  // a big planet of the Rick and Morty sector on the surface engine
  // (rickmorty/planets/): the landing, then a walk toward the first place.
  // RM_PLANET names another (the Purge Planet's night mission is the most
  // on screen, `purge?mission=night`, once that planet has it).
  async rmPlanet(page, mark) {
    const route = process.env.RM_PLANET ?? 'gazorpazorp';
    const phase = () => page.evaluate(() => document.querySelector('.surface-page')?.dataset.phase ?? null);
    mark('load');
    await page.goto(`${this.base}/${this.q}#/c-137/${route}`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => ['landing', 'walk'].includes(document.querySelector('.surface-page')?.dataset.phase), null, { timeout: 240000 });
    mark('settle');
    await wait(page, 4000);
    // (the landing skipped, as a player who's seen it would)
    for (let i = 0; i < 40 && (await phase()) === 'landing'; i++) {
      await page.keyboard.press('Space');
      await wait(page, 1000);
    }
    await page.waitForFunction(() => document.querySelector('.surface-page')?.dataset.phase === 'walk', null, { timeout: 300000 });
    mark('walk');
    await page.mouse.click(vw / 2, vh / 2).catch(() => {});
    await hold(page, 'KeyW', 10000);
    mark('end');
  },
  avengers: worldPage('/avengers/compound', { ready: (p) => p.waitForSelector('.cw-canvas[data-on]', { timeout: 300000 }) }),
  shire: worldPage('/middle-earth/shire'),
  // Middle-earth's map, the hub of its places: the opening flight skipped
  // (tp-me-opening), Frodo walked on the 3D map; no click, which would fly
  // into whatever place was under it
  middleEarth: worldPage('/middle-earth', { click: false, ready: (p) => p.waitForFunction(() => !document.querySelector('.me-page[data-opening]') && document.querySelector('.me-atlas canvas[data-layer="gl"][data-on]'), null, { timeout: 300000 }) }),
  // the Death Star's page: its hero (a passive scene, scrolled past), then
  // the trench run below it, started and flown with the guns going
  async deathstar(page, mark) {
    mark('load');
    await page.goto(`${this.base}/${this.q}#/deathstar`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.ds-gl canvas[data-on]', { timeout: 240000 });
    mark('settle');
    await wait(page, 4000);
    mark('idle');
    await wait(page, 6000);
    mark('trench');
    await page.evaluate(() => document.querySelector('.trench-screen')?.scrollIntoView({ block: 'center' }));
    await page.waitForSelector('.trench-gl[data-on]', { timeout: 120000 });
    await page.click('.trench-go');
    await hold(page, 'KeyA', 1500);
    await page.keyboard.down('Space');
    await hold(page, 'KeyD', 3000);
    await hold(page, 'KeyW', 2000);
    await page.keyboard.up('Space');
    await wait(page, 4000);
    mark('end');
  },
  // inside the Death Star: the start screen skipped by its own deep link,
  // roaming (a story's conversations would stop the walk) as a rebel on the first station
  deathstarInside: worldPage('/deathstar/inside?side=rebel&station=ds1&mode=roam', { ready: (p) => p.waitForFunction(() => window.__RUNTIME__?.status === 'on' && window.__deathstar?.info().mode === 'play' && !document.querySelector('.ds-cover'), null, { timeout: 300000 }) }),
  abq: worldPage('/albuquerque'),
  // (ready once the world's canvas is live, its loading screen gone: the
  // galaxy behind the page is a big canvas long before the street is)
  c137: worldPage('/c-137', { ready: (p) => p.waitForFunction(() => document.querySelector('.rm-world-canvas[data-on]'), null, { timeout: 300000 }) }),
  // Cybertron's world (Iacon): ready once its loading line is gone (the
  // city behind the page is a canvas long before the world is); played from
  // the start in development (?autoplay), so the walk walks
  cybertron: worldPage('/cybertron?autoplay', { ready: (p) => p.waitForFunction(() => document.querySelector('.cyw') && !document.querySelector('.cyw-loading'), null, { timeout: 600000 }) }),
  invincible: worldPage('/invincible'),
  earth: worldPage('/earth'),
  minecraft: worldPage('/dot-matrix/minecraft'),
  // the Road (/middle-earth/road) from Moria's first metre: the world up,
  // then 40 s of the road walking itself (the save cleared first, so no
  // resume card holds it)
  async road(page, mark) {
    mark('load');
    await page.goto(`${this.base}/${this.q}#/middle-earth/road?at=moria`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.__ROAD__ && window.__RUNTIME__?.status === 'on', null, { timeout: 300000 });
    mark('settle');
    await wait(page, 4000);
    mark('walk');
    await page.evaluate(() => window.__ROAD__.world.setAuto(true));
    await wait(page, 40000);
    mark('end');
  },
  // Minecraft walked 200 blocks each way along x and z, a block every 100 ms
  // (a sprint's pace and more), so chunks keep arriving and going
  async minecraftWalk(page, mark) {
    mark('load');
    await page.goto(`${this.base}/${this.q}#/dot-matrix/minecraft`, { waitUntil: 'domcontentloaded' });
    // (past the game's password, to the tribute)
    await page.getByRole('button', { name: /Walk the tribute/ }).click({ timeout: 120000 });
    await page.waitForFunction(() => window.__RUNTIME__?.status === 'on' && window.__RUNTIME__.current?.world?.game, null, { timeout: 180000 });
    // (the same world every run: seed 1, at its spawn)
    await page.evaluate(() => window.__RUNTIME__.current.world.newWorld(1));
    await page.waitForFunction(() => {
      const g = window.__RUNTIME__.current.world.game;
      return g.world.loaded(g.player.x, g.player.z);
    }, null, { timeout: 180000 });
    mark('settle');
    await wait(page, 4000);
    for (const [name, dx, dz] of [['east', 1, 0], ['west', -1, 0], ['south', 0, 1], ['north', 0, -1]]) {
      mark(name);
      for (let i = 0; i < 200; i++) {
        await page.evaluate(([dx, dz]) => {
          const { world } = window.__RUNTIME__.current;
          const p = world.game.player;
          world.debug.teleport(p.x + dx, 120, p.z + dz);
        }, [dx, dz]);
        await wait(page, 100);
      }
    }
    mark('end');
  },
  // the Mario 64 tribute (lane P1's second port): started from its title,
  // then the castle grounds walked about
  async mario64(page, mark) {
    mark('load');
    await page.goto(`${this.base}/${this.q}#/dot-matrix/64`, { waitUntil: 'domcontentloaded' });
    // (the page opens on the N64, asking for a ROM: past it to the tribute,
    // by either of its buttons, then its title's Start)
    await page.getByRole('button', { name: /play the fan tribute/i }).first().click({ timeout: 120000 });
    await page.click('.m64-start', { timeout: 240000 });
    await page.waitForFunction(() => window.__RUNTIME__?.status === 'on' && window.__RUNTIME__.current?.world?.game?.mode === 'play', null, { timeout: 240000 });
    mark('settle');
    await wait(page, 4000);
    mark('idle');
    await wait(page, 6000);
    mark('move');
    await hold(page, 'KeyW', 3000);
    await hold(page, 'KeyA', 1500);
    await hold(page, 'KeyW', 3000);
    mark('end');
  },
  // Hogwarts (/hogwarts), already sorted so it opens on the grounds: the
  // load, the lawn stood on and walked, the Great Hall gone into, and a
  // match on the pitch (module.js's development hook, __HOGWARTS__;
  // scripts/hogwarts-check.mjs stands at each fixed pose on each tier)
  async hogwarts(page, mark) {
    await page.addInitScript(() => window.localStorage.getItem('tp-hogwarts') ?? window.localStorage.setItem('tp-hogwarts', JSON.stringify({ v: 1, data: { arrived: 1, house: 'gryffindor', sorted: 1 } })));
    mark('load');
    await page.goto(`${this.base}/${this.q}#/hogwarts?at=lawn`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.__HOGWARTS__ && window.__RUNTIME__?.status === 'on', null, { timeout: 600000 });
    mark('settle');
    await wait(page, 4000);
    mark('lawn');
    await wait(page, 6000);
    mark('walk');
    await page.mouse.click(vw / 2, vh / 2).catch(() => {});
    await hold(page, 'KeyW', 3000);
    await hold(page, 'KeyA', 1500);
    await hold(page, 'KeyW', 3000);
    // (the door: from the press to the door's veil whole black, the lawn still
    // showing, its own phase; the hall from black on. The page notes the wall
    // time the veil (rooms/host.js's rooms:cover) first stands at full black)
    mark('door');
    await page.evaluate(() => {
      window.__probeBlack = null;
      const scene = window.__HOGWARTS__.world.scene;
      const look = () => {
        const v = scene.getObjectByName('rooms:cover');
        if (v?.visible && v.material.opacity >= 1) window.__probeBlack = Date.now();
        else requestAnimationFrame(look);
      };
      requestAnimationFrame(look);
    });
    const pressed = Date.now();
    await page.evaluate(() => window.__HOGWARTS__.room('greatHall').then(() => true));
    const black = await page.evaluate(() => window.__probeBlack);
    console.log(`  hogwarts: the press to black ${black ? `${black - pressed} ms` : 'never'}`);
    mark('hall', black ?? Date.now());
    await wait(page, 8000);
    mark('pitch');
    await page.evaluate(() => {
      window.__HOGWARTS__.world.out();
      window.__HOGWARTS__.go('pitch');
      window.__HOGWARTS__.match(1);
    });
    await wait(page, 10000);
    mark('end');
  },
  music: worldPage('/music'),
  scranton: worldPage('/scranton'),
  citadel: worldPage('/c-137/citadel'),
  dotmatrix: worldPage('/dot-matrix'),
  caribbean: worldPage('/caribbean'),
};

if (argv.includes('--list')) {
  console.log(Object.keys(JOURNEYS).join('\n'));
  process.exit(0);
}
const picked = argv.filter((a) => !a.startsWith('--'));
// (--heavy: the worlds the performance lanes are judged on, scripts/lib/perf-routes.mjs)
const names = argv.includes('--heavy') ? HEAVY.map((h) => h.journey) : picked.length ? picked : Object.keys(JOURNEYS);
const routeOf = (n) => HEAVY.find((h) => h.journey === n)?.route ?? n;
// (MACHINE names the chip in the evidence table's rows: "RTX 5090", "Radeon 740M")
const machine = process.env.MACHINE ?? '';
for (const n of names) if (!JOURNEYS[n]) throw new Error(`no journey ${n} (--list)`);

let server = null;
let base = process.env.BASE;
if (!base) {
  const { createServer } = await import('vite');
  server = await createServer({ server: { host: '127.0.0.1', port: 5294, strictPort: true, hmr: false, watch: null }, logLevel: 'error' });
  await server.listen();
  base = 'http://127.0.0.1:5294';
}
const { adapterFor, angleFor, findChromium, launchArgs } = await import('./lib/chromium.mjs');
const chrome = findChromium();
if (!chrome) throw new Error('no Chromium (set CHROME=/path/to/chrome)');
// (the machine's own chip, uncapped, so a frame's time is what it cost;
// scripts/lib/chromium.mjs. CAP=on keeps vsync: on software GL (the cloud
// container's SwiftShader) an uncapped page fills the GPU process's command
// buffer and every frame's GL calls wait on it, so `main` measures how fast
// the CPU rasterises, not the page's JavaScript: Mario 64 at play, 84 ms a
// frame in rAF on the classic renderer and 209 on the node one uncapped,
// 5.6 and 3.2 capped. Compare two runs on the same setting only.)
const capped = process.env.CAP === 'on';
const args = launchArgs({ angle: angleFor(), webgpu: gpu === 'webgpu', adapter: adapterFor(), uncapped: !capped });
if (process.platform === 'darwin') args.push('--enable-gpu-rasterization');
const browser = await chromium.launch({ executablePath: chrome, args });
const report = {};
mkdirSync(out, { recursive: true });
try {
  for (const name of names) {
    const ctx = await browser.newContext({ viewport: { width: vw, height: vh }, deviceScaleFactor: vdpr || 1 });
    // (Vite's first transform of the whole site, on a busy machine, runs past Playwright's 30 s)
    ctx.setDefaultNavigationTimeout(240000);
    await ctx.addInitScript((firstVisit) => {
      const set = (k, v) => window.localStorage.setItem(k, v);
      // (the intro's journey is a first visit: the intro not yet seen)
      if (!firstVisit) set('tp-intro', '1');
      set('tp-start', '"universe"');
      set('tp-sound', 'off');
      set('tp-worlds', JSON.stringify('load'));
      set('tp-software', JSON.stringify('on')); // (past the Star Wars worlds' GPU gate, lib/fit: a software GL is the point here)
      set('tp-tour', 'skipped');
      set('tp-universe-ship', JSON.stringify('xwing'));
      // (no reading back every shader's log: the built site doesn't, and it waits on each link)
      window.__tpNoShaderChecks = true;
      window.sessionStorage.setItem('tp-galaxy-intro', '1');
      // (Middle-earth's opening flight skipped, and its 3D map drawn even on
      // a software GL, which it otherwise leaves out for the flat one)
      window.sessionStorage.setItem('tp-me-opening', '1');
      set('tp-map3d', 'force');
    }, name === 'intro');
    if (trace) await ctx.addInitScript(() => (window.__probeTrace = true));
    await ctx.addInitScript(recorder);
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
    // (lib/three/frameGuard names, in development, what still compiles mid-frame)
    const slips = new Map();
    page.on('console', (m) => {
      const t = m.text();
      if (t.startsWith('[frameGuard]')) slips.set(t, (slips.get(t) ?? 0) + 1);
    });
    // (marked by the wall clock here, so a page frozen mid-frame can't hold a mark back)
    const marks = [];
    const cdp = profile ? await ctx.newCDPSession(page) : null;
    const profiles = [];
    let profiling = null;
    // (a mark may carry the wall time the page itself noted for it: a veil gone black)
    const mark = (n, at = Date.now()) => {
      marks.push([n, at]);
      if (!cdp) return;
      // (each phase its own CPU profile: stopped and started on the mark)
      const was = profiling;
      profiling = n;
      cdp
        .send('Profiler.stop')
        .then(({ profile: p }) => was && profiles.push([was, p]))
        .catch(() => {})
        .then(() => n !== 'end' && cdp.send('Profiler.start'))
        .catch(() => {});
    };
    if (cdp) {
      await cdp.send('Profiler.enable');
      await cdp.send('Profiler.setSamplingInterval', { interval: 500 });
    }
    // (h.fresh(hash): a leg on a new document, the page loaded again at that
    // hash, the frames so far kept: a change of hash alone keeps the page,
    // and with it whatever the last leg left mounted)
    const carried = [];
    const h = {
      base,
      q: `?${[quality && `quality=${quality}`, gpu && `gpu=${gpu}`].filter(Boolean).join('&')}`.replace(/^\?$/, ''),
      async fresh(hash) {
        carried.push(await page.evaluate(() => window.__probe?.take()).catch(() => null));
        const search = new URLSearchParams(this.q.replace(/^\?/, ''));
        search.set('leg', String(carried.length + 1));
        await page.goto(`${this.base}/?${search}${hash}`, { waitUntil: 'domcontentloaded' });
      },
    };
    const t0 = Date.now();
    let failed = null;
    try {
      // (the first mark comes once the page and its recorder are up)
      await JOURNEYS[name].call(h, page, mark);
    } catch (err) {
      failed = String(err).split('\n')[0];
      mark('end');
    }
    // (the backend the world was drawn on: rt.gfx's kind while a world is
    // mounted on the runtime, and whether three found a WebGPU device under
    // it; else the contexts the page made, a world with a renderer of its own)
    const onRuntime = await page.evaluate(() => (window.__RUNTIME__?.current && window.__RUNTIME__?.gfx ? `${window.__RUNTIME__.gfx.backend}${window.__RUNTIME__.gfx.renderer?.backend?.isWebGPUBackend ? ' (WebGPU device)' : ''}` : null)).catch(() => null);
    const data = joinTakes([...carried, await page.evaluate(() => window.__probe?.take()).catch(() => null)]);
    const drawnOn = onRuntime ?? (data?.kinds?.length ? `own: ${data.kinds.join('+')}` : null);
    const pageMarks = data ? marks.map(([n, t]) => [n, t - data.origin]) : [];
    const rows = data ? summarise({ ...data, marks: pageMarks }) : [];
    // (the play: the frames after the world settled, summed as one phase)
    const span = playOf(pageMarks);
    const play = data && span && !failed ? (summarise({ ...data, marks: [['play', span[0]], ['end', span[1]]] })[0] ?? null) : null;
    const lateMade = data ? late(data.frames, pageMarks) : null;
    const ready = data && marks.find((m) => m[0] === 'settle');
    if (cdp) {
      await new Promise((r) => setTimeout(r, 300));
      for (const [phase, p] of profiles) console.log(`  cpu in ${phase}: ${hot(p)}`);
      // (PROFILE=keep writes each phase's profile beside the report, for
      // DevTools or a script that sums a caller's whole time)
      if (process.env.PROFILE === 'keep') for (const [phase, p] of profiles) writeFileSync(`${out}/${name}-${phase.replace(/[^a-z0-9-]/gi, '_')}.cpuprofile`, JSON.stringify(p));
    }
    report[name] = { route: routeOf(name), machine, quality, backend: gpu ?? 'default', drawnOn, rows, play, late: lateMade, errors, failed, secs: Math.round((Date.now() - t0) / 1000), readyS: ready ? Math.round((ready[1] - data.origin) / 100) / 10 : null, heapMB: data?.heap ? Math.round(data.heap / 1048576) : null };
    console.log(`\n== ${name}${failed ? `  (stopped: ${failed})` : ''}  on ${drawnOn ?? '?'}  ready ${report[name].readyS}s  total ${report[name].secs}s  heap ${report[name].heapMB} MB  late pipelines ${lateMade ?? '-'}${errors.length ? `  errors ${errors.length}` : ''}`);
    const pw = Math.max(9, ...rows.map((r) => r.phase.length));
    // (main: the ms a frame spent in requestAnimationFrame callbacks; gpu:
    // the G1 clock's, a dash off it; w1: the worst 1 %'s mean; loafs and
    // block: the long animation frames and their blocking ms; pipes: WebGPU
    // pipelines made; progs: programs live, GL's and WebGPU's pipelines)
    const col = (v, n) => String(v ?? '-').padStart(n);
    console.log(`${'phase'.padEnd(pw)}  secs  fps    p50   p95 stdev   p99    w1   max  >50 >100  main   gpu loafs block links pipes progs   mid texMB bufMB draws ktris sizes`);
    for (const r of [...rows, ...(play ? [play] : [])]) {
      console.log(
        [r.phase.padEnd(pw), col(r.secs, 5), col(r.fps, 5), col(r.p50, 6), col(r.p95, 5), col(r.stdev, 5), col(r.p99, 5), col(r.w1, 5), col(r.max, 5), col(r.over50, 4), col(r.over100, 4), col(r.main, 5), col(r.gpu, 5), col(r.loafs, 5), col(r.block, 5), col(r.links, 5), col(r.pipes, 5), col(r.progs, 5), col(r.mid, 5), col(r.texMB, 5), col(r.bufMB, 5), col(r.draws, 5), col(r.ktris, 5), col(r.sizes, 5)].join(' '),
      );
    }
    for (const r of rows) {
      const bad = r.worst.filter((w) => w.ms > 50);
      if (!bad.length) continue;
      console.log(`  worst in ${r.phase}: ${bad.map((w) => `${w.ms}ms[links ${w.links}, tex ${w.tex}/${w.texMB}MB, buf ${w.bufMB}MB, gl ${w.glMs}ms${w.slow ? ` (${w.slow.trim()})` : ''}${trace ? `, draws ${w.drawMs}ms` : ''}${w.scripts.length ? `; ${w.scripts.map((s) => `${s.fn || '?'}@${s.url.split('/').slice(-2).join('/')} ${s.ms}ms`).join(', ')}` : ''}]`).join('  ')}`);
    }
    if (process.env.STACKS && data?.stacks?.length) {
      console.log('  slow GL calls, by caller:');
      for (const [k, ms] of data.stacks) console.log(`    ${Math.round(ms)}ms ${k}`);
    }
    if (slips.size) {
      console.log('  mid-frame compiles:');
      for (const [t, n] of [...slips.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12)) console.log(`    ${n}× ${t.slice(13)}`);
    }
    report[name].slips = Object.fromEntries(slips);
    await ctx.close();
  }
} finally {
  writeFileSync(`${out}/perf-probe.json`, JSON.stringify({ view: { vw, vh, vdpr }, machine, quality, gpu: gpu ?? 'default', report }, null, 1));
  // the rows for docs/superpowers/evidence/perf/README.md's table: each journey's play
  const md = ['| route | machine | drawn on | quality | ready s | fps | p50 ms | worst 1 % ms | main ms | GPU ms | draws | programs | late pipelines |', '| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |', ...Object.entries(report).map(([n, run]) => mdRow(n, run))];
  writeFileSync(`${out}/perf-probe.md`, `${md.join('\n')}\n`);
  console.log(`\n${md.join('\n')}`);
  await browser.close();
  await server?.close();
}
