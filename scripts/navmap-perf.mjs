/* global window, document */
// What opening the nav map costs the page, and what it costs while it's up.
// With the dev server running (npx vite --port 5173) or a built site served:
//   node scripts/navmap-perf.mjs [--runs 3] [--shots <dir>] [--skin <hud skin>]
// It flies in the Falcon (as navmap-check.mjs does), presses M (the flight
// menu on its Map tab), and records the main thread from the press for
// OPEN_MS, then for HOLD_MS with the map up and left alone. Each run it
// says how long the map took to draw its chart, the long tasks, and the
// main thread's busy time by the site's own files (a CPU profile's self
// time, summed by URL). Then it shuts the map and opens it again, so the
// second open (the chunk cached) is measured too.
// (BASE says which server, http://localhost:5173 by default; CHROME or
// CHROMIUM which browser; QUALITY the device tier, low by default.)
import { existsSync, readdirSync } from 'node:fs';
import { chromium } from 'playwright-core';

const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const RUNS = Number(arg('runs', 2));
const SHOTS = arg('shots', null);
const SKIN = arg('skin', null);
const CSS = arg('css', null);
const SHIP = arg('ship', 'falcon'); // (--ship cruiser: whose ship, so whose dress the menu wears)
const BASE = (process.env.BASE ?? 'http://localhost:5173').replace(/\/$/, '');
const URL = `${BASE}/?quality=${process.env.QUALITY ?? 'low'}#/universe`;
const OPEN_MS = Number(process.env.OPEN_MS) || 4000; // (OPEN_MS=8000: a window long enough for an opening to settle in, so its whole cost is counted)
const HOLD_MS = 5000;
// (the sandbox's own Chromium, where there is one, else a Chrome put where Google puts it)
const sandbox = existsSync('/opt/pw-browsers') ? readdirSync('/opt/pw-browsers').filter((n) => /^chromium-\d+$/.test(n)).map((n) => `/opt/pw-browsers/${n}/chrome-linux64/chrome`) : [];
const exe = process.env.CHROME ?? process.env.CHROMIUM ?? [...sandbox, '/opt/google/chrome/chrome'].find(existsSync);
const browser = await chromium.launch({ executablePath: exe, args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'] });

// a CPU profile's self time, by the file each function is in (the site's own under src/, the rest by package)
function byFile(profile) {
  const dt = new Map();
  const { nodes, samples, timeDeltas } = profile;
  const at = new Map(nodes.map((n) => [n.id, n]));
  for (let i = 0; i < samples.length; i++) {
    const n = at.get(samples[i]);
    const url = n.callFrame.url;
    const name = n.callFrame.functionName;
    let key;
    if (!url) key = name === '(idle)' || name === '(program)' || name === '(garbage collector)' ? name : '(native)';
    else if (url.includes('/src/')) key = url.slice(url.indexOf('/src/') + 1).replace(/\?.*$/, '');
    else if (url.includes('node_modules/.vite/deps/')) key = `deps:${url.split('/deps/')[1].replace(/\?.*$/, '').replace(/\.js$/, '')}`;
    else if (url.includes('/node_modules/')) key = `pkg:${url.split('/node_modules/')[1].split('/')[0]}`;
    else key = url.replace(BASE, '').replace(/\?.*$/, '');
    dt.set(key, (dt.get(key) ?? 0) + (timeDeltas[i] ?? 0) / 1000);
  }
  return dt;
}
// and by function, where --fns asks: its name, file and line (a browser's own, a drawImage, with the function that
// called it: which of the page's drawImages it was)
function byFunction(profile) {
  const dt = new Map();
  const at = new Map(profile.nodes.map((n) => [n.id, n]));
  const parent = new Map();
  for (const n of profile.nodes) for (const c of n.children ?? []) parent.set(c, n.id);
  const where = ({ functionName, url, lineNumber }) => `${functionName || '(anonymous)'} ${url ? `${url.replace(/^.*\/(src|deps)\//, '$1/').replace(/\?.*$/, '')}:${lineNumber + 1}` : ''}`.trim();
  profile.samples.forEach((id, i) => {
    const { functionName, url } = at.get(id).callFrame;
    if (functionName === '(idle)') return;
    const up = !url && !functionName.startsWith('(') ? at.get(parent.get(id))?.callFrame : null;
    const key = `${where(at.get(id).callFrame)}${up ? ` ← ${where(up)}` : ''}`;
    dt.set(key, (dt.get(key) ?? 0) + (profile.timeDeltas[i] ?? 0) / 1000);
  });
  return dt;
}
const FNS = process.argv.includes('--fns');
// --trace: a timeline as well, the main thread's own work (style, layout, paint, GL, script) summed by event
const TRACE = process.argv.includes('--trace');
const TRACED = new Set(['UpdateLayoutTree', 'Layout', 'PrePaint', 'Paint', 'Layerize', 'Commit', 'UpdateLayer', 'HitTest', 'FunctionCall', 'EvaluateScript', 'TimerFire', 'FireAnimationFrame', 'EventDispatch', 'GPUTask', 'ScheduleStyleRecalculation', 'ParseHTML', 'MajorGC', 'MinorGC', 'v8.compile', 'RunTask']);
async function traced(cdp, run) {
  const events = [];
  cdp.on('Tracing.dataCollected', (d) => events.push(...d.value));
  const done = new Promise((r) => cdp.once('Tracing.tracingComplete', r));
  await cdp.send('Tracing.start', { categories: 'devtools.timeline,disabled-by-default-devtools.timeline,v8', transferMode: 'ReportEvents' });
  await run();
  await cdp.send('Tracing.end');
  await done;
  const main = events.find((e) => e.name === 'thread_name' && e.args?.name === 'CrRendererMain');
  const by = new Map();
  for (const e of events) {
    if (e.ph !== 'X' || !TRACED.has(e.name) || (main && (e.pid !== main.pid || e.tid !== main.tid))) continue;
    by.set(e.name, (by.get(e.name) ?? 0) + (e.dur ?? 0) / 1000);
  }
  return by;
}
const busyOf = (dt) => [...dt].filter(([k]) => k !== '(idle)').reduce((s, [, v]) => s + v, 0);
const top = (dt, n = 12) =>
  [...dt]
    .filter(([k]) => k !== '(idle)')
    .sort((a, b) => b[1] - a[1])
    .slice(0, n)
    .map(([k, v]) => `    ${v.toFixed(0).padStart(6)} ms  ${k}`)
    .join('\n');

async function measure(page, cdp, what, ms, act) {
  if (TRACE) {
    let drawn = null;
    const by = await traced(cdp, async () => {
      const t0 = Date.now();
      drawn = act ? await act() : null;
      await page.waitForTimeout(Math.max(0, ms - (Date.now() - t0)));
    });
    console.log(`  ${what} (timeline): ${drawn !== null ? `chart drawn in ${drawn} ms; ` : ''}the main thread's events, summed (nested ones counted in their own rows too):`);
    console.log(top(by, 20));
    return { drawn, busy: by.get('RunTask') ?? 0, longs: [] };
  }
  await page.evaluate(() => {
    window.__longs = [];
    window.__po?.disconnect();
    window.__po = new PerformanceObserver((l) => window.__longs.push(...l.getEntries().map((e) => e.duration)));
    window.__po.observe({ type: 'longtask' });
  });
  await cdp.send('Profiler.start');
  const t0 = Date.now();
  const drawn = act ? await act() : null;
  await page.waitForTimeout(Math.max(0, ms - (Date.now() - t0)));
  const { profile } = await cdp.send('Profiler.stop');
  const longs = await page.evaluate(() => window.__longs);
  const dt = byFile(profile);
  const busy = busyOf(dt);
  console.log(`  ${what}: ${drawn !== null ? `chart drawn in ${drawn} ms, ` : ''}main thread busy ${busy.toFixed(0)} ms of ${ms}; long tasks ${longs.length}, ${longs.reduce((s, d) => s + d, 0).toFixed(0)} ms, the worst ${Math.max(0, ...longs).toFixed(0)} ms`);
  console.log(top(dt));
  if (FNS) console.log(`   by function:\n${top(byFunction(profile), 25)}`);
  return { drawn, busy, longs };
}

const results = [];
for (let run = 0; run < RUNS; run++) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.addInitScript((ship) => {
    window.localStorage.setItem('tp-intro', '1');
    window.localStorage.setItem('tp-start', '"universe"');
    window.localStorage.setItem('tp-universe-ship', JSON.stringify(ship));
    window.localStorage.setItem('tp-universe-drive', '"super"');
  }, SHIP);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.log('  page error:', String(e)));
  await page.goto(URL, { waitUntil: 'domcontentloaded' });
  // (the map's button once the shaders are in, and the ship out: a built site has no __universe hook, a dev server has)
  await page.waitForSelector('.universe-navmap-btn[data-ship]', { timeout: 600000, state: 'attached' });
  await page.waitForTimeout(4000);
  if (SKIN) await page.evaluate((s) => document.documentElement.setAttribute('data-hud-skin', s), SKIN);
  // (--css '<rules>': a stylesheet put in for a trial, to see what one rule costs)
  if (CSS) await page.addStyleTag({ content: CSS });
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Profiler.enable');
  await cdp.send('Profiler.setSamplingInterval', { interval: 200 });
  console.log(`run ${run + 1}`);
  const openIt = async () => {
    const t = Date.now();
    await page.evaluate(() => document.querySelector('.universe-navmap-btn').click());
    await page.waitForSelector('.navmap .navmap-places li', { timeout: 60000, state: 'attached' });
    return Date.now() - t;
  };
  const first = await measure(page, cdp, 'first open', OPEN_MS, openIt);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/navmap-${SHIP}-${SKIN ?? 'house'}-${run + 1}.png` });
  const hold = await measure(page, cdp, 'held open, left alone', HOLD_MS, null);
  await page.keyboard.press('m');
  await page.waitForSelector('.navmap', { state: 'detached', timeout: 60000 });
  await page.waitForTimeout(2000);
  const again = await measure(page, cdp, 'opened again', OPEN_MS, openIt);
  results.push({ first, hold, again });
  await ctx.close();
}
const med = (xs) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];
console.log('\nmedians:');
for (const k of ['first', 'hold', 'again']) {
  const rs = results.map((r) => r[k]);
  console.log(`  ${k}: drawn ${rs[0].drawn === null ? '–' : `${med(rs.map((r) => r.drawn))} ms`}, busy ${med(rs.map((r) => r.busy)).toFixed(0)} ms, long tasks ${med(rs.map((r) => r.longs.reduce((s, d) => s + d, 0))).toFixed(0)} ms, the worst ${med(rs.map((r) => Math.max(0, ...r.longs))).toFixed(0)} ms`);
}
await browser.close();
