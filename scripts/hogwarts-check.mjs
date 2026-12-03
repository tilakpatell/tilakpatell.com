/* global window */
// Hogwarts, stood at its fixed poses and measured (the design’s §4.14 and
// §6, docs/superpowers/specs/2026-10-21-hogwarts-world-design.md): the
// arrival’s station and its boats on the lake, the lawn by day and by
// night, the pitch in a match, Hogsmeade’s street, the Great Hall and the
// Grand Staircase, then the lawn again once the rooms are left (what they
// left behind on the graphics chip). On each tier asked for, at each pose:
// the frame’s draws and triangles (every GL call of the frame: the shadow
// passes, the lake’s mirror and the chain’s own among them), programs and
// textures live (and the programs three itself still holds), the frame times’ spread, the hitches over 50 ms, shaders
// linked while standing there, three’s mid-frame compiles as the frame
// guard counts them, the main thread’s share of a frame, and a picture.
//
//   node scripts/hogwarts-check.mjs [pose ...]        (every pose with none named)
//   node scripts/hogwarts-check.mjs --list
//
// TIERS (default high,low), VIEW (1440x900, the design’s), SECS a pose is
// stood at (default 8), SETTLE seconds before it is measured (default 6),
// OUT where the numbers go (docs/superpowers/evidence/hogwarts: check.json
// and check.md, the table the README quotes), SHOTS where the pictures go
// (lab/hogwarts, which git ignores: the pictures are remade, not kept),
// LABEL a word for the run in both (“before”, “after”), BARE=1 for a second
// picture of each pose with the HUD put away, SKIP a list of the
// grounds’ parts to leave out (?skip=, world/grounds.js: what one costs is
// two runs’ difference), PACE=1 to let the pace soften the picture as it
// would for a visitor (held by default, so a pose is the same pixels every
// run). With BASE unset it starts its own Vite (the development hook, __HOGWARTS__,
// is development’s only); CHROME is the Chromium to drive.
//
// It fails (exit 1) on a page error, a console error beyond the known
// noise, or a number over the design’s table: 400 draws and 1,400,000
// triangles outside on high (220 and 450,000 on low), 300 and 800,000 in
// a room; when a first visit to the boats fetched over 10 MB or every pose
// walked over 48 (the world’s models, textures and sound: not the page’s
// source, which is the build’s); or when the lawn after two more visits to the Great Hall
// (lawnTwice) holds over 12 % more programs, textures or geometries than
// the lawn before them (lawnAfter). The container draws in software, so its frame times are for
// comparing one run with the next, never for a claim about a real chip.
import { chromium } from 'playwright-core';
import { mkdirSync, writeFileSync } from 'node:fs';
import { summarise } from './lib/perf-stats.mjs';
import { recorder } from './lib/perf-recorder.mjs';
import { findChromium, launchArgs, angleFor } from './lib/chromium.mjs';
import { BUDGET, POSES, downloadOf, downloadTable, leftBehind, overBudget, rowOf, tableOf } from './lib/hogwarts-poses.mjs';

const argv = process.argv.slice(2);
if (argv.includes('--list')) {
  console.log(POSES.map((p) => p.id).join('\n'));
  process.exit(0);
}
const picked = argv.filter((a) => !a.startsWith('--'));
for (const n of picked) if (!POSES.some((p) => p.id === n)) throw new Error(`no pose ${n} (--list)`);
const poses = POSES.filter((p) => !picked.length || picked.includes(p.id));
const tiers = (process.env.TIERS ?? 'high,low').split(',').filter(Boolean);
const [vw, vh] = (process.env.VIEW ?? '1440x900').split('x').map(Number);
const secs = Number(process.env.SECS ?? 8);
const settle = Number(process.env.SETTLE ?? 6);
const out = process.env.OUT ?? 'docs/superpowers/evidence/hogwarts';
const shots = process.env.SHOTS ?? 'lab/hogwarts';
const label = process.env.LABEL ?? 'check';
const bare = Boolean(process.env.BARE);
// (PACE=1 lets lib/three/pace lower the picture as it would for a visitor)
const pace = Boolean(process.env.PACE);
const extra = [process.env.SKIP && `skip=${process.env.SKIP}`].filter(Boolean);
// (the console’s known noise: what every world on the node renderer says in a headless browser)
const NOISE = [/WebGPU is not available/, /Vertex attribute "uv" not found/, /Failed to load resource/, /GPU stall due to ReadPixels/, /AudioContext/, /\[vite\]/, /Download the React DevTools/, /frameGuard/];

const sum = (m) => [...m.values()].reduce((a, b) => a + b, 0);
let server = null;
let base = process.env.BASE;
if (!base) {
  const { createServer } = await import('vite');
  // (PORT: its own Vite’s, so two runs can stand side by side)
  const port = Number(process.env.PORT ?? 5295);
  server = await createServer({ server: { host: '127.0.0.1', port, strictPort: true, hmr: false, watch: null }, logLevel: 'error' });
  await server.listen();
  base = `http://127.0.0.1:${port}`;
}
const chrome = findChromium();
if (!chrome) throw new Error('no Chromium (set CHROME=/path/to/chrome)');
const browser = await chromium.launch({ executablePath: chrome, args: launchArgs({ angle: angleFor(), uncapped: true }) });
mkdirSync(out, { recursive: true });
mkdirSync(shots, { recursive: true });

const wait = (page, ms) => page.waitForTimeout(ms);
const up = (page) => page.waitForFunction(() => window.__HOGWARTS__ && window.__RUNTIME__?.status === 'on', null, { timeout: 600000 });
// (what the page’s own renderer says of its last frame and of what it holds)
const held = (page) =>
  page.evaluate(() => {
    const H = window.__HOGWARTS__;
    const i = H.renderer?.info ?? {};
    const s = H.state();
    const heap = window.performance.memory?.usedJSHeapSize;
    return { at: s.at, room: s.room, hour: Math.round(s.hour * 100) / 100, geometries: i.memory?.geometries ?? null, textures: i.memory?.textures ?? null, programs: i.memory?.programs ?? null, heapMB: heap ? Math.round(heap / 1048576) : null, ratio: window.__RUNTIME__?.gfx?.ratio ?? null, level: window.__RUNTIME__?.quality?.level ?? null, backend: window.__RUNTIME__?.gfx?.backend ?? null };
  });

const report = { view: { vw, vh }, label, secs, extra, runs: [], downloads: [] };
// (what the world fetched: everything but the page’s own source, which a development server
// hands over a module at a time and unminified; the build’s chunks are the build’s to weigh)
const SOURCE = /^\/(src|node_modules|@vite|@id|@fs|@react-refresh)\b|\.(jsx?|mjs|css|html)(\?|$)|^\/$/;
const failures = [];
try {
  for (const tier of tiers) {
    const fetched = new Map(); // url → bytes, over both visits
    let boot = null;
    // (two visits a tier: a first one, which is the arrival, and one already sorted, which is the grounds)
    for (const visit of ['first', 'sorted']) {
      const stood = poses.filter((p) => p.visit === visit);
      if (!stood.length) continue;
      const ctx = await browser.newContext({ viewport: { width: vw, height: vh }, deviceScaleFactor: 1 });
      ctx.setDefaultNavigationTimeout(240000);
      await ctx.addInitScript(
        ([q, sorted]) => {
          const set = (k, v) => window.localStorage.setItem(k, v);
          set('tp-intro', '1');
          set('tp-3d', 'on');
          set('tp-sound', 'off');
          set('tp-tour', 'skipped');
          set('tp-worlds', JSON.stringify('load'));
          set('tp-software', JSON.stringify('on'));
          set('tp-quality', JSON.stringify(q));
          if (sorted && !window.localStorage.getItem('tp-hogwarts')) set('tp-hogwarts', JSON.stringify({ v: 1, data: { arrived: 1, house: 'gryffindor', sorted: 1 } }));
          window.__tpNoShaderChecks = true;
        },
        [tier, visit === 'sorted'],
      );
      await ctx.addInitScript(recorder);
      const page = await ctx.newPage();
      const errors = [];
      page.on('pageerror', (e) => errors.push(`page: ${String(e).slice(0, 200)}`));
      const mine = new Map();
      page.on('response', (r) => {
        const u = new URL(r.url());
        if (u.protocol === 'blob:' || u.origin !== new URL(base).origin || SOURCE.test(u.pathname) || r.status() >= 300) return;
        const said = Number(r.headers()['content-length']);
        const keep = (n) => {
          mine.set(u.pathname, n);
          fetched.set(u.pathname, n);
        };
        if (said > 0) keep(said);
        else r.body().then((b) => keep(b.length)).catch(() => {});
      });
      page.on('console', (m) => {
        if (m.type() !== 'error') return;
        const t = m.text();
        if (!NOISE.some((re) => re.test(t))) errors.push(`console: ${t.slice(0, 200)}`);
      });
      const t0 = Date.now();
      // (the world's own address is the hash's: ?at= and ?skip= are read there, HogwartsWorld.jsx)
      const q = [`at=${visit === 'first' ? 'station' : 'lawn'}`, ...extra].join('&');
      await page.goto(`${base}/?quality=${tier}#/hogwarts?${q}`, { waitUntil: 'domcontentloaded' });
      await up(page);
      // (the pace held: a software renderer would have it soften every pose, and a pose is
      // measured at the tier's own sharpness, the same pixels from one run to the next)
      if (!pace)
        await page.evaluate(() => {
          const rt = window.__RUNTIME__;
          // (back to the tier’s first step, whatever the boot’s slow frames took it to, and kept there)
          rt?.quality?.reset?.();
          rt?.quality?.hold?.(36e5);
          rt?.gfx?.setRatio?.(rt.quality.ratioUnder(rt.current?.module?.ratio));
          // (and the world told: what it let go of under the boot’s steps comes back)
          rt?.current?.world?.lowerQuality?.(0);
        });
      const readyS = Math.round((Date.now() - t0) / 100) / 10;
      for (const pose of stood) {
        let failed = null;
        try {
          await page.evaluate(pose.go, null);
          if (pose.until) await page.waitForFunction(pose.until, null, { timeout: 240000 });
          await wait(page, settle * 1000);
          if (pose.hold) await page.evaluate(pose.hold);
          await wait(page, 1500);
        } catch (err) {
          failed = String(err).split('\n')[0].slice(0, 200);
        }
        const a = await page.evaluate(() => window.performance.now());
        await wait(page, secs * 1000);
        const b = await page.evaluate(() => window.performance.now());
        const data = await page.evaluate(() => window.__probe.take());
        const row = summarise({ ...data, marks: [[pose.id, a], ['end', b]] })[0] ?? null;
        const now = await held(page).catch(() => null);
        const file = `${shots}/${label}-${tier}-${pose.id}.png`;
        await page.screenshot({ path: file, timeout: 180000 }).catch(() => {});
        // (BARE=1: a second picture of the world alone, the HUD and the site’s bar put away, for judging the drawing)
        if (bare) {
          const style = await page.addStyleTag({ content: 'header, nav, .hud, .hw-hud, [class*="hud"], .guide-fab, .tier-chip { visibility: hidden !important; }' });
          await wait(page, 300);
          await page.screenshot({ path: `${shots}/${label}-${tier}-${pose.id}-bare.png`, timeout: 180000 }).catch(() => {});
          await style.evaluate((el) => el.remove());
        }
        const slips = await page.evaluate(() => window.__tpGuardSlips ?? 0).catch(() => 0);
        const run = rowOf({ tier, pose, row, held: now, readyS: pose === stood[0] ? readyS : null, slips, failed, errors: errors.splice(0) });
        report.runs.push(run);
        const over = overBudget(run);
        for (const o of over) failures.push(`${tier} ${pose.id}: ${o}`);
        for (const e of run.errors) failures.push(`${tier} ${pose.id}: ${e}`);
        if (failed) failures.push(`${tier} ${pose.id}: ${failed}`);
        console.log(`${tier.padEnd(5)} ${pose.id.padEnd(11)} draws ${String(run.draws).padStart(4)}  tris ${String(run.ktris).padStart(5)}k  progs ${String(run.progs).padStart(3)}  held ${String(run.kept).padStart(3)}  tex ${String(run.textures).padStart(4)}  p50 ${String(run.p50).padStart(6)} ms  max ${String(run.max).padStart(6)}  >50 ${String(run.over50).padStart(3)}  links ${run.links}  mid ${run.mid}  main ${run.main} ms  ratio ${run.ratio} L${run.level}${failed ? `  (${failed})` : ''}`);
      }
      // (the boot slice: a first visit, from the address to the boats on the lake)
      if (visit === 'first' && stood.some((p) => p.id === 'boats')) {
        boot = sum(mine);
        // (and what it was, heaviest first, for whoever has to bring it down)
        report.boot = { ...(report.boot ?? {}), [tier]: [...mine.entries()].sort((a, b) => b[1] - a[1]).map(([url, bytes]) => ({ url, kb: Math.round(bytes / 1024) })) };
      }
      await ctx.close();
    }
    const d = downloadOf({ tier, boot, walked: poses.length === POSES.length ? sum(fetched) : null });
    report.downloads.push(d);
    failures.push(...d.over);
    console.log(`${tier.padEnd(5)} fetched: the boot slice ${d.bootMB ?? '–'} MB, every pose walked ${d.walkedMB ?? '–'} MB`);
  }
} finally {
  // (what two more visits to the Great Hall left on the graphics chip, against the design’s 12 %)
  failures.push(...leftBehind(report.runs));
  report.failures = failures;
  report.budget = BUDGET;
  writeFileSync(`${out}/${label}.json`, `${JSON.stringify(report, null, 1)}\n`);
  writeFileSync(`${out}/${label}.md`, `${tableOf(report.runs)}\n\n${downloadTable(report.downloads)}\n`);
  console.log(`\n${tableOf(report.runs)}`);
  await browser.close();
  await server?.close();
}
if (failures.length) {
  console.log(`\n${failures.length} over or broken:\n${failures.map((f) => `  ${f}`).join('\n')}`);
  process.exit(1);
}
