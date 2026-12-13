/* global window, document, self, MutationObserver */
// A browser check of a world’s entry cutscene (docs/architecture/cutscenes.md): flown into
// Hogwarts’ air on the universe map, the dive goes on into the scene, the choice is taken, the
// page under it becomes /hogwarts, the scene holds while the world builds, and it dissolves onto
// the world’s first frame: the arrival’s first shot on a first visit, the lawn on a later one.
// The factory Falcon plays no film there: the overlay holds the cloud’s colour while the world
// builds (data-landing), dissolves, and the world brings the ship down itself, a set-down or, with
// --hot (flown in over ENTRY.fast), a crash; that is what is checked for it.
// With the dev server up (npx vite --port 5173):
//   OUT=lab/cutscene-check node scripts/cutscene-check.mjs [--tablet] [--later] [--hot] [--ship falcon|cruiser|xwing] [--quality mid] [--world hogwarts|shire|dotmatrix]
// --tablet: 1180 × 820 by touch, the choice taken with its right-hand button (else 1440 × 900 and →),
// having said “Always load on this device” (else Hogwarts asks first by touch, and plays no scene);
// --later: a sorted save in tp-hogwarts, so the scene ends on the lawn; --world shire|dotmatrix: flown
// into Middle-earth or Dot Matrix instead, which bring the factory Falcon down in Hobbiton or on the
// island's beach (the landing's checks only: neither has a film). Each beat is screenshotted
// to OUT; the worker’s frame intervals (its requestAnimationFrame, timed inside the worker) are
// posted as p50/p95/max while the world builds and once it has, with the main thread’s longest task.
// The flight in is the scene’s own (universe/landing’s diveAt, as scripts/entry-check.mjs flies
// it): the ship put just off the planet’s air at cruise. Headless Chromium draws in software, so
// the waits are long; the scene’s clock moves by its frames (at most 50 ms each), not the wall’s.
import { mkdirSync, readFileSync } from 'node:fs';
import { chromium } from 'playwright-core';

const args = process.argv.slice(2);
const flag = (name, dflt) => {
  const i = args.indexOf(name);
  return i >= 0 ? args.splice(i, 2)[1] : dflt;
};
const tablet = args.includes('--tablet');
const later = args.includes('--later');
const hot = args.includes('--hot');
const ship = flag('--ship', 'falcon');
const quality = flag('--quality', 'mid');
// the world flown into: its planet on the map (universes.js's id), its page, its camera in development, and how
// high over its ground a landing's first frame is at least (m), how far it comes down in the check's 15 s, and whether
// it has a card (who you become: Middle-earth and Dot Matrix have nobody, universe/playAs.js)
const WORLDS = {
  hogwarts: { planet: 'potter', path: '/hogwarts', camera: '__HOGWARTS__.camera', sky: 100, fall: 10, card: true },
  shire: { planet: 'middleearth', path: '/middle-earth/shire', camera: '__SHIRE__.api.camera', sky: 60, fall: 10, card: false },
  dotmatrix: { planet: 'gaming', path: '/dot-matrix', camera: '__DMG__.api.camera', sky: 30, fall: 5, card: false },
};
const worldName = flag('--world', 'hogwarts');
const world = WORLDS[worldName];
if (!world) throw new Error(`no world ${worldName}: ${Object.keys(WORLDS).join(', ')}`);
const out = process.env.OUT ?? 'lab/cutscene-check';
const base = process.env.BASE ?? 'http://localhost:5173';
const tag = `${worldName === 'hogwarts' ? '' : `${worldName}-`}${tablet ? 'tablet' : 'desk'}-${later ? 'later' : 'first'}-${ship}${hot ? '-hot' : ''}`;
mkdirSync(out, { recursive: true });

// the way cover’s readiness rule (jumps/wayCover.js’s DRAWING), and the dive’s world
const DRAWING = 'main [data-gl="loading"], main [data-fresh], main .loading-veil:not(.is-done)';
// how long the overlay gives the worker to draw its first frame before the way cover takes over (overlay.js’s FIRST_MS)
const FIRST_MS = Number(/export const FIRST_MS = (\d+);/.exec(readFileSync(new URL('../src/components/cutscene/overlay.js', import.meta.url), 'utf8'))?.[1] ?? 0);
const SORTED = { v: 1, data: { house: 'ravenclaw', wand: null, sorted: 1, answers: [], password: 'x', arrived: 1, landed: 1 } };

const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let failed = 0;
const ok = (good, what) => {
  if (!good) failed++;
  console.log(good ? 'ok  ' : 'FAIL', what);
};
const ctx = await browser.newContext({ viewport: tablet ? { width: 1180, height: 820 } : { width: 1440, height: 900 }, hasTouch: tablet, isMobile: false });
await ctx.addInitScript(
  ({ s, later, sorted, drawing, touch, camera }) => {
    window.localStorage.setItem('tp-intro', '1');
    window.localStorage.setItem('tp-start', '"universe"');
    window.localStorage.setItem('tp-universe-ship', JSON.stringify(s));
    // (by touch a world of HEAVY_MB or more asks before its 3D loads, and a world that asks plays no scene, wayIn.js:
    // the tablet is a visitor who said “Always load on this device”, lib/device.js’s worldCheck)
    if (touch) window.localStorage.setItem('tp-ask-download', 'off');
    else window.localStorage.removeItem('tp-ask-download');
    if (later) window.localStorage.setItem('tp-hogwarts', JSON.stringify(sorted));
    else window.localStorage.removeItem('tp-hogwarts');
    // the moments, on the page’s clock as epoch ms: the overlay’s beats, the world’s drawing, the longest tasks,
    // and the beats the page heard from the scene’s worker as it heard them
    const now = () => performance.timeOrigin + performance.now();
    const log = (window.__scene = { marks: [], tasks: [], heard: [] });
    const W = window.Worker;
    window.Worker = class extends W {
      constructor(url, opts) {
        super(url, opts);
        if (/cutscene\/thread/.test(String(url))) this.addEventListener('message', (e) => e.data?.type === 'beat' && log.heard.push({ beat: e.data.beat, at: now() }));
      }
    };
    const mark = (what, v = null) => log.marks.push({ what, v, at: now() });
    let was = {};
    const look = () => {
      const el = document.querySelector('.cutscene');
      const is = {
        up: Boolean(el),
        landing: el?.hasAttribute('data-landing') ?? false,
        shown: el?.hasAttribute('data-shown') ?? false,
        going: el?.hasAttribute('data-going') ?? false,
        beat: el?.getAttribute('data-beat') ?? null,
        clip: el?.getAttribute('data-clip') ?? null,
        card: Boolean(document.querySelector('.cutscene-card')),
        choice: Boolean(document.querySelector('.cutscene-choice')),
        skip: Boolean(document.querySelector('.cutscene-skip')),
        drawing: Boolean(document.querySelector(drawing)),
        path: window.location.hash.replace(/^#/, '').replace(/\?.*$/, ''),
      };
      for (const k of Object.keys(is)) if (is[k] !== was[k]) mark(k, is[k]);
      if (is.up && !was.up) mark('colour', window.getComputedStyle(el).backgroundColor);
      was = is;
    };
    new MutationObserver(look).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-beat', 'data-clip', 'data-shown', 'data-going', 'data-gl', 'data-fresh', 'class'] });
    window.addEventListener('hashchange', look);
    // (the world’s camera as the dissolve begins, its first frame held for it: read before the world hears the same event)
    window.addEventListener('cutscene:dissolve', () => {
      // (as last drawn: its matrixWorld. The walker’s behind view is put on for the draw and the eye restored after it, play/you.js)
      const e = camera.split('.').reduce((o, k) => o?.[k], window)?.matrixWorld?.elements;
      mark('dissolve-event', e ? [e[12], e[13], e[14]] : null);
    });
    try {
      new PerformanceObserver((l) => {
        for (const e of l.getEntries()) log.tasks.push({ at: performance.timeOrigin + e.startTime, ms: e.duration });
      }).observe({ type: 'longtask', buffered: true });
    } catch {
      // (no long tasks to be had)
    }
  },
  { s: ship, later, sorted: SORTED, drawing: DRAWING, touch: tablet, camera: world.camera },
);
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => m.type() === 'error' && errors.push(`console: ${m.text()}`));

// the scene’s worker: its frames timed inside it, read off as it goes (it is ended with the scene)
const frames = [];
let reading = null;
page.on('worker', async (w) => {
  if (!/cutscene\/thread/.test(w.url())) return;
  await w
    .evaluate(() => {
      const raf = self.requestAnimationFrame.bind(self);
      self.__frames = [];
      self.requestAnimationFrame = (cb) =>
        raf((t) => {
          self.__frames.push(performance.timeOrigin + performance.now());
          cb(t);
        });
    })
    .catch(() => null);
  reading = setInterval(async () => {
    const got = await w.evaluate(() => self.__frames.splice(0)).catch(() => null);
    if (got) frames.push(...got);
  }, 400);
  w.on('close', () => clearInterval(reading));
});

const shots = new Set();
const shot = async (name) => {
  if (shots.has(name)) return;
  shots.add(name);
  await page.screenshot({ path: `${out}/${tag}-${name}.png`, timeout: 180000 }).catch(() => null);
};
const marks = () => page.evaluate(() => window.__scene.marks).catch(() => []);
const until = (fn, arg, ms) =>
  page
    .waitForFunction(fn, arg, { timeout: ms, polling: 100 })
    .then(() => true)
    .catch(() => false);

console.log(`${tag}: ${base}, quality ${quality}`);
await page.goto(`${base}/?quality=${quality}&calibrate=off#/universe`, { waitUntil: 'domcontentloaded' });
ok(await until(() => typeof window.__universe === 'function' && window.__universe().ship, null, 300000), 'the map is up with a ship');
await page.waitForTimeout(3000);
await page.keyboard.press('w');
await until(() => window.__universeDebug.state.clock > 0.5, null, 600000);

// 1. into the world’s air at cruise, as a visitor flies it: the dive, and on into the scene
ok(await page.evaluate(([id, v]) => window.__universeDebug.diveAt(id, v), [world.planet, hot ? 14 : 5.5]), `put just off ${world.planet}’s air ${hot ? 'too fast to land (14)' : 'at cruise'}`);
ok(await until((id) => window.__universe().diving === id, world.planet, 300000), 'its air takes the ship down');
const pressed = Date.now();
const up = await until(() => Boolean(document.querySelector('.cutscene')), null, 120000);
ok(up, `the scene’s overlay comes up (${((Date.now() - pressed) / 1000).toFixed(1)} s after the dive began)`);
if (!up) {
  console.log((await marks()).map((m) => `${m.what}=${JSON.stringify(m.v)}`).join(' '));
  await shot('no-overlay');
  await browser.close();
  process.exit(1);
}
await shot('0-sheet');

// a world that brings the ship down itself: no worker and no beats; the hold, the dissolve, and the ship coming down in the world
// (as it was marked: a world that draws in a few seconds has dissolved it before the first screenshot is back. The first
// .cutscene can be the overlay's Suspense fallback, bare, while Scene.jsx loads, so it waits for the scene itself: marked
// a landing, a film's first beat, or gone)
const how = await page
  .waitForFunction(() => {
    const m = window.__scene?.marks ?? [];
    if (m.some((x) => x.what === 'landing' && x.v)) return 'landing';
    const up = m.find((x) => x.what === 'up' && x.v);
    return m.some((x) => (x.what === 'beat' && x.v) || (up && x.what === 'up' && !x.v && x.at > up.at)) ? 'film' : false;
  }, null, { timeout: 120000, polling: 200 })
  .then((h) => h.jsonValue())
  .catch((e) => (console.log(`note the overlay’s marks could not be read (${String(e).split('\n')[0]})`), 'film'));
if (how === 'landing') {
  const gone = await until(() => !document.querySelector('.cutscene'), null, 300000);
  await page.waitForTimeout(600);
  await shot('6-world');
  const m = await marks();
  const first = (what, v = undefined) => m.find((x) => x.what === what && (v === undefined || x.v === v));
  const t0 = first('up', true)?.at ?? 0;
  const at = (x) => (x ? `${((x.at - t0) / 1000).toFixed(2)} s` : 'never');
  ok(Boolean(first('colour')?.v) && first('colour').v !== 'rgba(0, 0, 0, 0)', `the overlay comes up in the dive’s colour (${first('colour')?.v})`);
  ok(Boolean(first('card', true)) === world.card, world.card ? `the card shows (${at(first('card', true))})` : `no card: nobody to become (${at(first('card', true))})`);
  ok(!m.some((x) => x.what === 'beat' && x.v), 'no film’s beats: the landing is the world’s');
  const onPage = first('path', world.path);
  ok(Boolean(onPage), `the page under it becomes ${world.path} (${at(onPage)})`);
  const readyAt = [...m.filter((x) => x.what === 'drawing')].reverse().find((x) => x.v === false && x.at > (onPage?.at ?? 0));
  const going = first('going', true);
  ok(going && (!readyAt || readyAt.at <= going.at), `it holds while the world draws: built ${at(readyAt)}, the dissolve ${at(going)}`);
  ok(gone, 'the dissolve ends with the overlay gone');
  // (the world’s camera as the dissolve began, up in the sky on the ship coming out of the cloud, and a while after, lower)
  const held = first('dissolve-event')?.v ?? null;
  await page.waitForTimeout(15000);
  const later = await page.evaluate((camera) => camera.split('.').reduce((o, k) => o?.[k], window)?.matrixWorld?.elements?.slice(12, 15) ?? null, world.camera).catch(() => null);
  ok(held && held[1] > world.sky, `the world opens in the sky over its ground (its camera at y ${held?.[1]?.toFixed(0)})`);
  // (software GL draws a few frames a second and the step’s time goes by its frames: a second or so of the landing in the wait)
  ok(held && later && later[1] < held[1] - world.fall, `the ship comes down, the camera after it (y ${held?.[1]?.toFixed(0)} → ${later?.[1]?.toFixed(0)})`);
  await shot('7-down');
  const noise = /GL_|WebGL|GPU stall|swiftshader|Failed to load resource|net::ERR/i;
  const mine = [...new Set(errors)].filter((e) => !noise.test(e));
  ok(mine.length === 0, `no console error (${mine.length ? mine.slice(0, 8).join(' | ') : 'none'})`);
  await browser.close();
  process.exit(failed ? 1 : 0);
}

// 2. the beats as they come: the card, the choice (taken to the right), the branch, the hold, the outro
const beat = (b) => until((b) => document.querySelector('.cutscene')?.getAttribute('data-beat') === b, b, 120000);
if (await beat('first')) await shot('1-first');
if (await beat('choice')) {
  await shot('2-choice');
  if (tablet) await page.locator('.cutscene-choice [data-side="right"] button, .cutscene-choice [data-side="right"]').first().tap({ timeout: 20000 }).catch(() => null);
  else await page.keyboard.press('ArrowRight');
}
const branched = await until(() => /^(branch|hold|outro)$/.test(document.querySelector('.cutscene')?.getAttribute('data-beat') ?? ''), null, 120000);
if (branched) await shot('3-branch');
// (the hold only while the world isn’t ready by the branch’s end)
const seenHold = await until(() => /^(hold|outro)$/.test(document.querySelector('.cutscene')?.getAttribute('data-beat') ?? ''), null, 300000);
if (seenHold && (await page.evaluate(() => document.querySelector('.cutscene')?.getAttribute('data-beat'))) === 'hold') await shot('4-hold');
await until(() => (document.querySelector('.cutscene')?.getAttribute('data-beat') ?? 'outro') === 'outro', null, 300000);
await shot('5-outro');
const gone = await until(() => !document.querySelector('.cutscene'), null, 300000);
await page.waitForTimeout(600);
await shot('6-world');
clearInterval(reading);

// 3. what was seen, in order
const m = await marks();
const first = (what, v = undefined) => m.find((x) => x.what === what && (v === undefined || x.v === v));
const all = (what) => m.filter((x) => x.what === what);
const t0 = first('up', true)?.at ?? 0;
const down = m.find((x) => x.what === 'up' && x.v === false && x.at > t0); // (the overlay gone, after it came up)
const at = (x) => (x ? `${((x.at - t0) / 1000).toFixed(2)} s` : 'never');
const beats = all('beat').map((x) => x.v);
const clips = all('clip').map((x) => x.v);
console.log(`beats: ${beats.join(' → ')}; clips: ${clips.join(' → ')}`);
ok(Boolean(first('colour')?.v) && first('colour').v !== 'rgba(0, 0, 0, 0)', `the overlay comes up in the dive’s colour (${first('colour')?.v})`);
const firstBeat = m.find((x) => x.what === 'beat' && x.v);
ok(firstBeat && firstBeat.at - t0 <= FIRST_MS, `the worker’s first beat before the overlay gives up on it, ${FIRST_MS / 1000} s (${at(firstBeat)})`);
ok(Boolean(first('card', true)), `the card shows (${at(first('card', true))})`);
// (the choice is the page’s to show and to hear. A page drawing a world’s warm-up in software GL can go seconds without
// hearing the worker: the choice then comes with the branch, nothing is shown to press, and the fallback plays on with
// the film. Said, with the fallback held to playing; a choice the page heard in time and didn’t show fails.)
const tasks = await page.evaluate(() => window.__scene.tasks).catch(() => []);
const heard = await page.evaluate(() => window.__scene.heard).catch(() => []);
const heardChoice = heard.find((x) => x.beat === 'choice');
const heardAfter = heard.find((x) => /^(branch|hold|outro)$/.test(x.beat));
const together = heardChoice && heardAfter && heardAfter.at - heardChoice.at < 100;
const choiceShown = Boolean(first('choice', true));
const firstAt = first('beat', 'first');
const blocked = firstAt && heardAfter ? tasks.filter((x) => x.at < heardAfter.at && x.at + x.ms > firstAt.at).reduce((a, x) => Math.max(a, x.ms), 0) : 0;
if (!choiceShown && together) {
  console.log(`note the choice never showed: the page heard it with the ${heardAfter.beat}, in one task, its longest task over the window ${blocked.toFixed(0)} ms: no press could land; the fallback played (${clips.join(', ')})`);
  ok(clips.includes('dive-towers'), `the fallback, the towers, plays when nobody could choose (${clips.join(', ')})`);
} else {
  ok(choiceShown, `the choice shows (${at(first('choice', true))}; heard ${heardChoice ? at(heardChoice) : 'never'}; the main thread’s longest task over it ${blocked.toFixed(0)} ms)`);
  ok(clips.includes('dive-water'), `${tablet ? 'its right-hand button' : '→'} takes the water (${clips.join(', ')})`);
}
const onPage = first('path', world.path);
ok(onPage && (!down || onPage.at < down.at), `the page under it becomes /hogwarts (${at(onPage)})`);
const readyAt = [...all('drawing')].reverse().find((x) => x.v === false && x.at > (onPage?.at ?? 0));
const going = first('going', true);
ok(going && (!readyAt || readyAt.at <= going.at), `the scene holds while the world draws: built ${at(readyAt)}, the dissolve ${at(going)}`);
if (!readyAt) console.log('note the world wasn’t drawn by the dissolve: the scene’s most (30 s of its own clock) came first');
// (the worker is told the world is ready, and Skip offered, only once the world has drawn: not on the quiet of the page left behind)
const skipAt = first('skip', true);
ok(!skipAt || (readyAt && skipAt.at >= readyAt.at), `Skip comes once the world has drawn (Skip ${at(skipAt)}, built ${at(readyAt)})`);
ok(gone && Boolean(down), `the dissolve ends with the overlay gone (${at(down)})`);
const want = later ? 'lawn' : 'station';
// (the arrival’s first shot is in its station set’s own frame, the set placed at SETS.station; the lawn’s is the world’s)
const held = first('dissolve-event')?.v ?? null;
const end = await page
  .evaluate(
    async ({ first, held }) => {
      if (!held) return null;
      const s = await import('/src/components/cutscene/worlds/hogwarts/script.js');
      const { SETS } = await import('/src/components/hogwarts/world/arrival.js');
      const pose = first ? s.default.outroEnds.first : s.default.outroEnds.later;
      const o = first ? SETS.station : [0, 0, 0];
      const want = pose.at.map((v, i) => v + o[i]);
      const r2 = (xs) => xs.map((v) => +v.toFixed(2));
      return { at: r2(held), want: r2(want), gap: Math.hypot(...held.map((v, i) => v - want[i])) };
    },
    { first: !later, held },
  )
  .catch(() => null);
ok(end && end.gap < 1.5, `the world opens where the scene ended, on the ${want} (its camera as the dissolve began ${JSON.stringify(end?.at)}, want ${JSON.stringify(end?.want)})`);

// 4. the numbers: the worker’s frame intervals, building and built, and the main thread’s longest task
const stats = (xs) => {
  if (xs.length < 2) return 'n/a';
  const d = xs.slice(1).map((x, i) => x - xs[i]).sort((a, b) => a - b);
  const q = (p) => d[Math.min(d.length - 1, Math.floor(p * d.length))].toFixed(0);
  return `${q(0.5)} / ${q(0.95)} / ${d[d.length - 1].toFixed(0)} ms over ${d.length}`;
};
const cut = readyAt?.at ?? going?.at ?? Infinity;
const building = frames.filter((f) => f < cut);
const built = frames.filter((f) => f >= cut && f < (going?.at ?? Infinity));
const during = tasks.filter((x) => x.at >= t0 && x.at <= (down?.at ?? Infinity));
const longest = during.reduce((a, x) => Math.max(a, x.ms), 0);
console.log(`frames  building ${stats(building)}  |  built ${stats(built)}  (p50 / p95 / max)`);
console.log(`main thread  longest task in the scene ${longest.toFixed(0)} ms (${during.length} over 50 ms)`);

const noise = /GL_|WebGL|GPU stall|swiftshader|Failed to load resource|net::ERR/i;
const mine = [...new Set(errors)].filter((e) => !noise.test(e));
ok(mine.length === 0, `no console error (${mine.length ? mine.slice(0, 8).join(' | ') : 'none'})`);
if (errors.length > mine.length) console.log(`note ${errors.length - mine.length} software-GL or network lines left out`);
await browser.close();
process.exit(failed ? 1 : 0);
