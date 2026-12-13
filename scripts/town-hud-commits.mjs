/* global window, document, WebGL2RenderingContext, requestAnimationFrame */
// A Middle-earth town's HUD, counted: how many times React commits while
// only a gauge moves, and what an inner set links the first time it is
// walked into (the render performance design's lane E, tasks 5 and 6:
// docs/superpowers/specs/2026-12-13-universe-render-performance.md).
//
//   npm run dev -- --port 5173        # the dev server: the towns' DEV hooks (window.__BREE__ …) are read
//   node scripts/town-hud-commits.mjs [--url http://localhost:5173] [--inner] [bree rivendell …]
//
// For each town it opens `#/middle-earth/<chapter>`, puts the town's rules
// into one of its games through the DEV hook, moves that game's gauges for
// 120 frames, and prints the React commits of the page in those frames
// (counted on React's own commit hook; 0 when only a gauge moved, as
// docs/health/RULES.md's "Numbers through refs" asks) and the gauges' DOM
// at the end. With --inner it reads instead what Bree's inn and Rivendell's
// valley cost the first time in: WebGL programs linked and draws the
// pipeline guard held back over the next eight seconds (0 and 0 once the
// town's `prepare` has warmed them).
//
// Headless Chromium draws in software here: the counts are everyone's, the
// seconds are this machine's. In software a town's warm-up stops at
// lib/three/warmNodes.js's 20 s wait, so --inner can read a few links here
// that a graphics chip would not make.
import { chromium } from 'playwright-core';
import { findChromium } from './lib/chromium.mjs';

const argv = process.argv.slice(2);
const flag = (name) => {
  const i = argv.indexOf(name);
  if (i < 0) return null;
  return argv.splice(i, 2)[1];
};
const base = flag('--url') ?? 'http://localhost:5173';
const inner = argv.includes('--inner');
const towns = argv.filter((a) => !a.startsWith('--'));

// a game of the town's, started as its page starts it: the rules' own maker, the mode, and what is cleared
const game = (town, mode, field, make, extra = '') =>
  new Function('g', `return import('/src/components/middleearth/towns/${town}/rules.js').then((m) => { const s = window[g].sim; s.talk = null; s.talking = null; ${extra} s.${field} = m.${make}; s.mode = '${mode}'; s.busy = false; });`);
// town: [chapter, DEV hook, { run: { setup(hook), drive: the body of (s, i) each frame } }]
const TOWNS = {
  shire: ['shire', '__SHIRE__', { eye: { setup: (g) => Object.assign(window[g].sim, { talk: null, mode: 'walk', wearing: true }), drive: 's.wearing = true; s.gaze = 0.1 + (i % 120) / 150;' } }],
  bree: ['bree', '__BREE__', {
    eye: { setup: (g) => (window[g].sim.wearing = true), drive: 's.wearing = true; s.gaze = 0.1 + (i % 120) / 150;' },
    pints: { setup: (g) => Object.assign(window[g].sim, { wearing: false, gaze: 0, mode: 'inside', beat: 'pints', talk: null, pour: { level: 0.2, head: 0.1, pouring: false, tries: 0, good: 0, state: 'ready' } }), drive: 's.pour.level = 0.2 + (i % 120) / 240;' },
  }],
  'cirith-ungol': ['cirith-ungol', '__CIRITHUNGOL__', { climb: { setup: game('cirithungol', 'climb', 'climb', 'newClimb()', "s.zone = 'stairs';"), drive: 's.climb.s = 4 + (i % 120) / 6; s.climb.stamina = 0.4 + (i % 120) / 300;' } }],
  doom: ['mordor', '__DOOM__', { hang: { setup: game('doom', 'hang', 'hang', 'newHang(7)'), drive: 's.hang.grip = 0.3 + (i % 120) / 300; s.hang.arm = 0.2 + (i % 120) / 400;' } }],
  'amon-hen': ['amon-hen', '__AMONHEN__', { seat: { setup: game('amonhen', 'seat', 'seat', 'newSeat()', 's.hold = false;'), drive: 's.seat.pulling = 0.1 + (i % 120) / 200;' } }],
  lorien: ['lorien', '__LORIEN__', { mirror: { setup: game('lorien', 'mirror', 'pull', 'newPull(7)', 's.hold = false;'), drive: 's.pull.pull = 0.1 + (i % 120) / 300; s.pull.strength = 0.9 - (i % 120) / 300;' } }],
  marshes: ['dead-marshes', '__MARSHES__', { rope: { setup: game('marshes', 'rope', 'descent', 'newDescent()', "s.zone = 'emyn';"), drive: 's.descent.y = 2 + (i % 120) / 8;' } }],
  'minas-tirith': ['minas-tirith', '__MINAS__', { siege: { setup: game('minastirith', 'siege', 'siege', 'newSiege(7)', "s.zone = 'walls';"), drive: 's.siege.aim = 0.2 + (i % 120) / 240;' } }],
  moria: ['moria', '__MORIA__', { flight: { setup: game('moria', 'flight', 'flight', 'newFlight()', "s.zone = 'flight'; s.fallen = 0;"), drive: '' } }],
  orthanc: ['orthanc', '__ORTHANC__', { gaze: { setup: game('orthanc', 'gaze', 'gaze', 'newGaze(7)'), drive: 's.gaze.seen = 0.1 + (i % 120) / 300;' } }],
  rivendell: ['rivendell', '__RIVENDELL__', { eye: { setup: (g) => Object.assign(window[g].sim, { talk: null, talking: null, mode: 'walk', wearing: true }), drive: 's.wearing = true; s.gaze = 0.1 + (i % 120) / 150;' } }],
  weathertop: ['weathertop', '__WEATHERTOP__', { ride: { setup: game('weathertop', 'ride', 'ride', 'newRide()', 's.stepT = 0;'), drive: '' } }],
};
// the inner sets: where the town is put, the first time
const INNER = { bree: 'inside', rivendell: 'walk' };

const returning = () => {
  localStorage.setItem('tp-intro', '1');
  localStorage.setItem('tp-start', '"universe"');
  localStorage.setItem('tp-quality', 'low');
  localStorage.setItem('tp-map3d', 'force');
  localStorage.setItem('tp-worlds', '"load"');
  // (React's commits, on the hook its dev tools use; and the programs WebGL links)
  window.__commits = 0;
  window.__REACT_DEVTOOLS_GLOBAL_HOOK__ = { supportsFiber: true, renderers: new Map(), inject: () => 1, onCommitFiberRoot: () => window.__commits++, onCommitFiberUnmount() {}, onPostCommitFiberRoot() {}, checkDCE() {}, on() {}, off() {}, emit() {}, sub: () => () => {} };
  window.__links = 0;
  const link = WebGL2RenderingContext.prototype.linkProgram;
  WebGL2RenderingContext.prototype.linkProgram = function (...a) {
    window.__links++;
    return link.apply(this, a);
  };
};

const browser = await chromium.launch({ executablePath: findChromium(), args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
let bad = 0;
for (const town of towns.length ? towns : Object.keys(inner ? INNER : TOWNS)) {
  if (!TOWNS[town] || (inner && !INNER[town])) throw new Error(`no such town here: ${town}`);
  const [chapter, hook, runs] = TOWNS[town];
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  page.on('pageerror', (e) => console.error(town, 'page error:', e.message));
  await page.addInitScript(returning);
  const t0 = Date.now();
  await page.goto(`${base}/?calibrate=off#/middle-earth/${chapter}`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction((g) => window[g]?.sim.t > 0, hook, { timeout: 300000 });
  const shown = ((Date.now() - t0) / 1000).toFixed(1);
  if (inner) {
    await page.waitForTimeout(12000);
    const r = await page.evaluate(
      async ({ g, to }) => {
        const { guardOf } = await import('/src/lib/three/pipelineGuard.js');
        const rt = window.__RUNTIME__;
    const guard = [window[g].api.renderer, rt?.renderer, rt?.gfx?.renderer, rt?.current?.gfx?.renderer, rt?.gfx].map(guardOf).find(Boolean) ?? null;
        const s = window[g].sim;
        const links = window.__links;
        Object.assign(s, { talk: null, talking: null, mode: to }, to === 'inside' ? { beat: 'room' } : {});
        let held = 0;
        let last = guard?.held() ?? 0;
        const t = performance.now();
        while (performance.now() - t < 8000) {
          await new Promise((ok) => requestAnimationFrame(ok));
          const now = guard?.held() ?? 0;
          held += Math.max(0, now - last);
          last = now;
        }
        return { links: window.__links - links, held };
      },
      { g: hook, to: INNER[town] },
    );
    console.log(`${town}: shown after ${shown} s; into '${INNER[town]}' for the first time: ${r.links} programs linked, ${r.held} draws held back`);
    await page.close();
    continue;
  }
  await page.waitForTimeout(3000);
  for (const [name, run] of Object.entries(runs)) {
    await page.evaluate(run.setup, hook);
    await page.waitForTimeout(1500);
    const r = await page.evaluate(
      async ({ g, drive }) => {
        const step = new Function('s', 'i', drive);
        const s = window[g].sim;
        const before = window.__commits;
        for (let i = 0; i < 120; i++) {
          step(s, i);
          await new Promise((ok) => requestAnimationFrame(ok));
        }
        const commits = window.__commits - before;
        const gauges = [...document.querySelectorAll('.shire-stage [role=meter]')].map((e) => `${e.getAttribute('aria-label')} ${e.getAttribute('aria-valuenow')}`);
        return { commits, gauges };
      },
      { g: hook, drive: run.drive },
    );
    if (r.gauges.some((x) => x.endsWith(' null'))) bad++;
    console.log(`${town} ${name}: ${r.commits} React commits in 120 frames; ${r.gauges.join(', ') || 'no meter on show'}`);
  }
  await page.close();
}
await browser.close();
// (a meter a screen reader cannot read is a fault; the counts are read, not judged: a game's own events commit too)
if (bad) {
  console.error(`${bad} run(s) left a meter with no aria-valuenow`);
  process.exit(1);
}
