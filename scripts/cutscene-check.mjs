/* global window, document, self, MutationObserver */
// A browser check of a world’s entry cutscene (docs/architecture/cutscenes.md): flown into
// Hogwarts’ air on the universe map, the dive goes on into the scene, the choice is taken, the
// page under it becomes /hogwarts, the scene holds while the world builds, and it dissolves onto
// the world’s first frame: the arrival’s first shot on a first visit, the lawn on a later one.
// With the dev server up (npx vite --port 5173):
//   OUT=lab/cutscene-check node scripts/cutscene-check.mjs [--tablet] [--later] [--ship falcon|cruiser|xwing] [--quality mid]
// --tablet: 1180 × 820 by touch, the choice taken with its right-hand button (else 1440 × 900 and →);
// --later: a sorted save in tp-hogwarts, so the scene ends on the lawn. Each beat is screenshotted
// to OUT; the worker’s frame intervals (its requestAnimationFrame, timed inside the worker) are
// posted as p50/p95/max while the world builds and once it has, with the main thread’s longest task.
// The flight in is the scene’s own (universe/landing’s diveAt, as scripts/entry-check.mjs flies
// it): the ship put just off the planet’s air at cruise. Headless Chromium draws in software, so
// the waits are long; the scene’s clock moves by its frames (at most 50 ms each), not the wall’s.
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright-core';

const args = process.argv.slice(2);
const flag = (name, dflt) => {
  const i = args.indexOf(name);
  return i >= 0 ? args.splice(i, 2)[1] : dflt;
};
const tablet = args.includes('--tablet');
const later = args.includes('--later');
const ship = flag('--ship', 'falcon');
const quality = flag('--quality', 'mid');
const out = process.env.OUT ?? 'lab/cutscene-check';
const base = process.env.BASE ?? 'http://localhost:5173';
const tag = `${tablet ? 'tablet' : 'desk'}-${later ? 'later' : 'first'}-${ship}`;
mkdirSync(out, { recursive: true });

// the way cover’s readiness rule (jumps/wayCover.js’s DRAWING), and the dive’s world
const DRAWING = 'main [data-gl="loading"], main [data-fresh], main .loading-veil:not(.is-done)';
const WORLD = 'potter'; // (Hogwarts’ planet on the map: universes.js’s id)
const SORTED = { v: 1, data: { house: 'ravenclaw', wand: null, sorted: 1, answers: [], password: 'x', arrived: 1, landed: 1 } };

const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let failed = 0;
const ok = (good, what) => {
  if (!good) failed++;
  console.log(good ? 'ok  ' : 'FAIL', what);
};
const ctx = await browser.newContext({ viewport: tablet ? { width: 1180, height: 820 } : { width: 1440, height: 900 }, hasTouch: tablet, isMobile: false });
await ctx.addInitScript(
  ({ s, later, sorted, drawing }) => {
    window.localStorage.setItem('tp-intro', '1');
    window.localStorage.setItem('tp-start', '"universe"');
    window.localStorage.setItem('tp-universe-ship', JSON.stringify(s));
    if (later) window.localStorage.setItem('tp-hogwarts', JSON.stringify(sorted));
    else window.localStorage.removeItem('tp-hogwarts');
    // the moments, on the page’s clock as epoch ms: the overlay’s beats, the world’s drawing, the longest tasks
    const now = () => performance.timeOrigin + performance.now();
    const log = (window.__scene = { marks: [], tasks: [] });
    const mark = (what, v = null) => log.marks.push({ what, v, at: now() });
    let was = {};
    const look = () => {
      const el = document.querySelector('.cutscene');
      const is = {
        up: Boolean(el),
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
    window.addEventListener('cutscene:dissolve', () => mark('dissolve-event'));
    try {
      new PerformanceObserver((l) => {
        for (const e of l.getEntries()) log.tasks.push({ at: performance.timeOrigin + e.startTime, ms: e.duration });
      }).observe({ type: 'longtask', buffered: true });
    } catch {
      // (no long tasks to be had)
    }
  },
  { s: ship, later, sorted: SORTED, drawing: DRAWING },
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

// 1. into Hogwarts’ air at cruise, as a visitor flies it: the dive, and on into the scene
ok(await page.evaluate((id) => window.__universeDebug.diveAt(id, 5.5), WORLD), `put just off Hogwarts’ air at cruise`);
ok(await until((id) => window.__universe().diving === id, WORLD, 300000), 'its air takes the ship down');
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
const at = (x) => (x ? `${((x.at - t0) / 1000).toFixed(2)} s` : 'never');
const beats = all('beat').map((x) => x.v);
const clips = all('clip').map((x) => x.v);
console.log(`beats: ${beats.join(' → ')}; clips: ${clips.join(' → ')}`);
ok(Boolean(first('colour')?.v) && first('colour').v !== 'rgba(0, 0, 0, 0)', `the overlay comes up in the dive’s colour (${first('colour')?.v})`);
const firstBeat = m.find((x) => x.what === 'beat' && x.v);
ok(firstBeat && firstBeat.at - t0 <= 2000, `the worker’s first beat within 2 s (${at(firstBeat)})`);
ok(Boolean(first('card', true)), `the card shows (${at(first('card', true))})`);
ok(Boolean(first('choice', true)), `the choice shows (${at(first('choice', true))})`);
ok(clips.includes('dive-water'), `${tablet ? 'its right-hand button' : '→'} takes the water (${clips.join(', ')})`);
const onPage = first('path', '/hogwarts');
ok(onPage && (!first('up', false) || onPage.at < first('up', false).at), `the page under it becomes /hogwarts (${at(onPage)})`);
const readyAt = [...all('drawing')].reverse().find((x) => x.v === false && x.at > (onPage?.at ?? 0));
const going = first('going', true);
ok(going && (!readyAt || readyAt.at <= going.at), `the scene holds while the world draws: built ${at(readyAt)}, the dissolve ${at(going)}`);
if (!readyAt) console.log('note the world wasn’t drawn by the dissolve: the scene’s most (30 s of its own clock) came first');
ok(gone, `the dissolve ends with the overlay gone (${at(first('up', false))})`);
const want = later ? 'lawn' : 'station';
const end = await page
  .evaluate(async (first) => {
    const h = window.__HOGWARTS__;
    if (!h?.camera) return null;
    const s = await import('/src/components/cutscene/worlds/hogwarts/script.js');
    const pose = first ? s.default.outroEnds.first : s.default.outroEnds.later;
    const p = h.camera.position;
    return { at: [p.x, p.y, p.z].map((v) => +v.toFixed(2)), want: pose.at.map((v) => +v.toFixed(2)), gap: Math.hypot(p.x - pose.at[0], p.y - pose.at[1], p.z - pose.at[2]) };
  }, !later)
  .catch(() => null);
ok(end && end.gap < 1.5, `the world opens where the scene ended, on the ${want} (camera ${JSON.stringify(end?.at)}, want ${JSON.stringify(end?.want)})`);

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
const tasks = await page.evaluate(() => window.__scene.tasks).catch(() => []);
const during = tasks.filter((x) => x.at >= t0 && x.at <= (first('up', false)?.at ?? Infinity));
const longest = during.reduce((a, x) => Math.max(a, x.ms), 0);
console.log(`frames  building ${stats(building)}  |  built ${stats(built)}  (p50 / p95 / max)`);
console.log(`main thread  longest task in the scene ${longest.toFixed(0)} ms (${during.length} over 50 ms)`);

const noise = /GL_|WebGL|GPU stall|swiftshader|Failed to load resource|net::ERR/i;
const mine = [...new Set(errors)].filter((e) => !noise.test(e));
ok(mine.length === 0, `no console error (${mine.length ? mine.slice(0, 8).join(' | ') : 'none'})`);
if (errors.length > mine.length) console.log(`note ${errors.length - mine.length} software-GL or network lines left out`);
await browser.close();
process.exit(failed ? 1 : 0);
