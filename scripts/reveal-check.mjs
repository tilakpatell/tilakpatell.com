/* global window, document */
// What happens after a loading screen lifts: the first fifteen seconds
// after the veil goes, measured on the built site under a throttle. The
// owner: "Dont load in until EVERYTHING is loaded". So once the veil has
// gone, no frame may run over budget and no starting-scene asset may be
// fetched in the first five seconds.
//
//   npm run build
//   node scripts/reveal-check.mjs                     (every route below, the desktop profile)
//   node scripts/reveal-check.mjs universe galaxy     (only these)
//   VIEW=tablet node scripts/reveal-check.mjs         (a supported tablet: 1180x820@2, touch)
//   CPU=1 NET=off node scripts/reveal-check.mjs       (no throttle: the machine's own speed)
//   OUT=lab/reveal.json node scripts/reveal-check.mjs (every frame and request, for a chart)
//   QUALITY=mid node scripts/reveal-check.mjs         (the detail level pinned, tp-quality; high by default)
//   SHIP=none node scripts/reveal-check.mjs           (no ship chosen; xwing by default)
//   CHECK=1 node scripts/reveal-check.mjs             (exit 1 on a frame over BUDGET or a late fetch)
//
// It serves dist/ itself and drives Playwright's Chromium. The desktop is a
// mid-range one (CPU 2x slower, network 20 Mbit/s, 40 ms a trip); the tablet
// 4x and 9 Mbit/s, 80 ms. A frame's time is measured relative to the run's
// own steady frame (the median of its last five seconds), because software
// GL in CI draws every frame slowly: a hitch is a frame over STEADY x 3 and
// at least BUDGET ms (default 100), and a late fetch is any request for a
// model, picture, sound, font, shader chunk or script after the reveal.
// Each frame also carries the GL work in it (perf-recorder: shader links,
// texture uploads), so a hitch's cause is named.
import { chromium } from 'playwright-core';
import { createServer } from 'node:http';
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { recorder } from './lib/perf-recorder.mjs';

const ROOT = resolve(fileURLToPath(import.meta.url), '../..');
const DIST = resolve(ROOT, process.env.DIST ?? 'dist');
const tablet = process.env.VIEW === 'tablet';
const cpu = Number(process.env.CPU ?? (tablet ? 4 : 2));
const net = process.env.NET !== 'off';
const budget = Number(process.env.BUDGET ?? 100);
const after = Number(process.env.AFTER ?? 15000);
const check = Boolean(process.env.CHECK);
const quality = process.env.QUALITY ?? 'high';
const ship = process.env.SHIP ?? 'xwing';

// a journey: its address, and when its veil has gone (the scene drawing, no veil up)
const veilGone = () => ![...document.querySelectorAll('.loading-veil')].some((v) => !v.classList.contains('is-done'));
export const JOURNEYS = {
  universe: { route: '/universe', drawn: () => document.querySelector('.universe-map')?.dataset.gl === 'on' },
  // (the galaxy holds software GL behind its notice: pressed through, as a visitor may)
  galaxy: { route: '/galaxy/tatooine', start: 'Try anyway', drawn: () => [...document.querySelectorAll('canvas')].some((c) => c.width > 300) },
  surface: { route: '/galaxy/tatooine/surface', drawn: () => ['walk', 'landing'].includes(document.querySelector('.surface-page')?.dataset.phase) },
};
export const LATE = /\.(glb|gltf|ktx2|hdr|exr|png|jpe?g|webp|avif|mp3|ogg|wav|m4a|woff2?|bin|wasm|js)(\?|$)/i;

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.png': 'image/png', '.mp3': 'audio/mpeg', '.wasm': 'application/wasm', '.glb': 'model/gltf-binary', '.ktx2': 'image/ktx2' };

export function serve(dist = DIST) {
  const server = createServer((req, res) => {
    const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    let file = normalize(join(dist, path));
    if (!file.startsWith(dist)) return res.writeHead(403).end();
    if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
    if (!existsSync(file)) return res.writeHead(404).end();
    res.writeHead(200, { 'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream', 'Cache-Control': 'no-store' }).end(readFileSync(file));
  });
  return new Promise((ok) => server.listen(0, '127.0.0.1', () => ok(server)));
}

// the page's side: every frame's start and the loader's log
function probe() {
  window.__reveal = { log: [] };
  const say = console.info.bind(console);
  console.info = (...a) => {
    if (typeof a[0] === 'string' && a[0].startsWith('[reveal]')) window.__reveal.log.push([performance.now(), a.join(' ')]);
    return say(...a);
  };
  try {
    window.__reveal.long = [];
    new PerformanceObserver((l) => {
      for (const e of l.getEntries()) window.__reveal.long.push([e.startTime, e.duration]);
    }).observe({ type: 'longtask', buffered: true });
  } catch {
    /* no long tasks here */
  }
}

// summary of the frames after the reveal: [t, links, tex, texMB, ...] rows (perf-recorder's F)
export function summarise(frames, t0, { budget: b = budget, window: w = after } = {}) {
  const rows = frames.filter((f) => f[0] >= t0 && f[0] <= t0 + w);
  const dts = [];
  for (let i = 1; i < rows.length; i++) dts.push({ t: rows[i][0] - t0, dt: rows[i][0] - rows[i - 1][0], links: rows[i][1], tex: rows[i][2], texMB: rows[i][3] });
  const tail = dts.filter((d) => d.t > w - 5000).map((d) => d.dt).sort((a, z) => a - z);
  const steady = tail.length ? tail[Math.floor(tail.length / 2)] : 16.7;
  const limit = Math.max(b, steady * 3);
  const over = dts.filter((d) => d.dt > limit);
  const sorted = dts.map((d) => d.dt).sort((a, z) => a - z);
  const pct = (p) => (sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))] : 0);
  return {
    frames: dts.length,
    steady: +steady.toFixed(1),
    limit: +limit.toFixed(1),
    p50: +pct(0.5).toFixed(1),
    p95: +pct(0.95).toFixed(1),
    max: +(sorted.at(-1) ?? 0).toFixed(1),
    over: over.length,
    overFirst5: over.filter((d) => d.t < 5000).length,
    links: dts.reduce((s, d) => s + d.links, 0),
    tex: dts.reduce((s, d) => s + d.tex, 0),
    worst: [...dts].sort((a, z) => z.dt - a.dt).slice(0, 5).map((d) => ({ t: Math.round(d.t), ms: Math.round(d.dt), links: d.links, tex: d.tex })),
    series: dts.map((d) => [Math.round(d.t), +d.dt.toFixed(1)]),
  };
}

async function run(browser, name, base) {
  const j = JOURNEYS[name];
  const context = await browser.newContext(tablet ? { viewport: { width: 1180, height: 820 }, deviceScaleFactor: 2, hasTouch: true } : { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  await context.addInitScript(([q, s]) => {
    try {
      localStorage.setItem('tp-intro', '1');
      localStorage.setItem('tp-start', '"universe"');
      localStorage.setItem('tp-quality', q);
      if (s !== 'none') localStorage.setItem('tp-universe-ship', JSON.stringify(s));
    } catch {
      /* private */
    }
  }, [quality, ship]);
  await context.addInitScript(recorder);
  await context.addInitScript(probe);
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  await cdp.send('Network.enable');
  if (cpu > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpu });
  if (net) {
    const mbit = tablet ? 9 : 20;
    await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: tablet ? 80 : 40, downloadThroughput: (mbit * 1024 * 1024) / 8, uploadThroughput: (mbit * 256 * 1024) / 8 });
  }
  const reqs = [];
  cdp.on('Network.requestWillBeSent', (e) => reqs.push({ id: e.requestId, wall: e.wallTime * 1000, url: e.request.url }));
  const ends = new Map();
  cdp.on('Network.loadingFinished', (e) => ends.set(e.requestId, { at: Date.now(), bytes: e.encodedDataLength }));
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));
  const go = Date.now();
  await page.goto(`${base}/#${j.route}`, { waitUntil: 'domcontentloaded' });
  if (j.start) {
    const button = page.getByRole('button', { name: j.start });
    await button.click({ timeout: 60000 }).catch(() => {});
  }
  const drawn = `(${j.drawn})() && (${veilGone})()`;
  await page.waitForFunction(drawn, null, { timeout: 300000, polling: 50 });
  const revealWall = Date.now();
  const t0 = await page.evaluate(() => performance.now());
  await page.waitForTimeout(after + 300);
  const took = await page.evaluate(() => ({ probe: window.__probe.take(), reveal: window.__reveal }));
  await context.close();
  const s = summarise(took.probe.frames, t0);
  const late = reqs.filter((r) => r.wall >= revealWall && LATE.test(r.url)).map((r) => ({ t: Math.round(r.wall - revealWall), url: r.url.replace(base, '') }));
  const long = (took.reveal.long ?? []).filter(([t]) => t >= t0 && t < t0 + after).map(([t, d]) => [Math.round(t - t0), Math.round(d)]);
  const all = reqs.map((r) => ({ t: Math.round(r.wall - revealWall), done: ends.has(r.id) ? ends.get(r.id).at - revealWall : null, kb: Math.round((ends.get(r.id)?.bytes ?? 0) / 1024), url: r.url.replace(base, '') }));
  return { name, loadMs: revealWall - go, all, ...s, late, lateFirst5: late.filter((r) => r.t < 5000).length, long, log: took.reveal.log.map(([t, m]) => [Math.round(t - t0), m]), errors };
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  if (!existsSync(join(DIST, 'index.html'))) {
    console.log(`FAIL no ${DIST}/index.html (npm run build first)`);
    process.exit(1);
  }
  const names = process.argv.slice(2).filter((a) => JOURNEYS[a]);
  const server = await serve();
  const base = process.env.BASE ?? `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch({ executablePath: process.env.CHROME || (existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined), args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl', '--js-flags=--max-old-space-size=4096'] });
  const results = [];
  let failed = false;
  for (const name of names.length ? names : ['universe', 'galaxy']) {
    try {
      const r = await run(browser, name, base);
      results.push(r);
      const bad = r.overFirst5 > 0 || r.lateFirst5 > 0;
      if (bad) failed = true;
      console.log(`${bad ? 'FAIL' : 'ok  '} ${name.padEnd(9)} veil ${(r.loadMs / 1000).toFixed(1)}s · frames ${r.frames} p50 ${r.p50} p95 ${r.p95} max ${r.max} ms (steady ${r.steady}, limit ${r.limit}) · over ${r.over} (${r.overFirst5} in 5 s) · links ${r.links} tex ${r.tex} · late ${r.late.length} (${r.lateFirst5} in 5 s) · long ${r.long.length}`);
      for (const w of r.worst) console.log(`       worst +${w.t}ms ${w.ms}ms links ${w.links} tex ${w.tex}`);
      for (const l of r.late.slice(0, 12)) console.log(`       late +${l.t}ms ${l.url}`);
      for (const e of r.errors.slice(0, 3)) console.log(`       error ${e}`);
    } catch (err) {
      failed = true;
      console.log(`FAIL ${name} ${String(err).slice(0, 200)}`);
    }
  }
  await browser.close();
  server.close();
  if (process.env.OUT) writeFileSync(process.env.OUT, JSON.stringify({ view: tablet ? 'tablet' : 'desktop', cpu, net, budget, results }, null, 1));
  if (check && failed) process.exit(1);
}
