/* global window, document, MutationObserver, requestAnimationFrame */
// What the Classic site costs a phone, measured on the built site: what a
// route downloads before it has drawn, when it paints (FCP, LCP), how much
// it shifts (CLS), how long the main thread is held (long tasks), what an
// idle five seconds still costs (frames asked for, styles recalculated,
// layouts) and how evenly a scroll to the foot of the page draws (its
// frames, its long tasks, the seconds spent restyling, what shifted and how
// often the colours changed under it).
//
//   npm run build
//   node scripts/classic-perf.mjs                    (every Classic route, a phone)
//   node scripts/classic-perf.mjs /home /travel      (only these)
//   VIEW=desktop node scripts/classic-perf.mjs       (1440x900, no touch)
//   CPU=1 NET=off node scripts/classic-perf.mjs      (no throttling: the machine's own speed)
//   OUT=lab/classic-perf.json node scripts/classic-perf.mjs
//
// It serves dist/ itself (gzip on text, as the host does, so a byte counted
// is a byte a visitor downloads) and drives Playwright's Chromium. The
// phone is 390x844@3 by touch with a phone's user agent, the CPU slowed
// four times (CPU=) and the network a slow 4G (1.6 Mbit/s down, 150 ms a
// round trip; NET=off for none). Numbers move a few per cent run to run:
// compare a before and an after made on the same machine, three runs each
// (RUNS=3 prints the median). The design it was written for:
// docs/superpowers/specs/2026-12-13-classic-performance-and-bloat-design.md
import { chromium } from 'playwright-core';
import { createServer } from 'node:http';
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { extname, join, normalize, resolve } from 'node:path';
import { gzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(import.meta.url), '../..');
const DIST = resolve(ROOT, process.env.DIST ?? 'dist');
const ROUTES = ['/home', '/experience', '/projects', '/resume', '/contact', '/travel', '/terminal', '/worlds', '/changes'];
const routes = process.argv.slice(2).filter((a) => a.startsWith('/'));
const view = process.env.VIEW === 'desktop' ? 'desktop' : 'phone';
const cpu = Number(process.env.CPU ?? 4);
const net = process.env.NET !== 'off';
const runs = Math.max(1, Number(process.env.RUNS ?? 1));

if (!existsSync(join(DIST, 'index.html'))) {
  console.log(`FAIL no ${DIST}/index.html (npm run build first)`);
  process.exit(1);
}

// ── the built site, gzipped as the host sends it ──
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.woff': 'font/woff', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.png': 'image/png', '.gif': 'image/gif', '.mp4': 'video/mp4', '.webm': 'video/webm', '.mp3': 'audio/mpeg', '.wasm': 'application/wasm', '.pdf': 'application/pdf' };
const TEXT = new Set(['.html', '.js', '.css', '.json', '.svg']);
const zipped = new Map();
const server = createServer((req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  let file = normalize(join(DIST, path));
  if (!file.startsWith(DIST)) return res.writeHead(403).end();
  if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
  if (!existsSync(file)) return res.writeHead(404).end();
  const ext = extname(file);
  const head = { 'Content-Type': TYPES[ext] ?? 'application/octet-stream', 'Cache-Control': 'no-store' };
  if (TEXT.has(ext)) {
    if (!zipped.has(file)) zipped.set(file, gzipSync(readFileSync(file)));
    return res.writeHead(200, { ...head, 'Content-Encoding': 'gzip' }).end(zipped.get(file));
  }
  res.writeHead(200, head).end(readFileSync(file));
});
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const base = `http://127.0.0.1:${server.address().port}`;

// ── one visit ──
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36' };
const DESKTOP = { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 };
const kind = (url, type) => (type === 'Script' || /\.js$/.test(url) ? 'js' : type === 'Stylesheet' ? 'css' : type === 'Font' ? 'font' : type === 'Image' ? 'img' : type === 'Media' ? 'media' : type === 'Document' ? 'html' : 'other');
const metricsOf = async (cdp) => Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map((m) => [m.name, m.value]));
const diff = (a, b, keys) => Object.fromEntries(keys.map((k) => [k, +(b[k] - a[k]).toFixed(3)]));

async function visit(browser, route) {
  const context = await browser.newContext(view === 'phone' ? PHONE : DESKTOP);
  // (a visit that has been here: no intro over the page, and the address is the page's own)
  await context.addInitScript(() => {
    try {
      localStorage.setItem('tp-intro', '1');
      localStorage.setItem('tp-start', '"home"');
    } catch {
      /* a private window */
    }
    window.__perf = { lcp: 0, lcpEl: '', cls: 0, long: 0, longCount: 0, fcp: 0, raf: 0, themes: 0, shifts: {} };
    // (each time the page's colours change: the whole document is restyled)
    document.addEventListener('DOMContentLoaded', () => new MutationObserver(() => (window.__perf.themes += 1)).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] }));
    new PerformanceObserver((l) => {
      for (const e of l.getEntries()) {
        window.__perf.lcp = e.startTime;
        window.__perf.lcpEl = `${e.element?.tagName ?? '?'}.${String(e.element?.className ?? '').slice(0, 40)} ${e.url ? e.url.split('/').pop() : ''}`;
      }
    }).observe({ type: 'largest-contentful-paint', buffered: true });
    new PerformanceObserver((l) => {
      for (const e of l.getEntries()) {
        if (e.hadRecentInput) continue;
        window.__perf.cls += e.value;
        // (what moved, by its tag and class: the scroll's shifts are named in the JSON)
        for (const s of e.sources ?? []) {
          const n = s.node;
          const name = !n ? 'gone' : n.nodeType === 1 ? `${n.tagName}.${String(n.className?.baseVal ?? n.className).slice(0, 40)}` : `text in .${String(n.parentElement?.className).slice(0, 40)}`;
          window.__perf.shifts[name] = (window.__perf.shifts[name] ?? 0) + e.value;
        }
      }
    }).observe({ type: 'layout-shift', buffered: true });
    new PerformanceObserver((l) => {
      for (const e of l.getEntries()) {
        window.__perf.long += Math.max(0, e.duration - 50);
        window.__perf.longCount += 1;
      }
    }).observe({ type: 'longtask', buffered: true });
    new PerformanceObserver((l) => {
      for (const e of l.getEntries()) if (e.name === 'first-contentful-paint') window.__perf.fcp = e.startTime;
    }).observe({ type: 'paint', buffered: true });
    // every frame the page asks for, whoever asks
    const raf = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (fn) => {
      window.__perf.raf += 1;
      return raf(fn);
    };
  });
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Performance.enable');
  if (cpu > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpu });
  if (net) await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: (1.6 * 1024 * 1024) / 8, uploadThroughput: (750 * 1024) / 8 });
  const reqs = new Map();
  cdp.on('Network.responseReceived', (e) => reqs.set(e.requestId, { url: e.response.url, type: e.type, bytes: 0 }));
  cdp.on('Network.loadingFinished', (e) => {
    const r = reqs.get(e.requestId);
    if (r) r.bytes = e.encodedDataLength;
  });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));

  await page.goto(`${base}/#${route}`, { waitUntil: 'load', timeout: 120000 });
  // the page has drawn and gone quiet: no request for a second and a half
  let quiet = reqs.size;
  for (let i = 0; i < 40; i++) {
    await page.waitForTimeout(1500);
    if (reqs.size === quiet) break;
    quiet = reqs.size;
  }
  const loaded = await page.evaluate(() => ({ ...window.__perf }));
  const sums = {};
  for (const r of reqs.values()) {
    if (!r.url.startsWith(base)) continue;
    const k = kind(r.url, r.type);
    sums[k] = sums[k] ?? { n: 0, kb: 0 };
    sums[k].n += 1;
    sums[k].kb += r.bytes / 1024;
  }
  const largest = [...reqs.values()].filter((r) => r.url.startsWith(base)).sort((a, b) => b.bytes - a.bytes).slice(0, 15).map((r) => `${Math.round(r.bytes / 1024)} ${r.url.slice(base.length)}`);
  const total = Object.values(sums).reduce((a, s) => ({ n: a.n + s.n, kb: a.kb + s.kb }), { n: 0, kb: 0 });
  const atLoad = await metricsOf(cdp);

  // five seconds with no hand on it: what the page does when nothing is asked of it
  const KEYS = ['ScriptDuration', 'LayoutDuration', 'RecalcStyleDuration', 'TaskDuration', 'LayoutCount', 'RecalcStyleCount'];
  const raf0 = await page.evaluate(() => window.__perf.raf);
  const m0 = await metricsOf(cdp);
  await page.waitForTimeout(5000);
  const m1 = await metricsOf(cdp);
  const idle = { ...diff(m0, m1, KEYS), raf: (await page.evaluate(() => window.__perf.raf)) - raf0 };

  // a scroll to the foot of the page, a screen every 400 ms, frames timed
  const long0 = await page.evaluate(() => ({ long: window.__perf.long, n: window.__perf.longCount, themes: window.__perf.themes, cls: window.__perf.cls }));
  const s0 = await metricsOf(cdp);
  const scroll = await page.evaluate(
    () =>
      new Promise((done) => {
        const gaps = [];
        let last = performance.now();
        let on = true;
        const tick = (t) => {
          gaps.push(t - last);
          last = t;
          if (on) requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
        let steps = 0;
        const step = () => {
          const foot = document.documentElement.scrollHeight - window.innerHeight;
          if (window.scrollY >= foot - 2 || steps++ > 60) {
            on = false;
            gaps.sort((a, b) => a - b);
            const at = (q) => +gaps[Math.min(gaps.length - 1, Math.floor(gaps.length * q))].toFixed(1);
            return done({ frames: gaps.length, p50: at(0.5), p95: at(0.95), max: at(1), over50: gaps.filter((g) => g > 50).length, height: document.documentElement.scrollHeight, screens: steps });
          }
          window.scrollBy({ top: window.innerHeight * 0.9, behavior: 'smooth' });
          setTimeout(step, 400);
        };
        step();
      }),
  );
  const s1 = await metricsOf(cdp);
  const long1 = await page.evaluate(() => ({ long: window.__perf.long, n: window.__perf.longCount, cls: window.__perf.cls, themes: window.__perf.themes, shifts: Object.entries(window.__perf.shifts).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k, v]) => `${v.toFixed(2)} ${k}`) }));
  const dom = await page.evaluate(() => ({ nodes: document.querySelectorAll('*').length, running: document.getAnimations().filter((a) => a.playState === 'running').length, forever: document.getAnimations().filter((a) => a.playState === 'running' && a.effect?.getComputedTiming().iterations === Infinity).length }));
  await context.close();
  return {
    route,
    load: { fcp: Math.round(loaded.fcp), lcp: Math.round(loaded.lcp), lcpEl: loaded.lcpEl.trim(), cls: +loaded.cls.toFixed(3), tbt: Math.round(loaded.long), longTasks: loaded.longCount, script: +atLoad.ScriptDuration.toFixed(2), layout: +atLoad.LayoutDuration.toFixed(2), style: +atLoad.RecalcStyleDuration.toFixed(2), heapMb: +(atLoad.JSHeapUsedSize / 1048576).toFixed(1) },
    bytes: { requests: total.n, kb: Math.round(total.kb), ...Object.fromEntries(Object.entries(sums).map(([k, s]) => [k, `${s.n}/${Math.round(s.kb)}`])) },
    largest,
    idle,
    scroll: { ...scroll, ...diff(s0, s1, KEYS), tbt: Math.round(long1.long - long0.long), longTasks: long1.n - long0.n, cls: +(long1.cls - long0.cls).toFixed(3), themes: long1.themes - long0.themes, shifted: long1.shifts },
    dom,
    errors,
  };
}

const median = (list) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)];
// (the median of each number over the runs; a word is the first run's)
const fold = (all) => {
  const one = all[0];
  if (all.length === 1) return one;
  const walk = (pick) => (typeof pick(one) === 'number' ? median(all.map(pick)) : typeof pick(one) === 'object' && pick(one) && !Array.isArray(pick(one)) ? Object.fromEntries(Object.keys(pick(one)).map((k) => [k, walk((r) => pick(r)[k])])) : pick(one));
  return walk((r) => r);
};

const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const report = [];
console.log(`${view}, CPU ÷${cpu}, network ${net ? 'slow 4G' : 'unthrottled'}, ${runs} run${runs > 1 ? 's' : ''} a route\n`);
console.log('route        | req |  kB  | js kB | css kB | FCP  | LCP  | CLS   | TBT  | idle rAF | idle style | idle task s | scroll p95 | >50ms | scroll TBT | scroll style s | scroll CLS | themes | forever');
console.log('---          | --- | ---  | ---   | ---    | ---  | ---  | ---   | ---  | ---      | ---        | ---         | ---        | ---   | ---        | ---            | ---        | ---    | ---');
for (const route of routes.length ? routes : ROUTES) {
  const all = [];
  for (let i = 0; i < runs; i++) all.push(await visit(browser, route));
  const r = fold(all);
  report.push(r);
  const kb = (k) => String(r.bytes[k] ?? '0/0').split('/')[1];
  console.log([route.padEnd(12), r.bytes.requests, r.bytes.kb, kb('js'), kb('css'), r.load.fcp, r.load.lcp, r.load.cls, r.load.tbt, r.idle.raf, r.idle.RecalcStyleCount, r.idle.TaskDuration, r.scroll.p95, r.scroll.over50, r.scroll.tbt, r.scroll.RecalcStyleDuration, r.scroll.cls, r.scroll.themes, r.dom.forever].join(' | '));
  if (r.errors.length) console.log(`  errors: ${r.errors.join(' ; ')}`);
}
await browser.close();
server.close();
if (process.env.OUT) writeFileSync(resolve(ROOT, process.env.OUT), JSON.stringify({ view, cpu, net, runs, when: new Date().toISOString(), report }, null, 2));
else console.log(`\n(OUT=<file> writes every number as JSON: the LCP's element, each kind's requests, the fifteen largest downloads, the scroll's layouts)`);
