// A route of the built site loaded in Chromium, its main thread profiled
// from the address to `settle` ms later, and the time split by kind (the
// site's code, three.js, React's vendor chunk, the browser's own work),
// by chunk and by function. The profile is written beside, for prof.mjs.
// The browser and its GL are scripts/lib/chromium.mjs's (SwiftShader in the
// Linux cloud, where the browser's own share is mostly GL on the CPU).
//
//   npm run build && npx vite preview --port 4317 --strictPort &
//   node docs/superpowers/evidence/rust-for-speed/tools/page-prof.mjs http://localhost:4317 /home 5000 lab/rust-for-speed/home
import { chromium } from 'playwright-core';
import { writeFileSync } from 'node:fs';
import { angleFor, findChromium, launchArgs } from '../../../../../scripts/lib/chromium.mjs';

const [base, route, settle = '5000', out = 'lab/rust-for-speed/page'] = process.argv.slice(2);
const browser = await chromium.launch({ executablePath: findChromium() ?? undefined, args: launchArgs({ angle: angleFor() }) });
const ctx = await browser.newContext({ viewport: { width: 1470, height: 956 }, deviceScaleFactor: 1 });
const page = await ctx.newPage();
await page.addInitScript(() => {
  window.__long = [];
  try { new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__long.push(Math.round(e.duration)); }).observe({ type: 'longtask', buffered: true }); } catch {}
});
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const cdp = await ctx.newCDPSession(page);
await cdp.send('Performance.enable');
await cdp.send('Profiler.enable');
await cdp.send('Profiler.setSamplingInterval', { interval: 200 });
await cdp.send('Profiler.start');
const t0 = Date.now();
await page.goto(`${base}/#${route}`, { waitUntil: 'load', timeout: 120000 });
const loadMs = Date.now() - t0;
await page.waitForTimeout(+settle);
const { profile } = await cdp.send('Profiler.stop');
const { metrics } = await cdp.send('Performance.getMetrics');
const m = Object.fromEntries(metrics.map((x) => [x.name, x.value]));
const long = await page.evaluate(() => window.__long);
const vitals = await page.evaluate(() => {
  const nav = performance.getEntriesByType('navigation')[0];
  const fcp = performance.getEntriesByName('first-contentful-paint')[0];
  return { domContentLoaded: Math.round(nav?.domContentLoadedEventEnd ?? 0), fcp: Math.round(fcp?.startTime ?? 0), scripts: performance.getEntriesByType('resource').filter((r) => r.initiatorType === 'script' || r.name.endsWith('.js')).length, jsKB: Math.round(performance.getEntriesByType('resource').filter((r) => r.name.endsWith('.js')).reduce((a, r) => a + (r.encodedBodySize || 0), 0) / 1024) };
});
writeFileSync(`${out}.cpuprofile`, JSON.stringify(profile));
// self time by chunk, and by kind
const nodes = new Map(profile.nodes.map((n) => [n.id, n]));
const byChunk = new Map(); const byKind = new Map(); const byFn = new Map(); let total = 0;
profile.samples.forEach((id, i) => {
  const dt = profile.timeDeltas[i] || 0; const cf = nodes.get(id).callFrame; total += dt;
  const u = cf.url; const chunk = u ? u.replace(/^.*\/assets\//, '').replace(/-[A-Za-z0-9_-]{8}\.js$/, '.js').replace(/^https?:\/\/[^/]+\//, '') : cf.functionName;
  const kind = !u ? (cf.functionName === '(idle)' ? 'idle' : cf.functionName === '(garbage collector)' ? 'gc' : cf.functionName === '(program)' ? 'browser (layout, style, paint, parse…)' : 'native') : /vendor/.test(chunk) ? 'react (vendor chunk)' : /^three/.test(chunk) ? 'three.js' : 'site code';
  byChunk.set(chunk, (byChunk.get(chunk) || 0) + dt); byKind.set(kind, (byKind.get(kind) || 0) + dt);
  if (kind === 'site code') { const k = `${cf.functionName || '(anon)'} @ ${chunk}:${cf.lineNumber + 1}`; byFn.set(k, (byFn.get(k) || 0) + dt); }
});
const ms = (us) => (us / 1000).toFixed(0);
const busy = total - (byKind.get('idle') || 0);
console.log(`\n== ${route}  load event ${loadMs} ms, FCP ${vitals.fcp} ms, DCL ${vitals.domContentLoaded} ms, ${vitals.scripts} scripts (${vitals.jsKB} KB over the wire), errors ${errors.length}`);
console.log(`   main thread over ${ms(total)} ms profiled: busy ${ms(busy)} ms; ScriptDuration ${(m.ScriptDuration * 1000).toFixed(0)} ms, Layout ${(m.LayoutDuration * 1000).toFixed(0)} ms, RecalcStyle ${(m.RecalcStyleDuration * 1000).toFixed(0)} ms; long tasks ${long.length} (${long.reduce((a, b) => a + b, 0)} ms; worst ${Math.max(0, ...long)})`);
console.log('   by kind (share of busy):');
for (const [k, v] of [...byKind].filter(([k]) => k !== 'idle').sort((a, b) => b[1] - a[1])) console.log(`     ${ms(v).padStart(6)} ms ${(100 * v / busy).toFixed(1).padStart(5)} %  ${k}`);
console.log('   top chunks:');
for (const [k, v] of [...byChunk].filter(([k]) => k !== '(idle)').sort((a, b) => b[1] - a[1]).slice(0, 10)) console.log(`     ${ms(v).padStart(6)} ms ${(100 * v / busy).toFixed(1).padStart(5)} %  ${k}`);
console.log('   top site functions:');
for (const [k, v] of [...byFn].sort((a, b) => b[1] - a[1]).slice(0, 10)) console.log(`     ${ms(v).padStart(6)} ms ${(100 * v / busy).toFixed(1).padStart(5)} %  ${k}`);
if (errors.length) console.log('   errors:', errors.slice(0, 3));
await browser.close();
