/* global window, document, requestAnimationFrame */
// The parity check: the site's frame of a Houdini shot camera beside Houdini's frame of the same camera, measured.
//
//   node scripts/tatooine/port/parity.mjs [--shot canyon_walk,far,...] [--light morning] [--q ultra]
//        [--site http://127.0.0.1:5199] [--serve] [--date 2026-12-18] [--no-perf] [--notes <file>]
//        [--houdini canyon_walk=C:/x/frame.png,far=...] [--list]
//
// For each shot: finds the newest Houdini frame of the same camera in the shared folder's renders/
// (renders/<date>-[full-]<houdini name>[-<light>]-*/frame.png at the asked light, a frame of the whole world before a
// part's test frame, never one in BROKEN; --houdini names one by hand),
// opens `<site>/#/tatooine?shot=<name>&q=<q>&pin=<that light>&proof` at 1920 x 1080 in headless Chromium with WebGPU
// (one browser at a time: the card is shared with Karma), waits for window.__tatooine__.ready, takes the screenshot,
// runs parity_metrics.py (SSIM, R/G, R/B, saturation, luminance histogram, detail; sky and land apart where Houdini left
// a depth.npy) and writes renders/<date>-parity-<shot>/{houdini,site,diff}.jpg and metrics.json. Then, once, the frame
// time at 2560 x 1440 from requestAnimationFrame and the page's own gpuMs (site-light). Finally notes/parity.md in the
// shared folder, the biggest gaps first, each with the lane that owns it; the hand-written reading below the
// `<!-- reading -->` line is kept. --list only prints which Houdini frame each shot would be measured against.
//
// --serve starts `vite` on the site's port from this checkout and stops it at the end (local only).
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i < 0 ? d : (process.argv[i + 1]?.startsWith('--') || process.argv[i + 1] === undefined ? true : process.argv[i + 1]); };
const SHARED = process.env.TAT_SHARED ?? join(homedir(), 'tatooine-master');
const RENDERS = join(SHARED, 'renders');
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
  aerial_heartland: 'aerial_heartland', mos_eisley_street: 'street', canyon_walk: 'walk', canyon_ground: 'ground',
};
// the Houdini light, as the page's pin
const PIN = { morning: 'low', noon: 'noon', sunset: 'sunset' };
const shots = String(arg('shot', 'canyon_walk,mos_eisley_street,aerial_heartland,far,canyon_ground,orbit_canon')).split(',');
const byHand = Object.fromEntries(String(arg('houdini', '')).split(',').filter((s) => s.includes('=')).map((s) => [s.slice(0, s.indexOf('=')), s.slice(s.indexOf('=') + 1)]));

const slash = (p) => p.replaceAll('\\', '/');
const rel = (p) => slash(relative(SHARED, p));

function folderLight(dir) {
  const named = /(?:^|-)(morning|noon|sunset)(?:-|$)/.exec(dir.split(/[\\/]/).pop());
  if (named) return named[1];
  try { return JSON.parse(readFileSync(join(dir, 'settings.json'), 'utf8')).light ?? 'morning'; } catch { return 'morning'; }
}

function frameIn(dir) {
  for (const f of ['frame.png', 'frame.jpg']) {
    const p = join(dir, f);
    if (existsSync(p) && statSync(p).size > 4000) return p;
  }
  return null;
}

// frames judged unusable by eye (web-port), never measured against
const BROKEN = {
  '2026-12-17-walk-morning-surfaces2-v002': 'the camera is under the land: the frame is upside down',
  '2026-12-17-full-aerial_heartland-gate': 'a flat-shaded slab under an orange band: the render itself is broken',
};

// how current a frame is: on today's sky (sky/current.json) first, then a frame of the whole world (its settings.json
// lists the land, the sky and the town)
const SKY = (() => { try { return JSON.parse(readFileSync(join(SHARED, 'sky', 'current.json'), 'utf8')).version; } catch { return null; } })();
function rank(dir) {
  try {
    const parts = JSON.parse(readFileSync(join(dir, 'settings.json'), 'utf8')).parts ?? [];
    const names = new Set(parts.map((p) => p.part));
    const sky = parts.find((p) => p.part === 'sky')?.version;
    return (sky === SKY ? 2 : 0) + (['land', 'sky', 'town'].every((p) => names.has(p)) ? 1 : 0);
  } catch { return 0; }
}

// the newest frame of the camera at the light, a whole-world frame before a part's test frame
// tat-planet's orbit frames (render_orbit.py): renders/<date>-planet-orbit*/<shot>-<width>.png, the widest of the newest
function orbitFrame(name) {
  const shot = name.slice('orbit_'.length);
  return readdirSync(RENDERS)
    .filter((d) => /-planet-orbit/.test(d))
    .flatMap((d) => [3840, 1920, 960].map((w) => ({ dir: join(RENDERS, d), file: join(RENDERS, d, `${shot}-${w}.png`), w })))
    .filter((c) => existsSync(c.file))
    .sort((a, b) => (statSync(b.file).mtimeMs - statSync(a.file).mtimeMs) || (b.w - a.w))
    .map((c) => ({ dir: c.dir, file: c.file, light: 'orbit' }))[0] ?? null;
}

function houdiniFrame(name) {
  if (byHand[name]) return { file: byHand[name], dir: dirname(byHand[name]), light: name.startsWith('orbit_') ? 'orbit' : folderLight(dirname(byHand[name])) };
  if (name.startsWith('orbit_')) return orbitFrame(name);
  const key = SHOTS[name] ?? name;
  const match = new RegExp(`^\\d{4}-\\d\\d-\\d\\d-(full-)?${key}(-|$)`);
  return readdirSync(RENDERS)
    .filter((d) => match.test(d) && !BROKEN[d] && !/noplaster|nowalls|before|physics|people|lookdev|site-|parity/.test(d))
    .map((d) => join(RENDERS, d))
    .map((dir) => ({ dir, file: frameIn(dir), light: folderLight(dir), rank: rank(dir) }))
    .filter((c) => c.file && c.light === light)
    .sort((a, b) => (b.rank - a.rank) || (statSync(b.file).mtimeMs - statSync(a.file).mtimeMs))[0] ?? null;
}

if (arg('list', false)) {
  for (const shot of shots) {
    const h = houdiniFrame(shot);
    console.log(h ? `${shot} -> ${slash(relative(RENDERS, h.file))} (light ${h.light})` : `${shot} -> none`);
  }
  process.exit(0);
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

// an orbit shot keeps its own suns (the camera's `suns`): no pin
const address = (shot, l) => `${site}/#/tatooine?shot=${shot}&q=${quality}${l === 'orbit' ? '' : `&pin=${PIN[l] ?? PIN.morning}`}&proof`;

const summary = [];
try {
  await up();
  for (const shot of shots) {
    const h = houdiniFrame(shot);
    const l = h?.light ?? light;
    if (!h) { summary.push({ shot, ready: false, light: l, houdini: null, hook: null, error: `no valid Houdini frame for "${SHOTS[shot] ?? shot}" in ${light}: not shot` }); continue; }
    const dir = join(RENDERS, `${date}-parity-${shot}`);
    mkdirSync(dir, { recursive: true });
    const { browser, page, log } = await open(1920, 1080);
    let ready = false, hook = null;
    try {
      await page.goto(address(shot, l), { waitUntil: 'load' });
      await page.waitForFunction(() => window.__tatooine__?.ready === true, null, { timeout: 240000 }).then(() => { ready = true; }, () => {});
      await page.waitForTimeout(1500);
      hook = await page.evaluate(() => { const t = window.__tatooine__; return t ? { frames: t.frames, gpuMs: t.gpuMs ?? null, fps: t.fps ?? null, texelDensity: t.texelDensity ?? null, backend: t.backend ?? null } : null; });
      // the frame alone: the page's buttons and credits are not Houdini's and would count as gaps
      await page.evaluate(() => { for (const el of document.querySelectorAll('body *')) if (el.tagName !== 'CANVAS' && !el.querySelector('canvas')) el.style.visibility = 'hidden'; });
      await page.waitForTimeout(200);
      await page.screenshot({ path: join(dir, 'site-1920.png') });
    } finally {
      writeFileSync(join(dir, 'console.log'), log.join('\n'));
      await browser.close();
    }
    const row = { shot, ready, light: l, houdini: h?.file ?? null, hook };
    if (!h) { row.error = `no Houdini frame for "${SHOTS[shot] ?? shot}" in ${light}`; summary.push(row); continue; }
    const depth = join(h.dir, 'depth.npy');
    const r = spawnSync('python', [join(REPO, 'scripts/tatooine/port/parity_metrics.py'), h.file, join(dir, 'site-1920.png'), dir, ...(existsSync(depth) ? ['--depth', depth] : [])], { encoding: 'utf8' });
    if (r.status !== 0) { row.error = r.stderr.split('\n').slice(-4).join(' '); summary.push(row); continue; }
    row.metrics = JSON.parse(readFileSync(join(dir, 'metrics.json'), 'utf8'));
    row.dir = dir;
    summary.push(row);
    console.log(shot, ready ? '' : '(page not ready)', r.stdout.trim());
  }

  let perf = null;
  const first = summary.find((s) => s.ready);
  if (!arg('no-perf', false) && first) {
    const { browser, page } = await open(2560, 1440);
    try {
      await page.goto(address(first.shot, first.light), { waitUntil: 'load' });
      await page.waitForFunction(() => window.__tatooine__?.ready === true, null, { timeout: 240000 }).catch(() => {});
      await page.waitForTimeout(2000);
      perf = await page.evaluate(() => new Promise((res) => {
        const dt = [], gpu = []; let last = performance.now(); const t0 = last;
        const sample = setInterval(() => { const g = window.__tatooine__?.gpuMs; if (Number.isFinite(g)) gpu.push(g); }, 250);
        const tick = (n) => {
          dt.push(n - last); last = n;
          if (n - t0 < 4000) { requestAnimationFrame(tick); return; }
          clearInterval(sample);
          dt.sort((a, b) => a - b); gpu.sort((a, b) => a - b);
          res({ frames: dt.length, medianMs: dt[dt.length >> 1], p95Ms: dt[Math.floor(dt.length * 0.95)], fps: 1000 / (dt.reduce((s, v) => s + v, 0) / dt.length), gpuMs: gpu.length ? gpu[gpu.length >> 1] : null, backend: window.__tatooine__?.backend ?? null });
        };
        requestAnimationFrame(tick);
      }));
      perf.shot = first.shot;
    } finally { await browser.close(); }
  }

  // notes/parity.md, the biggest gaps first
  const f2 = (v) => v.toFixed(2);
  const hs = (m, k, f = f2) => `${f(m.houdini[k])} / ${f(m.site[k])}`;
  const bad = (h, s) => Math.abs(Math.log(Math.max(s, 1e-6) / Math.max(h, 1e-6)));
  const near = ['canyon_walk', 'canyon_ground', 'mos_eisley_street', 'walk', 'ground'];
  const gaps = [];
  for (const s of summary.filter((x) => x.metrics)) {
    const m = s.metrics;
    const gap = (what, h, v, badness, owner) => gaps.push({ shot: s.shot, what, h, v, bad: badness, owner });
    gap('structure (SSIM)', '1', m.ssim.toFixed(3), 1 - m.ssim, s.shot === 'mos_eisley_street' ? 'site-models' : 'site-terrain');
    gap('mean luma (whole frame)', f2(m.houdini.meanLuma), f2(m.site.meanLuma), bad(m.houdini.meanLuma, m.site.meanLuma), 'site-light');
    gap('luminance histogram distance', '0', m.luminanceHistogramDistance.toFixed(3), m.luminanceHistogramDistance * 4, 'site-light');
    if (m.regions) {
      for (const [region, r] of Object.entries(m.regions)) {
        const owner = region === 'sky' ? 'site-light' : ['far', 'aerial_heartland'].includes(s.shot) ? 'site-light (air) / site-materials' : 'site-materials';
        for (const k of ['R/G', 'R/B', 'saturation', 'meanLuma']) gap(`${region} ${k}`, f2(r.houdini[k]), f2(r.site[k]), bad(r.houdini[k], r.site[k]), owner);
      }
    } else {
      for (const k of ['R/G', 'R/B', 'saturation']) gap(k, f2(m.houdini[k]), f2(m.site[k]), bad(m.houdini[k], m.site[k]), 'site-light / site-materials');
    }
    gap('detail (gradient)', m.houdini.gradient.toFixed(4), m.site.gradient.toFixed(4), Math.max(0, -Math.log(Math.max(m.ratio.gradient, 1e-6))), near.includes(s.shot) ? 'site-materials' : 'site-terrain');
  }
  gaps.sort((a, b) => b.bad - a.bad);

  const reading = existsSync(notesFile) ? readFileSync(notesFile, 'utf8') : '';
  const at = reading.indexOf('<!-- reading -->');
  const tail = at >= 0 ? reading.slice(at) : '<!-- reading -->\n## Reading (web-port, by eye)\n\n(none yet)\n';
  const withRegions = summary.filter((s) => s.metrics?.regions);
  const md = [
    `# Parity: the site against Houdini (web-port, ${date})`,
    '',
    `Shots at 1920 x 1080, quality ${quality}, each at its Houdini frame's light (pin morning = low). Site: \`#/tatooine?shot=<name>&pin=<light>&proof\`. Frames: \`renders/${date}-parity-<shot>/{houdini,site,diff}.jpg\`. Compared at the smaller of the two sizes. H / S = Houdini / site. Target: the site as good as Houdini or better on colour and detail; 60 fps at 2560 x 1440.`,
    '',
    '## Per shot',
    '',
    '| shot | page ready | Houdini frame | compared at | SSIM | mean luma H / S | luma p5 / p50 / p95 H | same S | R/G H / S | R/B H / S | saturation H / S | detail ratio | Laplacian ratio |',
    '| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |',
    ...summary.map((s) => {
      const m = s.metrics;
      if (!m) return `| ${s.shot} | ${s.ready ? 'yes' : 'NO'} | ${s.houdini ? rel(s.houdini) : '-'} | - | - | - | - | - | - | - | - | - | ${s.error ?? ''} |`;
      const p = (x) => `${f2(x.p5Luma)} / ${f2(x.p50Luma)} / ${f2(x.p95Luma)}`;
      return `| ${s.shot} | ${s.ready ? 'yes' : 'NO'} | ${rel(s.houdini)} | ${m.size.join(' x ')} | ${m.ssim.toFixed(3)} | ${hs(m, 'meanLuma')} | ${p(m.houdini)} | ${p(m.site)} | ${hs(m, 'R/G')} | ${hs(m, 'R/B')} | ${hs(m, 'saturation')} | ${f2(m.ratio.gradient)} | ${f2(m.ratio.laplacianVar)} |`;
    }),
    '',
    '## Sky and land',
    '',
    ...(withRegions.length ? [
      '| shot | region | fraction | R/G H / S | R/B H / S | saturation H / S | mean luma H / S |',
      '| --- | --- | --- | --- | --- | --- | --- |',
      ...withRegions.flatMap((s) => Object.entries(s.metrics.regions).map(([region, r]) => `| ${s.shot} | ${region} | ${f2(r.fraction)} | ${hs(r, 'R/G')} | ${hs(r, 'R/B')} | ${hs(r, 'saturation')} | ${hs(r, 'meanLuma')} |`)),
    ] : ['No shot had both sky and land in Houdini\'s depth.']),
    '',
    '## Biggest gaps first',
    '',
    '| shot | measure | Houdini | site | badness | owner |',
    '| --- | --- | --- | --- | --- | --- |',
    ...gaps.slice(0, 25).map((g) => `| ${g.shot} | ${g.what} | ${g.h} | ${g.v} | ${g.bad.toFixed(3)} | ${g.owner} |`),
    '',
    '## The page\'s own numbers',
    '',
    ...summary.map((s) => `- ${s.shot}: ${s.hook ? JSON.stringify(s.hook) : 'the page exposed no window.__tatooine__'}`),
    '',
    '## Frame time at 2560 x 1440',
    '',
    perf ? `${perf.shot}: ${perf.fps.toFixed(1)} fps over ${perf.frames} frames, median ${perf.medianMs.toFixed(2)} ms, 95th percentile ${perf.p95Ms.toFixed(2)} ms, GPU ${perf.gpuMs != null ? `${perf.gpuMs.toFixed(2)} ms (median of the page's gpuMs)` : 'not reported'} (backend ${perf.backend ?? 'unknown'}). Budget: 60 fps.` : 'not measured (the page did not come up)',
    '',
    tail,
  ].join('\n');
  mkdirSync(dirname(notesFile), { recursive: true });
  writeFileSync(notesFile, md);
  console.log('wrote', notesFile);
} finally {
  server?.kill();
}
