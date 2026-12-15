/* global window, document, MutationObserver, requestAnimationFrame */
// What happens after a loading screen lifts: the first fifteen seconds
// after the veil goes, measured on the built site under a throttle. The
// owner: "Dont load in until EVERYTHING is loaded". So once the veil has
// gone, no frame may run over budget and no starting-scene asset may be
// fetched in the first five seconds.
//
//   npm run build
//   node scripts/reveal-check.mjs                     (all public journeys, Classic always on a phone)
//   node scripts/reveal-check.mjs universe galaxy     (only these)
//   VIEW=tablet node scripts/reveal-check.mjs         (a supported tablet: 1180x820@2, touch)
//   CPU=1 NET=off node scripts/reveal-check.mjs       (no throttle: the machine's own speed)
//   OUT=lab/reveal.json node scripts/reveal-check.mjs (every frame and request, for a chart)
//   QUALITY=mid node scripts/reveal-check.mjs         (the detail level pinned, tp-quality; high by default)
//   QUALITIES=low,mid,high,ultra node scripts/reveal-check.mjs (each journey at each level in turn)
//   DATA=1 node scripts/reveal-check.mjs              (a line per run: DATA {route, quality, loaderMs, firstFrameMs,
//                                                      overFirst10, firstViewKB, ...}, for a GPU desktop's run)
//   SHIP=none node scripts/reveal-check.mjs           (no ship chosen; xwing by default)
//   ANGLE=metal node scripts/reveal-check.mjs        (a Mac’s GPU, d3d11 on Windows)
//   CHECK=1 node scripts/reveal-check.mjs             (exit 1 on a frame over BUDGET or a late fetch)
//
// It serves dist/ itself and drives Playwright's Chromium. The desktop is a
// mid-range one (CPU 2x slower, network 20 Mbit/s, 40 ms a trip); the tablet
// 4x and 9 Mbit/s, 80 ms. A frame's time is measured relative to the run's
// own steady frame (the median of its last five seconds), because software
// GL in CI draws every frame slowly: on software a hitch is a frame over STEADY x 3 and
// at least BUDGET ms (default 100), and a late fetch is any request for a
// model, picture, sound, font, shader chunk or script after the reveal.
// An explicit BUDGET is absolute, as is the default on hardware. Classic uses classic-perf's phone and
// native scroll, with an absolute 50 ms ceiling. CHECK covers the whole
// frame window, the first five seconds for requests and the whole scroll.
// Each frame also carries the GL work in it (perf-recorder: shader links,
// texture uploads), so a hitch's cause is named.
import { chromium } from 'playwright-core';
import { createServer } from 'node:http';
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { angleFor, findChromium, launchArgs } from './lib/chromium.mjs';
import { PHONE, scrollHome } from './lib/reveal-classic.mjs';
import { WORLD_JOURNEYS } from './lib/reveal-worlds.mjs';
import { recorder } from './lib/perf-recorder.mjs';

const ROOT = resolve(fileURLToPath(import.meta.url), '../..');
const DIST = resolve(ROOT, process.env.DIST ?? 'dist');
const tablet = process.env.VIEW === 'tablet';
const angle = angleFor({});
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
  galaxy: { route: '/galaxy/tatooine', start: 'Try anyway', drawn: () => document.querySelector('.galaxy-map')?.dataset.gl === 'on' },
  classic: { route: '/home', drawn: () => Boolean(document.querySelector('.home-hero')) },
  ...WORLD_JOURNEYS,
};
export const LATE = /\.(glb|gltf|ktx2|hdr|exr|png|jpe?g|webp|avif|mp3|ogg|wav|m4a|woff2?|bin|wasm|js|mjs|css|basis|svg|gif|aac|opus|mp4|webm|mpd|flac|ktx|drc|obj|fbx|ttf|otf|glsl|wgsl)([?#]|$)/i;

// Chromium requests the tab icon as Other when navigation completes.
// The same URL used by the scene as an image still counts.
export function sceneRequest({ url, type }) {
  if (!/^https?:/.test(url)) return false;
  const path = new URL(url).pathname;
  if (type === 'Other' && path === '/icon.svg') return false;
  return LATE.test(url) || ['Image', 'Font', 'Media', 'Script', 'Stylesheet'].includes(type) || /^\/(?:h\/[^/]+\/)?(audio|models|textures|packs|ui|astra)\/.*\.json$/i.test(path);
}

// A page CDP session sees the worker script but can miss a fetch from
// inside that worker. Keep the unmatched browser-context requests as
// well. Match each occurrence to the closest start of the same URL so a
// worker retry of a file already fetched by the page still counts.
export function workerRequests(page, context) {
  const groups = new Map();
  for (const req of context) {
    if (!groups.has(req.url)) groups.set(req.url, []);
    groups.get(req.url).push(req);
  }
  for (const req of page) {
    const group = groups.get(req.url);
    if (!group?.length) continue;
    const gap = (r) => Math.abs(r.wall - req.wall);
    const match = group.reduce((a, b) => gap(b) < gap(a) ? b : a);
    group.splice(group.indexOf(match), 1);
  }
  return [...groups.values()].flat();
}

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.png': 'image/png', '.mp3': 'audio/mpeg', '.wasm': 'application/wasm', '.glb': 'model/gltf-binary', '.ktx2': 'image/ktx2' };

export function serve(dist = DIST) {
  const server = createServer((req, res) => {
    const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    let file = normalize(join(dist, path));
    if (!file.startsWith(dist)) return res.writeHead(403).end();
    if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
    if (!existsSync(file)) return res.writeHead(404).end();
    const ext = extname(file);
    const headers = { 'Content-Type': TYPES[ext] ?? 'application/octet-stream', 'Cache-Control': 'no-store' };
    const body = readFileSync(file);
    if (req.headers['x-reveal-phone'] && ['.html', '.js', '.css', '.json', '.svg'].includes(ext)) {
      return res.writeHead(200, { ...headers, 'Content-Encoding': 'gzip' }).end(gzipSync(body));
    }
    res.writeHead(200, headers).end(body);
  });
  return new Promise((ok) => server.listen(0, '127.0.0.1', () => ok(server)));
}

// the page's side: every frame's start and the loader's log
function probe(phone, drawn, clear) {
  const state = (window.__reveal = { log: [], cls: 0 });
  // Mark the DOM change in the renderer. A polling round trip can take
  // several frames on software GL and hide the very first requests.
  const mark = () => {
    if (phone) {
      if (!document.querySelector('.home-hero')) return;
      requestAnimationFrame(() => { state.lift = performance.now(); });
    } else {
      // Some worlds remove an opening of their own and have no veil.
      if (!clear() || (!document.querySelector('.loading-veil.is-done') && !drawn())) return;
      state.lift = performance.now();
    }
    watch.disconnect();
    document.removeEventListener('load', mark, true);
  };
  const watch = new MutationObserver(mark);
  watch.observe(document, {
    childList: true, subtree: true, attributes: true,
    attributeFilter: ['class', 'data-gl', 'data-phase', 'data-on', 'data-playing', 'data-opening', 'width'],
  });
  document.addEventListener('load', mark, true);
  if (phone) new PerformanceObserver((l) => {
    for (const e of l.getEntries()) if (!e.hadRecentInput) state.cls += e.value;
  }).observe({ type: 'layout-shift', buffered: true });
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
export function summarise(frames, t0, { budget: b = budget, window: w = after, absolute } = {}) {
  const dts = [];
  let last = t0;
  for (const [at, links, tex, texMB, bufMB, draws, tris, glMs, , slow, , sizes, main, gpu, pipes] of frames) {
    if (at <= t0) continue;
    // Include both edges. Even a stall that ends past the window matters.
    dts.push({ t: at - t0, dt: at - last, links, tex, texMB, bufMB, draws, tris, glMs, slow, sizes, main, gpu, pipes });
    last = at;
    if (at >= t0 + w) break;
  }
  const tail = dts.filter((d) => d.t > w - 5000 && d.t <= w).map((d) => d.dt).sort((a, z) => a - z);
  const steady = tail.length ? tail[Math.floor(tail.length / 2)] : null;
  const limit = absolute ?? Math.max(b, (steady ?? 16.7) * 3);
  const over = dts.filter((d) => d.dt > limit);
  const sorted = dts.map((d) => d.dt).sort((a, z) => a - z);
  const pct = (p) => (sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))] : 0);
  return {
    frames: dts.length,
    steady: steady === null ? null : +steady.toFixed(1),
    steadyFrames: tail.length,
    limit: +limit.toFixed(1),
    p50: +pct(0.5).toFixed(1),
    p95: +pct(0.95).toFixed(1),
    max: +(sorted.at(-1) ?? 0).toFixed(1),
    over: over.length,
    overFirst5: over.filter((d) => d.t - d.dt < 5000).length,
    overFirst10: over.filter((d) => d.t - d.dt < 10000).length,
    links: dts.reduce((s, d) => s + d.links, 0),
    tex: dts.reduce((s, d) => s + d.tex, 0),
    worst: [...dts].sort((a, z) => z.dt - a.dt).slice(0, 5).map((d) => ({ t: Math.round(d.t), ms: Math.round(d.dt), links: d.links, tex: d.tex })),
    work: dts,
    series: dts.map((d) => [Math.round(d.t), +d.dt.toFixed(1)]),
  };
}

// One run as one line of data (DATA=1): the loader's time, the first
// frame after it, the frames over the limit that began in the first ten
// seconds, and what the first view downloaded (every request started
// before the reveal) against what came after.
export function datum(r) {
  const kb = (list) => list.reduce((s, q) => s + (q.kb ?? 0), 0);
  return {
    route: r.name, quality: r.quality, view: r.view, loaderMs: r.loadMs,
    firstFrameMs: r.series?.[0]?.[0] ?? null, overFirst10: r.overFirst10, limitMs: r.limit,
    firstViewKB: kb(r.all.filter((q) => q.t < 0)), lateKB: kb(r.all.filter((q) => q.t >= 0)), late: r.late.length,
  };
}

// QUALITIES=low,ultra: each journey at each detail level, in turn
const LEVELS = ['low', 'mid', 'high', 'ultra'];
export function qualities(list, fallback) {
  const out = (list ?? fallback).split(',').map((q) => q.trim()).filter(Boolean);
  for (const q of out) if (!LEVELS.includes(q)) throw new Error(`Unknown quality ${q} (${LEVELS.join(', ')})`);
  return out;
}

export function failed(run) {
  if (!run.frames || run.over || run.lateFirst5 || run.errors.length || run.log.some(([, m]) => m.includes('timed out'))) return true;
  return run.name === 'classic' && (!run.scroll?.foot || !run.scroll.frames || run.scroll.over50 > 0);
}

async function run(browser, name, base, quality) {
  const phone = name === 'classic';
  const cpu = Number(process.env.CPU ?? (phone || tablet ? 4 : 2));
  if (!(cpu >= 1)) throw new Error('CPU must be at least 1');
  const j = JOURNEYS[name];
  const context = await browser.newContext(phone ? { ...PHONE, extraHTTPHeaders: { 'x-reveal-phone': '1' } } : tablet ? { viewport: { width: 1180, height: 820 }, deviceScaleFactor: 2, hasTouch: true } : { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  await context.addInitScript(([q, s, classic, world]) => {
    try {
      localStorage.setItem('tp-intro', '1');
      localStorage.setItem('tp-start', classic ? '"home"' : '"universe"');
      if (classic) return;
      if (world) {
        localStorage.setItem('tp-worlds', '"load"');
        localStorage.setItem('tp-software', '"on"');
      }
      localStorage.setItem('tp-quality', q);
      if (s !== 'none') localStorage.setItem('tp-universe-ship', JSON.stringify(s));
    } catch {
      /* private */
    }
  }, [quality, ship, phone, name !== 'universe' && name !== 'galaxy']);
  await context.addInitScript(recorder);
  await context.addInitScript({ content: `(${probe})(${phone}, (${j.drawn}), (${veilGone}))` });
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  await cdp.send('Network.enable');
  if (cpu > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpu });
  if (net) {
    const mbit = phone ? 1.6 : tablet ? 9 : 20;
    await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: phone ? 150 : tablet ? 80 : 40, downloadThroughput: (mbit * 1024 * 1024) / 8, uploadThroughput: ((phone ? 750 : mbit * 256) * 1024) / 8 });
  }
  const seen = [];
  context.on('request', (req) => seen.push({ req, at: Date.now() }));
  const reqs = [];
  cdp.on('Network.requestWillBeSent', (e) => reqs.push({ id: e.requestId, type: e.type, start: e.timestamp, wall: e.wallTime * 1000, url: e.request.url }));
  const status = new Map();
  cdp.on('Network.responseReceived', (e) => status.set(e.requestId, e.response.status));
  const ends = new Map();
  cdp.on('Network.loadingFinished', (e) => ends.set(e.requestId, { at: e.timestamp, bytes: e.encodedDataLength }));
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));
  await page.goto(`${base}/#${j.route}`, { waitUntil: 'domcontentloaded' });
  if (j.enter) await j.enter(page);
  if (j.start) {
    const button = page.getByRole('button', { name: j.start });
    await Promise.race([button.waitFor({ timeout: 300000 }), page.waitForFunction(j.drawn, null, { timeout: 300000 })]);
    if (await button.isVisible()) await button.click();
  }
  const drawn = `(${j.drawn})() && (${veilGone})() && window.__reveal.lift`;
  await page.waitForFunction(drawn, null, { timeout: 300000, polling: 50 });
  const { t0, origin } = await page.evaluate(() => ({ t0: window.__reveal.lift, origin: performance.timeOrigin }));
  const revealWall = origin + t0;
  const through = (ms) => page.waitForFunction((until) => window.__probe.take().frames.at(-1)?.[0] >= until, t0 + ms, { timeout: ms + 90000, polling: 100 });
  let scroll = null;
  if (phone) {
    await through(5000);
    await page.evaluate(`void (${scrollHome})().then(value => { window.__reveal.scroll = value; })`);
    await page.waitForFunction(() => window.__reveal.scroll, null, { timeout: 120000, polling: 500 });
    scroll = await page.evaluate(() => window.__reveal.scroll);
  }
  await through(after);
  const took = await page.evaluate(() => ({ probe: window.__probe.take(), reveal: window.__reveal }));
  const extra = workerRequests(reqs, seen.map(({ req, at }) => ({
    url: req.url(), wall: req.timing().startTime || at, type: req.resourceType().replace(/^./, (c) => c.toUpperCase()),
  })));
  reqs.push(...extra);
  reqs.sort((a, b) => a.wall - b.wall);
  if (process.env.SHOTS) await page.screenshot({ path: resolve(process.env.SHOTS, name + '.png'), timeout: 120000 });
  const absolute = phone ? Math.min(50, budget) : angle === 'swiftshader' && !process.env.BUDGET ? undefined : budget;
  const s = summarise(took.probe.frames, t0, { absolute });
  const late = reqs.filter((r) => r.wall >= revealWall && r.wall < revealWall + after && sceneRequest(r)).map((r) => ({ t: Math.floor(r.wall - revealWall), url: r.url.replace(base, '') }));
  const long = (took.reveal.long ?? []).filter(([t]) => t >= t0 && t < t0 + after).map(([t, d]) => [Math.round(t - t0), Math.round(d)]);
  const loaf = took.probe.loaf.filter(({ t }) => t >= t0).map((entry) => ({ ...entry, t: Math.round(entry.t - t0) }));
  const all = reqs.map((r) => ({ type: r.type, status: status.get(r.id), t: Math.round(r.wall - revealWall), done: ends.has(r.id) ? Math.round(r.wall - revealWall + 1000 * (ends.get(r.id).at - r.start)) : null, kb: Math.round((ends.get(r.id)?.bytes ?? 0) / 1024), url: r.url.replace(base, '') }));
  return { name, quality: phone ? 'classic' : quality, view: phone ? 'phone' : tablet ? 'tablet' : 'desktop', cpu, loadMs: Math.round(t0), scroll, cls: took.reveal.cls, all, ...s, late, lateFirst5: late.filter((r) => r.t < 5000).length, long, loaf, log: took.reveal.log.map(([t, m]) => [Math.round(t - t0), m]), errors };
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  if (!existsSync(join(DIST, 'index.html'))) {
    console.log(`FAIL no ${DIST}/index.html (npm run build first)`);
    process.exit(1);
  }
  // Tatooine’s surface now redirects to orbit. Preserve the short command
  // with a playable surface and require a real draw as well as its phase.
  const names = process.argv.slice(2).map((name) => name === 'surface' ? 'yavin' : name);
  for (const name of names) if (!Object.hasOwn(JOURNEYS, name)) throw new Error('Unknown journey ' + name);
  if (check && !(after >= 15000 && budget > 0 && budget <= 100)) throw new Error('CHECK needs at least 15 s and a frame budget of 100 ms or less');
  const server = await serve();
  const base = process.env.BASE ?? `http://127.0.0.1:${server.address().port}`;
  const executablePath = findChromium() ?? (existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined);
  const browsers = new Map();
  const results = [];
  let red = false;
  const levels = qualities(process.env.QUALITIES, quality);
  const jobs = (names.length ? names : Object.keys(JOURNEYS)).flatMap((name) => (name === 'classic' ? [[name, null]] : levels.map((q) => [name, q])));
  for (const [name, q] of jobs) {
    try {
      const phone = name === 'classic';
      if (!browsers.has(phone)) browsers.set(phone, await chromium.launch({ executablePath, args: phone ? [] : [...launchArgs({ angle }), '--js-flags=--max-old-space-size=4096'] }));
      const browser = browsers.get(phone);
      const r = await run(browser, name, base, q);
      results.push(r);
      const bad = failed(r);
      if (bad) red = true;
      if (process.env.DATA) console.log('DATA ' + JSON.stringify(datum(r)));
      console.log(`${bad ? 'FAIL' : 'ok  '} ${name.padEnd(9)}${q ? ' ' + q.padEnd(5) : ''} veil ${(r.loadMs / 1000).toFixed(1)}s · frames ${r.frames} p50 ${r.p50} p95 ${r.p95} max ${r.max} ms (steady ${r.steady ?? 'unavailable'} from ${r.steadyFrames}, limit ${r.limit}) · over ${r.over} (${r.overFirst5} in 5 s) · links ${r.links} tex ${r.tex} · late ${r.late.length} (${r.lateFirst5} in 5 s) · long ${r.long.length}`);
      if (r.scroll) console.log('       scroll', r.scroll, 'CLS', r.cls);
      for (const [, m] of r.log) console.log('      ', m);
      for (const w of r.worst) console.log(`       worst +${w.t}ms ${w.ms}ms links ${w.links} tex ${w.tex}`);
      for (const l of r.late.slice(0, 12)) console.log(`       late +${l.t}ms ${l.url}`);
      const unavailable = r.all.filter((req) => req.status >= 400);
      if (unavailable.length) console.log('       HTTP errors', unavailable.length, unavailable.slice(0, 3).map(({ url }) => url));
      for (const e of r.errors.slice(0, 3)) console.log(`       error ${e}`);
    } catch (err) {
      results.push({ name, quality: q, failure: String(err) });
      red = true;
      console.log(`FAIL ${name} ${String(err).slice(0, 200)}`);
    } finally {
      for (const browser of browsers.values()) for (const context of browser.contexts()) await context.close();
    }
    if (process.env.OUT) writeFileSync(process.env.OUT, JSON.stringify({ angle, net, budget, results }, null, 1));
  }
  for (const browser of browsers.values()) await browser.close();
  server.close();
  if (check && red) process.exit(1);
}
