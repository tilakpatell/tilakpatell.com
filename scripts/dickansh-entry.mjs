/* global window, document, requestAnimationFrame, WebGL2RenderingContext, MutationObserver */
// The hero's entry measured whole, from the press that starts it (H at the
// gate, a real key, so the page has its gesture) to the party's first second:
// every frame's gap, the long tasks and what ran in each (a CPU profile), and
// what the chip was asked for frame by frame: shaders compiled and linked,
// pictures and buffers sent, React's commits, and the iframes made. Software
// GL (SwiftShader) gives counts and the script's share, not a chip's frame
// time, so the rows to carry over are the counts: compiles and uploads after
// the entry starts, stalls over 50 ms, commits a frame.
//
//   node scripts/dickansh-entry.mjs [--tiers low,mid] [--reel 3] [--out <dir>] [--shots <dir>]
//
// --reel: seconds the birthday clip is left before "On to the carpet" is
// pressed where the clip holds the entry (in the container YouTube refuses the
// clip's video, so it would otherwise wait out its stall); the corner player
// holds nothing. --shots: a picture at each phase.
// It seals a made-up museum as scripts/dickansh-cost.mjs does and puts
// src/components/dickansh/sealed.json back however it ends; with BASE unset it
// starts its own Vite (on 5199). --out gets entry.json and entry.md.

import { chromium } from 'playwright-core';
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { findChromium, launchArgs } from './lib/chromium.mjs';
import { busiest, under, within } from './lib/smooth.mjs';
import { phaseRows } from './lib/entry.mjs';

const args = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : fallback;
};
const tiers = opt('tiers', 'low,mid').split(',');
const out = opt('out', 'docs/superpowers/evidence/dickansh');
const shots = opt('shots', null);
const REEL = Number(opt('reel', '3'));
const PORT = 5199;
let base = process.env.BASE;

const SEALED = 'src/components/dickansh/sealed.json';
const PROPS = 'glasses snacks reel speech cereal laptop shoe clapper briefcase bag heart tv question'.split(' ');
const PASS = 'test pass';
const museum = () => {
  const wings = ['Early days', 'The films', 'The friends'];
  const exhibits = PROPS.map((prop, i) => ({ id: `ex${i}`, wing: wings[i % 3], title: `Exhibit ${i + 1}, the ${prop}`, blurb: `A made-up plaque for the ${prop}.`, items: ['The first thing', 'The second thing'], prop }));
  return { museum: 'The Measuring Museum', motto: 'Counted, not guessed', exhibits, doc: { title: 'The list', lines: exhibits.map((e, i) => ({ t: `${i + 1}. ${e.title}`, x: i })) }, tribute: { title: 'For a friend', lines: ['A line'], from: 'The measure' } };
};
const original = readFileSync(SEALED);
const restore = () => writeFileSync(SEALED, original);
process.on('exit', restore);
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => process.exit(130));
const plain = join(tmpdir(), `dickansh-entry-${process.pid}.json`);
writeFileSync(plain, JSON.stringify(museum()));
if (spawnSync(process.execPath, ['scripts/dickansh-seal.mjs', plain, PASS], { stdio: 'inherit' }).status !== 0) throw new Error('the test museum would not seal');

let vite = null;
if (!base) {
  base = `http://localhost:${PORT}`;
  vite = spawn('npx', ['vite', '--port', String(PORT), '--strictPort'], { stdio: 'ignore', detached: true });
  process.on('exit', () => vite && process.kill(-vite.pid));
  for (let i = 0; i < 60; i++) {
    if (await fetch(base).then((r) => r.ok).catch(() => false)) break;
    await new Promise((r) => setTimeout(r, 500));
  }
}

// (in the page, before anything of its own: what's recorded, frame by frame)
function recorder(pass) {
  sessionStorage.setItem('tp-dickansh', JSON.stringify(pass));
  let view = null;
  Object.defineProperty(window, '__dickansh', {
    configurable: true,
    get: () => view,
    set(v) {
      if (v) v.lowerQuality = () => {}; // (the watchdog held off: software GL would trip it)
      view = v;
    },
  });
  const rec = { on: false, frames: [], tasks: [], gl: [], commits: [], frames3: [], iframes: [] };
  window.__entry = rec;
  let last = 0;
  const tick = (t) => {
    if (rec.on && last) {
      const el = document.querySelector('.hx-entry');
      rec.frames.push([t, t - last, el?.dataset.phase ?? window.__dickansh?.mode ?? '', document.querySelector('.hx-reel, .hx-clip') ? 1 : 0]);
    }
    last = t;
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  try {
    new PerformanceObserver((l) => l.getEntries().forEach((e) => rec.on && rec.tasks.push([e.startTime, e.duration]))).observe({ type: 'longtask', buffered: false });
  } catch {
    /* (none) */
  }
  // the chip's work, as asked for: shaders, pictures, buffers
  const wrap = (proto, name, kind, size) => {
    const f = proto[name];
    if (!f) return;
    proto[name] = function (...a) {
      if (rec.on) rec.gl.push([performance.now(), kind, size ? size(a) : 0]);
      return f.apply(this, a);
    };
  };
  const px = (a) => {
    const src = a.find((x) => x && typeof x === 'object' && 'width' in x && !(x instanceof ArrayBuffer) && !ArrayBuffer.isView(x));
    if (src) return (src.width || src.videoWidth || 0) * (src.height || src.videoHeight || 0) * 4;
    const nums = a.filter((x) => typeof x === 'number');
    return (nums[3] || 0) * (nums[4] || 0) * 4;
  };
  // (a picture sent the first time, 'texture', apart from one sent again or in part, 'update': the
  // first is a new picture arriving, the second a small data picture written each frame)
  const seen = new WeakSet();
  let bound = null;
  const P0 = WebGL2RenderingContext.prototype;
  const bind = P0.bindTexture;
  P0.bindTexture = function (target, tex) {
    bound = tex;
    return bind.call(this, target, tex);
  };
  const fresh = (size) => (a) => {
    const kind = bound && !seen.has(bound) ? 'texture' : 'update';
    if (bound) seen.add(bound);
    return [size(a), kind];
  };
  const wrapT = (proto, name, size) => {
    const f = proto[name];
    proto[name] = function (...a) {
      if (rec.on) {
        const [bytes, kind] = fresh(size)(a);
        rec.gl.push([performance.now(), kind, bytes]);
      } else if (bound) seen.add(bound);
      return f.apply(this, a);
    };
  };
  for (const P of [WebGL2RenderingContext.prototype]) {
    wrap(P, 'compileShader', 'compile');
    wrap(P, 'linkProgram', 'link');
    wrapT(P, 'texImage2D', px);
    wrapT(P, 'texImage3D', px);
    wrapT(P, 'texStorage2D', (a) => (a[3] || 0) * (a[4] || 0) * 4);
    wrapT(P, 'compressedTexImage2D', (a) => a.find((x) => ArrayBuffer.isView(x))?.byteLength ?? 0);
    wrap(P, 'texSubImage2D', 'update', px);
    wrap(P, 'bufferData', 'buffer', (a) => (ArrayBuffer.isView(a[1]) ? a[1].byteLength : typeof a[1] === 'number' ? a[1] : 0));
    wrap(P, 'getProgramParameter', 'ask');
  }
  // React's commits (a stand-in for its devtools' hook: it calls this on every commit)
  window.__REACT_DEVTOOLS_GLOBAL_HOOK__ = {
    supportsFiber: true,
    renderers: new Map(),
    inject: () => 1,
    onCommitFiberRoot: () => rec.on && rec.commits.push(performance.now()),
    onCommitFiberUnmount: () => {},
    onPostCommitFiberRoot: () => {},
    onScheduleFiberRoot: () => {},
    checkDCE: () => {},
  };
  new MutationObserver((list) => {
    if (!rec.on) return;
    for (const m of list) for (const n of m.addedNodes) if (n.nodeType === 1) for (const f of n.tagName === 'IFRAME' ? [n] : n.querySelectorAll?.('iframe') ?? []) rec.iframes.push([performance.now(), new URL(f.src || 'about:blank').host]);
  }).observe(document, { childList: true, subtree: true });
}

async function measureTier(browser, tier) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  await ctx.addInitScript(recorder, PASS);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e.message).slice(0, 300)));
  // (the frame guard's word, in development, of a shader made in a frame: which, and on what)
  const midFrame = [];
  let measuring = false;
  page.on('console', (m) => measuring && m.text().includes('[frameGuard]') && midFrame.push(m.text().replace(/^\[frameGuard\] /, '').slice(0, 200)));
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Profiler.enable');
  await cdp.send('Profiler.setSamplingInterval', { interval: 500 });
  const d = (fn, arg) => page.evaluate(fn, arg);
  await page.goto(`${base}/?quality=${tier}#/dickansh`, { waitUntil: 'domcontentloaded', timeout: 240000 });
  await page.waitForFunction(() => window.__dickansh?.mode === 'gate' && window.__dickansh.frames > 3 && !document.querySelector('.dkl'), null, { timeout: 300000 });
  await page.waitForTimeout(4000);
  if (shots) await page.screenshot({ path: join(shots, `${tier}-0-gate.png`) });

  const from = await d(() => performance.now());
  await cdp.send('Profiler.start');
  await d(() => (window.__entry.on = true));
  measuring = true;
  const pressed = await d(() => performance.now());
  await page.keyboard.press('h');
  const shotAt = new Set();
  const shoot = async (name) => {
    if (!shots || shotAt.has(name)) return;
    shotAt.add(name);
    await page.screenshot({ path: join(shots, `${tier}-${shotAt.size}-${name}.png`) }).catch(() => {});
  };
  // through the count and the boom to the clip (or the slow motion, where there's none)
  await page.waitForFunction(() => document.querySelector('.hx-entry')?.dataset.phase === 'count', null, { timeout: 60000 }).catch(() => {});
  await page.waitForTimeout(1500);
  await shoot('count');
  await page.waitForFunction(() => ['slowmo', 'reveal'].includes(document.querySelector('.hx-entry')?.dataset.phase), null, { timeout: 300000 });
  await shoot('slowmo');
  const reel = await page.waitForSelector('.hx-reel, .hx-clip', { timeout: 15000 }).catch(() => null);
  let reelAt = null;
  if (reel) {
    reelAt = await d(() => performance.now());
    await page.waitForTimeout(REEL * 1000);
    await shoot('clip');
    // (on to the carpet, where the clip held the entry: the reel's own button, by its words; the
    // corner player holds nothing)
    const on = page.getByRole('button', { name: /on to the carpet/i }).first();
    if (await on.count()) await on.click({ timeout: 10000 }).catch(() => {});
  }
  await page.waitForFunction(() => document.querySelector('.hx-entry')?.dataset.phase === 'reveal', null, { timeout: 900000 }).catch(() => {});
  await shoot('reveal');
  await page.waitForFunction(() => window.__dickansh.mode === 'party', null, { timeout: 900000 });
  const partyAt = await d(() => performance.now());
  await page.waitForTimeout(1000);
  await shoot('party');
  const rec = await d(() => {
    const r = window.__entry;
    r.on = false;
    return { frames: r.frames, tasks: r.tasks, gl: r.gl, commits: r.commits, iframes: r.iframes };
  });
  const { profile } = await cdp.send('Profiler.stop');
  const rows = phaseRows(rec, { pressed, reelAt, partyAt });
  // the stalls: every long task over 50 ms, with what ran in it
  const stalls = rec.tasks
    .filter(([, ms]) => ms > 50)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([t, ms]) => {
      const phase = rec.frames.find(([ft]) => ft >= t)?.[2] ?? '';
      const b = busiest(profile, within(profile, t - from, ms), { top: 3 });
      const gl = rec.gl.filter(([g]) => g >= t && g <= t + ms);
      return { at: Math.round(t - pressed), ms: Math.round(ms), phase, compiles: gl.filter((g) => g[1] === 'compile').length, textures: gl.filter((g) => g[1] === 'texture').length, textureMB: Math.round(gl.filter((g) => g[1] === 'texture').reduce((a, g) => a + g[2], 0) / 104857.6) / 10, ours: b.ours.slice(0, 3), self: b.self.slice(0, 3) };
    });
  // the builds and the warm-up: their time in all and their longest unbroken run (the JS a chip's
  // machine pays as well: software GL emulates the chip, not the script)
  const WATCH = ['buildVenue', 'uploadSlices', 'compileSlices', 'warmDraw', 'commitRoot'];
  const windows = rec.tasks.map(([t, ms]) => [t - from, ms]);
  const builds = Object.fromEntries(WATCH.map((name) => [name, under(profile, windows, name)]).filter(([, u]) => u.ms > 0).map(([name, u]) => [name, { ms: Math.round(u.ms), run: Math.round(u.run) }]));
  await ctx.close();
  measuring = false;
  return { tier, rows, stalls, builds, midFrame, iframes: rec.iframes.map(([t, host]) => [Math.round(t - pressed), host]), errors };
}

function report(runs) {
  mkdirSync(out, { recursive: true });
  const when = new Date().toISOString().slice(0, 10);
  writeFileSync(join(out, 'entry.json'), `${JSON.stringify({ when, view: '1280x720', runs }, null, 1)}\n`);
  const L = [`# The hero’s entry, measured`, '', `Measured ${when} by \`node scripts/dickansh-entry.mjs\`, software GL at 1280 × 720, from the press of H at the gate to the party’s first second.`, ''];
  for (const r of runs) {
    L.push(`## ${r.tier}`, '', '| phase | s | frames | longest frame ms | frames over 50 ms | long tasks (ms) | compiles | links | new pictures (MB) | pictures written again (MB) | buffers (MB) | commits |', '| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |');
    for (const p of r.rows) L.push(`| ${p.phase} | ${p.s} | ${p.frames} | ${p.longest} | ${p.over50} | ${p.tasks} (${p.taskMs}) | ${p.compiles} | ${p.links} | ${p.textures} (${p.textureMB}) | ${p.updates} (${p.updateMB}) | ${p.buffers} (${p.bufferMB}) | ${p.commits} |`);
    L.push('', '| stall at ms | ms | phase | compiles | new pictures (MB) | ours | took it |', '| ---: | ---: | --- | ---: | ---: | --- | --- |');
    for (const s of r.stalls) L.push(`| ${s.at} | ${s.ms} | ${s.phase} | ${s.compiles} | ${s.textures} (${s.textureMB}) | ${s.ours.map(([k, ms]) => `${k} ${Math.round(ms)}`).join('; ')} | ${s.self.map(([k, ms]) => `${k} ${Math.round(ms)}`).join('; ')} |`);
    L.push('', `Under the build and the warm-up (ms in all, its longest unbroken run): ${Object.entries(r.builds).map(([n, b]) => `${n} ${b.ms} (${b.run})`).join(', ') || 'none seen'}.`);
    L.push('', `Shaders made in a frame after the press (the frame guard's word): ${r.midFrame.length ? r.midFrame.map((m) => `“${m}”`).join('; ') : 'none'}.`);
    L.push('', `Iframes made: ${r.iframes.map(([t, h]) => `${h} at ${t} ms`).join(', ') || 'none'}.`, '');
    if (r.errors.length) L.push(`Errors: ${r.errors.length}, the first “${r.errors[0]}”.`, '');
  }
  writeFileSync(join(out, 'entry.md'), `${L.join('\n')}\n`);
}

const browser = await chromium.launch({ executablePath: findChromium(), args: [...launchArgs({ uncapped: true }), '--autoplay-policy=no-user-gesture-required'] });
if (shots) mkdirSync(shots, { recursive: true });
const runs = [];
try {
  for (const tier of tiers) {
    console.log(`at ${tier}`);
    const r = await measureTier(browser, tier);
    runs.push(r);
    for (const p of r.rows) console.log(`  ${p.phase.padEnd(8)} ${String(p.s).padStart(6)} s, ${String(p.frames).padStart(4)} frames, longest ${String(p.longest).padStart(5)} ms, ${p.over50} over 50 ms, ${p.compiles} compiles, ${p.links} links, ${p.textures} new pictures (${p.textureMB} MB), ${p.updates} written again (${p.updateMB} MB), ${p.buffers} buffers (${p.bufferMB} MB), ${p.commits} commits`);
    console.log(`  under: ${Object.entries(r.builds).map(([n, b]) => `${n} ${b.ms} ms (longest run ${b.run})`).join(', ')}`);
    for (const m of r.midFrame) console.log(`  made in a frame: ${m}`);
    for (const s of r.stalls) console.log(`  stall ${s.ms} ms at ${s.at} (${s.phase}): ${s.ours.map(([k]) => k).join(' < ') || s.self.map(([k]) => k).join(', ')}`);
    report(runs);
  }
} finally {
  await browser.close();
  restore();
}
console.log(`wrote ${join(out, 'entry')}.json and .md`);
process.exit(0);
