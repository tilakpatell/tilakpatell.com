/* global window, document, requestAnimationFrame */
// A desktop proof, run on the owner's desktop by .github/workflows/
// desktop-proof.yml: a lane's branch drawn in a real Chrome on the graphics
// chip (ANGLE on Direct3D 11, WebGPU on), never software. The tools are
// main's (this checkout); the subject is the lane's ref, checked out beside.
//
//   node scripts/desktop/proof-run.mjs --ref <branch> --out <dir> --proof <sheet|frames|script> [--script <name>] [--args "…"]
//     [--serve dev|dist|none] [--routes /a,/b] [--levels ultra,low] [--size 3840x2160] [--seconds 10] [--budget-ms 16.7]
//   node scripts/desktop/proof-run.mjs --subject <checkout> --out <dir>     (a checkout already made; the plan from PROOF_*)
//   import { prove } from './proof-run.mjs'; await prove({ ref, proof, …, out })   (the desktop's worker, the same options)
//
// --ref checks the ref out in a checkout of its own (proof-desk.mjs), so the
// desktop's worker gives a branch and gets a result. Options not given come
// from the PROOF_* environment (the workflow's inputs: proof-plan.mjs).
//
// <out>/ holds result.json, README.md (the numbers), full/ (every picture at
// its own size: the run's artifact) and evidence/ (what a pull request may
// add: the README, result.json and WebPs under 1 MB). Every result records
// the GPU and its driver, the renderer string, the browser's version, the
// size drawn, where each page landed, whether a GL context was lost, the
// VRAM in use (nvidia-smi) and dedicated and shared (Windows' counters, the
// card's and the proof's browser's), the host memory, and `measurement`: a
// start under 8 GB free (the model server holds the rest) is "not a
// performance measurement". A software renderer, a lost context, a blank
// picture, a page that did not load or a script that exited red fails it.
//
// Its manners on a shared machine: it waits until the GPU has PROOF_VRAM_MB
// free (1,024 by default: the local model server holds about 30 of the
// 5090's 32 GB, and Windows pages a browser's textures past the rest, so a
// result says how much was free when it started), one browser
// at a time, the page's heap held to 4 GB, a lane's script killed after
// PROOF_SCRIPT_MINUTES (40), and a script given only a plain environment.

import { execFileSync, spawn } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { WIN_BROWSERS } from '../lib/chromium.mjs';
import { kill, sleep, waitForGpu } from './lib.mjs';
import { checkout, gpuNow, memoryWatch } from './proof-desk.mjs';
import { addressOf, frameStats, gpuArgs, isBlank, isSoftware, measurementOf, shotName, verdict } from './proof-gpu.mjs';
import { inputsFrom, planMarkdown, planOf } from './proof-plan.mjs';
import { nodeResolve, preflight, report } from './proof-preflight.mjs';

const HERE = fileURLToPath(new URL('.', import.meta.url));
const GATE = /Walk the tribute/;
const KEEP_ENV = /^(PATH|PATHEXT|SYSTEMROOT|WINDIR|COMSPEC|TEMP|TMP|USERPROFILE|HOMEDRIVE|HOMEPATH|HOME|APPDATA|LOCALAPPDATA|PROGRAMDATA|PROGRAMFILES|PROGRAMFILES\(X86\)|PROGRAMW6432|COMMONPROGRAMFILES|NUMBER_OF_PROCESSORS|PROCESSOR_ARCHITECTURE|OS|RUNNER_TEMP|CI)$/i;

// Vite, from the subject's own node_modules: `dev` on 5173, `preview` (dist/) on 5174.
async function serve(subject, mode, log) {
  const port = mode === 'dev' ? 5173 : 5174;
  const vite = join(subject, 'node_modules/vite/bin/vite.js');
  const p = spawn(process.execPath, [vite, ...(mode === 'dev' ? [] : ['preview']), '--port', String(port), '--strictPort', '--host', '127.0.0.1'], { cwd: subject, stdio: 'ignore', windowsHide: true });
  const base = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 180; i++) {
    try {
      if ((await fetch(base)).ok) return log(`${mode} server up on ${port}`), { base, stop: () => kill(p.pid) };
    } catch {
      /* not yet */
    }
    await sleep(1000);
  }
  kill(p.pid);
  throw new Error(`vite ${mode} did not come up on ${port} in three minutes`);
}

function build(subject, log) {
  log('building the subject (vite build)');
  execFileSync(process.execPath, [join(subject, 'node_modules/vite/bin/vite.js'), 'build', '--logLevel', 'warn'], { cwd: subject, stdio: 'inherit', windowsHide: true, env: { ...process.env, NODE_OPTIONS: '--max-old-space-size=8192' } });
}

// The renderer a page's WebGL 2 and WebGPU report.
const rendererIn = (page) =>
  page.evaluate(async () => {
    const gl = document.createElement('canvas').getContext('webgl2');
    const ext = gl?.getExtension('WEBGL_debug_renderer_info');
    let webgpu = null;
    try {
      const a = await navigator.gpu?.requestAdapter({ powerPreference: 'high-performance' });
      if (a) webgpu = [a.info?.vendor, a.info?.architecture, a.info?.description].filter(Boolean).join(' ') || 'an adapter';
    } catch {
      /* none */
    }
    return { renderer: gl ? (ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)) : null, webgpu };
  });

// A picture to evidence/: WebP, under 1 MB (docs/health/RULES.md, "Evidence is pictures on the bucket").
async function toEvidence(sharp, png, file) {
  for (const [w, q] of [[1920, 80], [1920, 62], [1280, 70], [960, 70]]) {
    const buf = await sharp(png).resize({ width: w, withoutEnlargement: true }).webp({ quality: q }).toBuffer();
    if (buf.length < 1e6) return writeFileSync(file, buf), buf.length;
  }
  return 0;
}

async function routes(plan, { subject, out, chrome, log }) {
  const req = createRequire(join(subject, 'package.json'));
  const { chromium } = req('playwright-core');
  const sharp = req('sharp');
  build(subject, log);
  const server = await serve(subject, 'preview', log);
  const browser = await chromium.launch({ executablePath: chrome, headless: true, args: gpuArgs([], { angle: process.env.PROOF_ANGLE || 'd3d11', uncapped: plan.proof === 'frames' }) });
  const rows = [];
  const renderers = [];
  try {
    const p0 = await browser.newPage();
    renderers.push({ ...(await rendererIn(p0)), where: 'the probe' });
    await p0.close();
    // (software: stop here, the run is red; PROOF_ANGLE, a plumbing test off the desktop, goes on and is red at the end)
    if (isSoftware(renderers[0].renderer) && !process.env.PROOF_ANGLE) return { browser: browser.version(), rows, renderers };
    for (const route of plan.routes) {
      for (const level of plan.levels) {
        const name = shotName(route, level);
        const row = { route, level, name };
        const ctx = await browser.newContext({ viewport: { width: plan.width, height: plan.height }, deviceScaleFactor: 1 });
        // (as galaxy-check opens a world: past the intro, the worlds' gate and the battle menu, with a ship;
        // and a lost GL context said on the console, where it is counted)
        await ctx.addInitScript((q) => {
          window.localStorage.setItem('tp-intro', '1');
          window.localStorage.setItem('tp-start', '"universe"');
          window.localStorage.setItem('tp-quality', q);
          window.localStorage.setItem('tp-universe-ship', JSON.stringify('xwing'));
          window.localStorage.setItem('tp-galaxy-panel', JSON.stringify('tucked'));
          window.sessionStorage.setItem('tp-galaxy-intro', '1');
          window.localStorage.setItem('tp-worlds', JSON.stringify('load'));
          window.localStorage.setItem('tp-galaxy-mode-ask', JSON.stringify('never'));
          document.addEventListener('webglcontextlost', () => console.error('[proof] webglcontextlost'), true);
        }, level);
        const page = await ctx.newPage();
        const errors = [];
        page.on('pageerror', (e) => errors.push(String(e.message ?? e).slice(0, 300)));
        let lostHere = 0;
        page.on('console', (m) => /\[proof\] webglcontextlost|CONTEXT_LOST_WEBGL/.test(m.text()) && lostHere++);
        page.on('crash', () => lostHere++);
        try {
          const t0 = Date.now();
          await page.goto(addressOf(server.base, route, level), { waitUntil: 'load', timeout: 180000 });
          await page.getByRole('button', { name: GATE }).click({ timeout: 3000 }).catch(() => {});
          const canvas = await page.waitForSelector('canvas', { timeout: 120000, state: 'attached' }).then(() => true, () => false);
          await page.waitForTimeout(Number(process.env.PROOF_SETTLE_MS) || 12000);
          row.loadS = +((Date.now() - t0) / 1000).toFixed(1);
          const r = await rendererIn(page);
          renderers.push({ ...r, where: `${route} ${level}` });
          row.renderer = r.renderer;
          row.landed = await page.evaluate(() => window.location.hash.slice(1).split('?')[0]);
          if (row.landed !== route.split('?')[0]) row.error = `landed on ${row.landed || '/'}, not ${route}`;
          row.drawn = await page.evaluate(() => [...document.querySelectorAll('canvas')].map((c) => [c.width, c.height]).sort((a, b) => b[0] * b[1] - a[0] * a[1])[0] ?? null);
          if (!canvas) row.error ??= 'no canvas: the 3D never started';
          if (plan.proof === 'frames') {
            const deltas = await page.evaluate(
              (ms) =>
                new Promise((done) => {
                  const d = [];
                  let last = performance.now();
                  const end = last + ms;
                  const tick = (t) => {
                    d.push(t - last);
                    last = t;
                    if (t < end) requestAnimationFrame(tick);
                    else done(d.slice(1));
                  };
                  requestAnimationFrame(tick);
                }),
              plan.seconds * 1000,
            );
            row.frameTimes = frameStats(deltas, plan.budgetMs);
            row.heapMb = await page.evaluate(() => (performance.memory ? Math.round(performance.memory.usedJSHeapSize / 2 ** 20) : null));
          }
          const png = await page.screenshot({ type: 'png', timeout: 180000 });
          writeFileSync(join(out, 'full', `${name}.png`), png);
          row.evidenceBytes = await toEvidence(sharp, png, join(out, 'evidence', `${name}.webp`));
          row.blank = isBlank(await sharp(png).stats());
        } catch (e) {
          row.error = String(e.message ?? e).split('\n')[0].slice(0, 300);
        }
        if (errors.length) row.pageErrors = [...new Set(errors)].slice(0, 5);
        row.contextLost = lostHere;
        rows.push(row);
        log(`${row.error ? 'FAIL' : 'ok  '} ${route} ${level}${row.frameTimes ? ` median ${row.frameTimes.median} p95 ${row.frameTimes.p95} p99 ${row.frameTimes.p99} worst ${row.frameTimes.worst} over ${row.frameTimes.overBudget}/${row.frameTimes.frames}` : ''}${row.error ? `: ${row.error}` : ''}`);
        await ctx.close();
      }
    }
  } finally {
    const version = browser.version();
    await browser.close();
    server.stop();
    rows.version = version;
  }
  return { browser: rows.version, rows, renderers };
}

async function script(plan, { subject, out, chrome, log }) {
  const s = plan.script;
  if (!existsSync(join(subject, s.file))) throw new Error(`${s.file} is not on ${plan.ref}`);
  if (s.build || s.serve === 'dist') build(subject, log);
  const server = s.serve === 'none' ? null : await serve(subject, s.serve, log);
  const scriptOut = join(out, 'full');
  const rfile = join(out, 'renderers.jsonl');
  writeFileSync(rfile, '');
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => KEEP_ENV.test(k)));
  Object.assign(env, s.env, { CHROME: chrome, CHROMIUM: chrome, ANGLE: 'd3d11', OUT: scriptOut, PORT: server ? new URL(server.base).port : '5173', ...(server ? { BASE: server.base } : {}), PROOF_CHROME: chrome, PROOF_RENDERERS: rfile, PROOF_SUBJECT: subject, ...(process.env.PROOF_ANGLE ? { PROOF_ANGLE: process.env.PROOF_ANGLE } : {}), NODE_OPTIONS: '--max-old-space-size=4096' });
  const minutes = Number(process.env.PROOF_SCRIPT_MINUTES) || 40;
  log(`running ${s.file} ${s.args.join(' ')} (up to ${minutes} min)`);
  const logFile = join(out, 'evidence', 'script.log');
  const exit = await new Promise((done) => {
    const p = spawn(process.execPath, ['--import', pathToFileURL(join(HERE, 'proof-hook.mjs')).href, join(subject, s.file), ...s.args], { cwd: subject, env, windowsHide: true });
    const chunks = [];
    const keep = (b) => (process.stdout.write(b), chunks.push(b));
    p.stdout.on('data', keep);
    p.stderr.on('data', keep);
    const t = setTimeout(() => (log(`over ${minutes} min: stopped`), kill(p.pid)), minutes * 60000);
    p.on('close', (code) => {
      clearTimeout(t);
      writeFileSync(logFile, Buffer.concat(chunks).toString('utf8').slice(-200000));
      done(code ?? 1);
    });
  });
  server?.stop();
  const events = readFileSync(rfile, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
  const renderers = events.filter((e) => e.kind !== 'lost');
  const lost = events.filter((e) => e.kind === 'lost');
  // the script's pictures, as evidence
  const sharp = createRequire(join(subject, 'package.json'))('sharp');
  const pictures = [];
  const walk = (dir) => (existsSync(dir) ? readdirSync(dir).flatMap((n) => (statSync(join(dir, n)).isDirectory() ? walk(join(dir, n)) : [join(dir, n)])) : []);
  for (const f of walk(scriptOut)) {
    const rel = f.slice(scriptOut.length + 1).replace(/[\\/]/g, '-');
    if (/\.(png|jpe?g|webp)$/i.test(f)) {
      const bytes = await toEvidence(sharp, f, join(out, 'evidence', rel.replace(/\.\w+$/, '.webp')));
      pictures.push({ file: rel, bytes, blank: isBlank(await sharp(f).stats()) });
    } else if (/\.(json|md|csv|txt)$/i.test(f) && statSync(f).size < 1e6) copyFileSync(f, join(out, 'evidence', rel));
  }
  return { browser: renderers[0]?.version ?? null, rows: [], renderers, exit, pictures, lost };
}

export function readme(r) {
  const L = [`# Desktop proof: ${r.plan.proof}${r.plan.script ? ` (${r.plan.script.name})` : ''} on \`${r.plan.ref}\``, '', `${r.pass ? '**Pass.**' : `**Fail:** ${r.why.join('; ')}`}`, '', planMarkdown(r.plan), '', '| | |', '| --- | --- |', `| commit | \`${r.commit ?? '?'}\` |`, `| GPU | ${r.gpu?.name ?? 'unknown'}, driver ${r.gpu?.driver ?? '?'} |`, `| renderer | ${[...new Set(r.renderers.map((x) => x.renderer))].join('; ') || 'none'} |`, `| WebGPU | ${[...new Set(r.renderers.map((x) => x.webgpu).filter(Boolean))].join('; ') || 'not asked'} |`, `| browser | ${r.browser ?? '?'} |`, `| size | ${r.plan.width} × ${r.plan.height} asked |`, `| measurement | ${r.measurement} |`, `| VRAM | ${r.memory.vramStartMb ?? '?'} of ${r.memory.vramTotalMb ?? '?'} MB in use at the start (${r.memory.vramFreeStartMb ?? '?'} MB free), peak ${r.memory.vramPeakMb ?? '?'} MB (+${r.memory.vramAddedMb ?? '?'} MB, the machine’s other jobs included) |`, `| dedicated, shared | the card at most ${r.memory.adapterDedicatedPeakMb ?? '?'} MB dedicated and ${r.memory.adapterSharedPeakMb ?? '?'} MB shared; the proof’s browser ${r.memory.browserDedicatedPeakMb ?? '?'} MB dedicated and ${r.memory.browserSharedPeakMb ?? '?'} MB shared |`, `| context lost | ${r.contextLost} |`, `| host memory | ${r.memory.hostUsedMb} of ${r.memory.hostTotalMb} MB in use at most |`, `| took | ${r.minutes} min, ${r.at} |`, `| run | ${r.run ?? 'by hand'} |`, ''];
  if (r.rows.length) {
    const frames = r.plan.proof === 'frames';
    if (frames && r.measurement !== 'performance') L.push(`**${r.measurement}.**`, '');
    L.push(frames ? `| route | level | drawn | median ms | p95 | p99 | worst | over ${r.plan.budgetMs} ms | fps | load s | |` : '| route | level | drawn | load s | picture | |', frames ? '| --- | --- | --- | --: | --: | --: | --: | --: | --: | --: | --- |' : '| --- | --- | --- | --: | --- | --- |');
    for (const x of r.rows) {
      const drawn = x.drawn ? `${x.drawn[0]}×${x.drawn[1]}` : '';
      const f = x.frameTimes ?? {};
      L.push(frames ? `| ${x.route} | ${x.level} | ${drawn} | ${f.median ?? ''} | ${f.p95 ?? ''} | ${f.p99 ?? ''} | ${f.worst ?? ''} | ${f.overBudget ?? ''} of ${f.frames ?? 0} | ${f.fps ?? ''} | ${x.loadS ?? ''} | ${x.error ?? ''} |` : `| ${x.route} | ${x.level} | ${drawn} | ${x.loadS ?? ''} | ${x.evidenceBytes ? `![${x.name}](${x.name}.webp)` : ''} | ${x.error ?? ''} |`);
    }
  }
  if (r.pictures?.length) L.push('', ...r.pictures.map((p) => `![${p.file}](${p.file.replace(/\.\w+$/, '.webp')})`));
  if (r.plan.script) L.push('', `The script’s output: [script.log](script.log); exit ${r.exit}.`);
  L.push('', 'Full-size pictures: the run’s artifact.', '');
  return L.join('\n');
}

const FLAGS = ['ref', 'proof', 'script', 'routes', 'levels', 'size', 'seconds', 'budget-ms', 'args', 'serve', 'subject', 'out'];
export function flagsOf(argv) {
  const o = {};
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i].replace(/^--/, '');
    if (argv[i].startsWith('--') && FLAGS.includes(k)) o[k.replace('-', '_')] = argv[++i];
  }
  return o;
}

// A proof, start to end → the result (also written to <out>/result.json).
// opts: the plan's inputs (ref, proof, script, routes, levels, size, seconds,
// budget_ms, args, serve), and subject (a checkout already made) or not (the
// ref is checked out), out, log.
export async function prove(opts = {}) {
  const t0 = Date.now();
  const log = opts.log ?? ((s) => console.log(`[proof ${((Date.now() - t0) / 1000).toFixed(0)}s] ${s}`));
  const plan = planOf({ ...inputsFrom(process.env), ...Object.fromEntries(Object.entries(opts).filter(([, v]) => v != null)) });
  const out = resolve(opts.out ?? join(process.env.RUNNER_TEMP ?? '.', 'proof'));
  for (const d of ['full', 'evidence']) mkdirSync(join(out, d), { recursive: true });
  const chrome = process.env.PROOF_CHROME || WIN_BROWSERS.find(existsSync);
  if (!chrome) throw new Error('no Chrome or Edge on this machine (PROOF_CHROME)');
  const subject = opts.subject ? resolve(opts.subject) : checkout(plan.ref, { log });
  // (a script that cannot start on Windows fails here, in seconds, before the build and the GPU's wait)
  if (plan.proof === 'script') {
    const pf = preflight(subject, plan.script.file, { resolveFrom: nodeResolve });
    log(report(pf, subject));
    if (!pf.ok) throw new Error(`preflight: ${pf.problems.filter((p) => p.fatal).map((p) => `${p.file.slice(subject.length + 1)}${p.line ? `:${p.line}` : ''} ${p.problem}`).join('; ')}`);
  }
  const need = Number(process.env.PROOF_VRAM_MB) || 1024;
  if (!(await waitForGpu(need, { minutes: 45, log }))) throw new Error(`the GPU never had ${need} MB free in 45 min: another job holds it`);
  const gpu = gpuNow();
  log(`${gpu ? `${gpu.name}, driver ${gpu.driver}, ${gpu.totalMb - gpu.usedMb} of ${gpu.totalMb} MB free` : 'no nvidia-smi'}; ${chrome}`);
  const watch = memoryWatch();
  let r;
  try {
    r = plan.proof === 'script' ? await script(plan, { subject, out, chrome, log }) : await routes(plan, { subject, out, chrome, log });
  } finally {
    r = { ...(r ?? { rows: [], renderers: [] }), memory: watch.stop() };
  }
  const lost = [...(r.lost ?? []), ...r.rows.filter((x) => x.contextLost).map((x) => ({ where: `${x.route} ${x.level}` }))];
  const blank = [...r.rows.filter((x) => x.blank).map((x) => x.name), ...(r.pictures ?? []).filter((p) => p.blank).map((p) => p.file)];
  const v = verdict({ renderers: r.renderers, rows: r.rows, exit: r.exit ?? 0, draws: plan.proof !== 'script' || plan.script.draws, lost, blank, pictures: plan.proof === 'script' ? (r.pictures ?? []).length : null });
  let commit = null;
  try {
    commit = execFileSync('git', ['-C', subject, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
  } catch {
    /* not a checkout */
  }
  const run = process.env.GITHUB_RUN_ID ? `${process.env.GITHUB_SERVER_URL}/${process.env.GITHUB_REPOSITORY}/actions/runs/${process.env.GITHUB_RUN_ID}` : null;
  const result = { _source: 'scripts/desktop/proof-run.mjs on the owner’s desktop', at: new Date().toISOString(), minutes: +((Date.now() - t0) / 60000).toFixed(1), run, commit, plan, gpu, ...r, contextLost: lost.length, blank, measurement: measurementOf(r.memory.vramFreeStartMb), ...v };
  writeFileSync(join(out, 'result.json'), `${JSON.stringify(result, null, 1)}\n`);
  copyFileSync(join(out, 'result.json'), join(out, 'evidence', 'result.json'));
  const md = readme(result);
  writeFileSync(join(out, 'README.md'), md);
  writeFileSync(join(out, 'evidence', 'README.md'), md);
  if (process.env.GITHUB_STEP_SUMMARY) writeFileSync(process.env.GITHUB_STEP_SUMMARY, `${md}\n`, { flag: 'a' });
  log(v.pass ? 'pass' : `FAIL: ${v.why.join('; ')}`);
  return result;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  prove(flagsOf(process.argv.slice(2))).then(
    (r) => process.exit(r.pass ? 0 : 1),
    (e) => {
      console.error(`proof failed: ${e.message}`);
      if (process.env.GITHUB_STEP_SUMMARY) writeFileSync(process.env.GITHUB_STEP_SUMMARY, `**The proof did not run:** ${e.message}\n`, { flag: 'a' });
      process.exit(1);
    },
  );
}
