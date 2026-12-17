/* global window, requestAnimationFrame, performance */
// The parity check: the site's frame of a Houdini shot camera beside Houdini's frame of the same camera, measured.
//
//   node scripts/tatooine/port/parity.mjs [--shot walk,over,aerial_heartland,...] [--light morning] [--q ultra]
//        [--site http://127.0.0.1:5199] [--serve] [--date 2026-12-18] [--no-perf] [--notes <file>]
//
// For each shot: opens `<site>/#/tatooine?shot=<name>&q=<q>&proof` at 1920 x 1080 in headless Chromium with WebGPU
// (one browser at a time: the card is shared with Karma), waits for window.__tatooine__.ready, takes the screenshot, finds
// the newest Houdini frame of the same camera in the shared folder's renders/ (renders/*-<houdini name>-<light>-*/frame.png),
// runs parity_metrics.py (SSIM, R/G, R/B, saturation, luminance histogram, detail) and writes
// renders/<date>-parity-<shot>/{houdini,site,diff}.jpg and metrics.json. Then, once, the GPU frame time at 2560 x 1440 from
// the page's own gpuMs/fps (site-light) or, without them, from requestAnimationFrame. Finally notes/parity.md in the
// shared folder, the biggest gaps first.
//
// --serve starts `vite` on the site's port from this checkout and stops it at the end (local only).
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i < 0 ? d : (process.argv[i + 1]?.startsWith('--') || process.argv[i + 1] === undefined ? true : process.argv[i + 1]); };
const SHARED = process.env.TAT_SHARED ?? join(homedir(), 'tatooine-master');
const REPO = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const site = arg('site', 'http://127.0.0.1:5199');
const light = arg('light', 'morning');
const quality = arg('q', 'ultra');
const date = arg('date', new Date().toISOString().slice(0, 10));
const notesFile = arg('notes', join(SHARED, 'notes', 'parity.md'));
if (!/^http:\/\/(127\.0\.0\.1|localhost)[:/]/.test(site)) throw new Error('local dev server only');

// the site's shot name, and the name its Houdini frame carries in renders/
const SHOTS = {
  walk: 'walk', ground: 'ground', wall: 'wall', over: 'over', far: 'far', horizon: 'horizon',
  aerial_heartland: 'aerial', mos_eisley_street: 'street', canyon_walk: 'walk',
};
const shots = String(arg('shot', 'walk,over,aerial_heartland,mos_eisley_street')).split(',');

function houdiniFrame(name) {
  const key = SHOTS[name] ?? name;
  const dir = join(SHARED, 'renders');
  const found = readdirSync(dir)
    .filter((d) => d.includes(`-${key}-${light}-`) && !/noplaster|nowalls|before/.test(d))
    .flatMap((d) => ['frame.png', 'frame.jpg'].map((f) => join(dir, d, f)))
    .filter((f) => existsSync(f) && statSync(f).size > 30000)
    .sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs);
  return found[0] ?? null;
}

let server = null;
async function up() {
  const ok = () => fetch(site).then((r) => r.ok, () => false);
  if (await ok()) return;
  if (!arg('serve', false)) throw new Error(`nothing answers at ${site}: start vite there, or pass --serve`);
  const port = new URL(site).port || '5199';
  server = spawn(process.execPath, [join(REPO, 'node_modules', 'vite', 'bin', 'vite.js'), '--host', '127.0.0.1', '--port', port, '--strictPort'], { cwd: REPO, stdio: 'ignore' });
  for (let i = 0; i < 60 && !(await ok()); i++) await new Promise((r) => setTimeout(r, 1000));
  if (!(await ok())) throw new Error('vite did not come up');
}

const chrome = () => {
  const root = join(process.env.LOCALAPPDATA ?? '', 'ms-playwright');
  const dir = readdirSync(root).filter((d) => /^chromium-\d+$/.test(d)).sort().pop();
  return join(root, dir, 'chrome-win64', 'chrome.exe');
};

async function open(width, height) {
  const exe = process.env.TAT_CHROME ?? chrome();
  const browser = await chromium.launch({ executablePath: exe, headless: false, args: ['--headless=new', '--enable-unsafe-webgpu', '--enable-features=Vulkan', '--use-angle=d3d11', '--ignore-gpu-blocklist', `--window-size=${width},${height}`] });
  const page = await browser.newPage({ viewport: { width, height } });
  const log = [];
  page.on('console', (m) => log.push(m.text()));
  page.on('pageerror', (e) => log.push(`pageerror: ${e.message}`));
  return { browser, page, log };
}

const summary = [];
try {
  await up();
  for (const shot of shots) {
    const h = houdiniFrame(shot);
    const dir = join(SHARED, 'renders', `${date}-parity-${shot}`);
    mkdirSync(dir, { recursive: true });
    const { browser, page, log } = await open(1920, 1080);
    let ready = false, hook = null;
    try {
      await page.goto(`${site}/#/tatooine?shot=${shot}&q=${quality}&proof`, { waitUntil: 'load' });
      await page.waitForFunction(() => window.__tatooine__?.ready === true, null, { timeout: 240000 }).then(() => { ready = true; }, () => {});
      await page.waitForTimeout(1500);
      hook = await page.evaluate(() => { const t = window.__tatooine__; return t ? { frames: t.frames, gpuMs: t.gpuMs ?? null, fps: t.fps ?? null, texelDensity: t.texelDensity ?? null, backend: t.backend ?? null } : null; });
      await page.screenshot({ path: join(dir, 'site-1920.png') });
    } finally {
      writeFileSync(join(dir, 'console.log'), log.join('\n'));
      await browser.close();
    }
    const row = { shot, ready, houdini: h, hook };
    if (!h) { row.error = `no Houdini frame for "${SHOTS[shot] ?? shot}" in ${light}`; summary.push(row); continue; }
    const r = spawnSync('python', [join(REPO, 'scripts/tatooine/port/parity_metrics.py'), h, join(dir, 'site-1920.png'), dir], { encoding: 'utf8' });
    if (r.status !== 0) { row.error = r.stderr.split('\n').slice(-4).join(' '); summary.push(row); continue; }
    row.metrics = JSON.parse(readFileSync(join(dir, 'metrics.json'), 'utf8'));
    row.dir = dir;
    summary.push(row);
    console.log(shot, ready ? '' : '(page not ready)', r.stdout.trim());
  }

  let perf = null;
  if (!arg('no-perf', false) && summary.some((s) => s.ready)) {
    const { browser, page } = await open(2560, 1440);
    try {
      await page.goto(`${site}/#/tatooine?shot=${shots[0]}&q=${quality}&proof`, { waitUntil: 'load' });
      await page.waitForFunction(() => window.__tatooine__?.ready === true, null, { timeout: 240000 }).catch(() => {});
      await page.waitForTimeout(2000);
      perf = await page.evaluate(() => new Promise((res) => {
        const dt = []; let last = performance.now(); const t0 = last;
        const tick = (n) => { dt.push(n - last); last = n; if (n - t0 < 4000) requestAnimationFrame(tick); else { dt.sort((a, b) => a - b); const t = window.__tatooine__ ?? {}; res({ frames: dt.length, medianMs: dt[dt.length >> 1], p95Ms: dt[Math.floor(dt.length * 0.95)], fps: 1000 / (dt.reduce((s, v) => s + v, 0) / dt.length), gpuMs: t.gpuMs ?? null, backend: t.backend ?? null }); } };
        requestAnimationFrame(tick);
      }));
    } finally { await browser.close(); }
  }

  // notes/parity.md, the biggest gaps first
  const gaps = [];
  for (const s of summary.filter((x) => x.metrics)) {
    const m = s.metrics;
    gaps.push({ shot: s.shot, what: 'structure (SSIM)', h: '1', v: m.ssim.toFixed(3), bad: 1 - m.ssim });
    for (const k of ['R/G', 'R/B', 'saturation', 'meanLuma']) gaps.push({ shot: s.shot, what: k, h: m.houdini[k].toFixed(3), v: m.site[k].toFixed(3), bad: Math.abs(Math.log(m.ratio[k])) });
    gaps.push({ shot: s.shot, what: 'detail (gradient, site / Houdini)', h: m.houdini.gradient.toFixed(4), v: m.site.gradient.toFixed(4), bad: Math.max(0, -Math.log(m.ratio.gradient)) });
    gaps.push({ shot: s.shot, what: 'luminance histogram distance', h: '0', v: m.luminanceHistogramDistance.toFixed(3), bad: m.luminanceHistogramDistance * 4 });
  }
  gaps.sort((a, b) => b.bad - a.bad);
  const md = [
    `# Parity: the site against Houdini (web-port, ${date})`,
    '',
    `Shots at 1920 x 1080, quality ${quality}, light ${light}. Site: \`#/tatooine?shot=<name>&proof\`. Frames: \`renders/${date}-parity-<shot>/{houdini,site,diff}.jpg\`. Target: the site as good as Houdini or better on colour and detail; 60 fps at 2560 x 1440.`,
    '',
    '## Per shot',
    '',
    '| shot | page ready | SSIM | R/G houdini | site | R/B houdini | site | saturation houdini | site | detail ratio | Houdini frame |',
    '| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |',
    ...summary.map((s) => s.metrics
      ? `| ${s.shot} | ${s.ready ? 'yes' : 'NO'} | ${s.metrics.ssim.toFixed(3)} | ${s.metrics.houdini['R/G'].toFixed(2)} | ${s.metrics.site['R/G'].toFixed(2)} | ${s.metrics.houdini['R/B'].toFixed(2)} | ${s.metrics.site['R/B'].toFixed(2)} | ${s.metrics.houdini.saturation.toFixed(2)} | ${s.metrics.site.saturation.toFixed(2)} | ${s.metrics.ratio.gradient.toFixed(2)} | ${s.houdini.replace(SHARED.replaceAll('\\', '/'), '').replace(SHARED, '').replaceAll('\\', '/')} |`
      : `| ${s.shot} | ${s.ready ? 'yes' : 'NO'} | - | - | - | - | - | - | - | - | ${s.error ?? ''} |`),
    '',
    '## Biggest gaps first',
    '',
    '| shot | measure | Houdini | site | badness |',
    '| --- | --- | --- | --- | --- |',
    ...gaps.slice(0, 20).map((g) => `| ${g.shot} | ${g.what} | ${g.h} | ${g.v} | ${g.bad.toFixed(3)} |`),
    '',
    '## Texel density and the page\'s own numbers',
    '',
    ...summary.map((s) => `- ${s.shot}: ${s.hook ? JSON.stringify(s.hook) : 'the page exposed no window.__tatooine__'}`),
    '',
    '## Frame time at 2560 x 1440',
    '',
    perf ? `${perf.fps.toFixed(1)} fps over ${perf.frames} frames, median ${perf.medianMs.toFixed(2)} ms, 95th percentile ${perf.p95Ms.toFixed(2)} ms${perf.gpuMs != null ? `, GPU ${perf.gpuMs} ms` : ''} (backend ${perf.backend ?? 'unknown'}). Budget: 60 fps.` : 'not measured (the page did not come up)',
    '',
  ].join('\n');
  mkdirSync(dirname(notesFile), { recursive: true });
  writeFileSync(notesFile, md);
  console.log('wrote', notesFile);
} finally {
  server?.kill();
}
