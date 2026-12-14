/* global window */
// How smoothly the way down and the crash move, frame by frame: the camera
// (where it is, the way it looks, its lens) and the ship, recorded on every
// frame the page draws through a fandom planet's dive, a giant's plunge to
// its crash and the ship back, and a rocky body hit at the boost (its hot
// dive, to the hand-off to its flight). A frame
// time says how often the page drew; this says whether what it drew jumped.
// Each frame's turn of the camera, its move and its lens are measured
// against the frames round it, so a snap shows whatever the frame rate
// (software GL draws slowly, and evenly slow is not choppy).
//   OUT=/tmp/motion node scripts/descent-motion.mjs [--planet middleearth] [--only dive|gas|rock]
// With the dev server up (npx vite --port 5173). Writes OUT/descent-motion.json
// (every frame) and prints each phase's worst frames.
import { chromium } from 'playwright-core';
import { writeFileSync } from 'node:fs';
import { bodyFinder } from './lib/endless-gas.mjs';

const args = process.argv.slice(2);
const flag = (name, dflt) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : dflt;
};
const planet = flag('--planet', 'middleearth');
const only = flag('--only', null);
const out = process.env.OUT ?? '.';
const base = process.env.BASE ?? 'http://localhost:5173';
const [vw, vh] = (process.env.VIEW ?? '480x300').split('x').map(Number);
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: vw, height: vh } });
await ctx.addInitScript(() => {
  window.localStorage.setItem('tp-intro', '1');
  window.localStorage.setItem('tp-start', '"universe"');
  window.localStorage.setItem('tp-sound', 'off');
  window.localStorage.setItem('tp-universe-ship', JSON.stringify('falcon'));
});
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
const until = (fn, arg, timeout = 300000) =>
  page
    .waitForFunction(fn, arg, { timeout, polling: 50 })
    .then(() => true)
    .catch(() => false);
const open = async () => {
  await page.goto(`${base}/?quality=${process.env.QUALITY ?? 'low'}#/universe`, { waitUntil: 'domcontentloaded', timeout: 180000 });
  await until(() => typeof window.__universe === 'function' && window.__universe().ship && window.__universeDebug?.state?.model);
  await page.waitForTimeout(2000);
  await page.keyboard.press('w');
  await until(() => window.__universeDebug.state.clock > 0.5);
};

// the recorder: a row for each frame the scene draws (renderer.info's count
// moved on: a requestAnimationFrame with nothing drawn is no frame), after
// it's drawn. The camera in the map's frame (the map turns under it, and
// the scene draws round the camera, relative.js), and the ship as the
// camera sees it: where it is on the screen and how far.
const record = () =>
  page.evaluate(() => {
    const d = window.__universeDebug;
    const T = d.THREE;
    const p = new T.Vector3();
    const q = new T.Quaternion();
    const mq = new T.Quaternion();
    const m = new T.Vector3();
    const rows = [];
    let drawn = -1;
    window.__motion = { rows, phase: 'start', on: true };
    const tick = (now) => {
      if (!window.__motion?.on || window.__motion.rows !== rows) return;
      window.requestAnimationFrame(tick);
      const frame = d.renderer.info.render.frame;
      if (frame === drawn) return;
      drawn = frame;
      const cam = d.camera;
      const model = d.state.model?.group;
      const map = model?.parent;
      if (!map) return;
      cam.getWorldPosition(p);
      cam.getWorldQuaternion(q);
      map.getWorldQuaternion(mq);
      q.premultiply(mq.invert());
      map.worldToLocal(p);
      model.getWorldPosition(m);
      m.project(cam);
      const depth = model.getWorldPosition(new T.Vector3()).applyMatrix4(cam.matrixWorldInverse).z;
      const s = d.state.ship;
      const L = d.landing.state();
      const c = d.state.crash;
      rows.push({ t: now, phase: window.__motion.phase, cam: [p.x, p.y, p.z], q: [q.x, q.y, q.z, q.w], fov: cam.fov, ndc: [m.x, m.y], depth: -depth, seen: model.visible, ship: s ? [s.x, s.y, s.z, s.heading, s.pitch ?? 0, s.bank ?? 0, s.speed ?? 0] : null, dive: L.diving ? L.how : null, tau: L.tau, crash: c ? c.age : null, back: c ? Boolean(c.back) : null });
    };
    window.requestAnimationFrame(tick);
  });
const phase = (name) => page.evaluate((n) => window.__motion && (window.__motion.phase = n), name);
const take = () => page.evaluate(() => (window.__motion ? ((window.__motion.on = false), window.__motion.rows) : []));

// each frame against the one before: the view's turn (degrees, in the map's
// frame), the ship's move across the screen (in half screens), how far it is
// from the lens (as a share), and the lens; and a snap where a frame's turn or
// the ship's move is well past what the frames either side did (a steady
// turn however fast is no snap; a step in it is)
const angle = (a, b) => {
  const dot = Math.abs(a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3]);
  return (2 * Math.acos(Math.min(1, dot)) * 180) / Math.PI;
};
const report = {};
const r1 = (v) => Math.round(v * 10) / 10;
const analyse = (name, rows) => {
  if (rows.length < 2) return console.log(`\n== ${name}: too few frames`);
  const f = rows.slice(1).map((b, k) => {
    const a = rows[k];
    const dt = Math.max(1, b.t - a.t) / 1000;
    return { k: k + 1, t: b.t - rows[0].t, phase: b.phase, dt, turn: angle(a.q, b.q) / dt, screen: Math.hypot(b.ndc[0] - a.ndc[0], b.ndc[1] - a.ndc[1]) / dt, near: Math.abs(b.depth - a.depth) / Math.max(0.01, a.depth) / dt, fov: (b.fov - a.fov) / dt, ndc: b.ndc, depth: b.depth, seen: b.seen, dive: b.dive, tau: b.tau, crash: b.crash };
  });
  const med = (xs) => xs.slice().sort((x, y) => x - y)[Math.floor(xs.length / 2)] ?? 0;
  const snaps = [];
  for (let k = 0; k < f.length; k++) {
    const near = f.slice(Math.max(0, k - 3), k).concat(f.slice(k + 1, k + 4));
    for (const [key, floor] of [['turn', 40], ['screen', 0.6], ['near', 1.5], ['fov', 6]]) {
      const v = Math.abs(f[k][key]);
      const m = med(near.map((x) => Math.abs(x[key])));
      if (v > floor && v > 3 * m) snaps.push({ key, k: f[k].k, phase: f[k].phase, v: r1(v), around: r1(m), dive: f[k].dive, crash: f[k].crash });
    }
  }
  report[name] = { snaps, frames: f.length };
  console.log(`\n== ${name}: ${rows.length} frames drawn`);
  const ph = {};
  for (const x of f) (ph[x.phase] ??= []).push(x);
  for (const [k, xs] of Object.entries(ph)) console.log(`  ${k.padEnd(9)} ${String(xs.length).padStart(4)} frames  p50 ${Math.round(med(xs.map((x) => x.dt * 1000)))} ms  max ${Math.round(Math.max(...xs.map((x) => x.dt * 1000)))} ms  turn p50 ${Math.round(med(xs.map((x) => x.turn)))}°/s max ${Math.round(Math.max(...xs.map((x) => x.turn)))}°/s  screen max ${r1(Math.max(...xs.map((x) => x.screen)))}/s`);
  console.log(`  snaps (${snaps.length}):`);
  for (const s of snaps.slice(0, 40)) console.log(`    ${s.phase.padEnd(9)} frame ${String(s.k).padStart(4)}  ${s.key.padEnd(7)} ${s.v} (round it ${s.around})${s.dive ? `  dive ${s.dive}` : ''}${s.crash !== null ? `  crash ${s.crash?.toFixed?.(2)}` : ''}`);
  if (process.env.FRAMES) {
    console.log('  frame     t     dt  phase      turn°/s  screen/s  near/s   ndc x,y      depth  fov/s  dive/tau  crash');
    for (const x of f) console.log(`  ${String(x.k).padStart(5)} ${String(Math.round(x.t)).padStart(6)} ${String(Math.round(x.dt * 1000)).padStart(5)}  ${x.phase.padEnd(9)} ${String(Math.round(x.turn)).padStart(7)} ${String(r1(x.screen)).padStart(8)} ${String(r1(x.near)).padStart(7)}  ${x.ndc.map((v) => v.toFixed(2)).join(',').padStart(11)} ${String(r1(x.depth)).padStart(7)} ${String(r1(x.fov)).padStart(6)}  ${x.dive ?? '-'}/${x.tau.toFixed(2)}  ${x.crash === null ? '-' : x.crash.toFixed(2)}${x.seen ? '' : ' hidden'}`);
  }
};

const runs = {};
if (!only || only === 'dive') {
  await open();
  await record();
  await phase('cruise');
  await page.waitForTimeout(1500);
  await page.evaluate((id) => window.__universeDebug.diveAt(id, 5.5), planet);
  await until((id) => window.__universe().diving === id, planet);
  await phase('dive');
  await until(() => !/#\/universe/.test(window.location.hash) || !window.__universe().diving, null, 120000);
  runs.dive = await take();
  analyse('dive', runs.dive);
}
if (!only || only === 'gas' || only === 'rock') {
  await open();
  await page.evaluate(() => window.__universeDebug.teleport(61000, 0, 0, -Math.PI / 2, 0));
  await until(() => window.__universeDebug.expanse.sector() === 'E:1,0' && window.__universeDebug.expanse.loaded().length >= 27, null, 600000);
  const { findBody } = bodyFinder({ page, until });
  if (!only || only === 'gas') {
    const gas = (await findBody('gas')).found;
    if (gas) {
      await page.evaluate((id) => window.__universeDebug.landing.diveAt(id), gas);
      await record();
      await phase('approach');
      await page.keyboard.down('w');
      await until((id) => window.__universeDebug.landing.state().id === id || window.__universeDebug.landing.state().crushed === id, gas, 60000);
      await page.keyboard.up('w');
      await phase('plunge');
      await until((id) => window.__universeDebug.landing.state().crushed === id, gas, 60000);
      await phase('crash');
      await until(() => window.__universeDebug.state.crash?.back, null, 120000);
      await phase('back');
      await until(() => !window.__universeDebug.state.crash, null, 120000);
      await phase('after');
      await page.waitForTimeout(2500);
      runs.gas = await take();
      analyse('gas', runs.gas);
    }
  }
  if (!only || only === 'rock') {
    const rock = (await findBody('rock')).found;
    if (rock) {
      await page.evaluate((id) => window.__universeDebug.landing.diveAt(id, 20), rock);
      await record();
      await phase('boost');
      await page.keyboard.down('w');
      await page.keyboard.down('Shift');
      // (since 2026-12-13 a rocky body hit at the boost is the hot dive, on into its flight to crash
      // there: the dive's motion is what's measured, up to the hand-off; it was the map's crash)
      await until(() => Boolean(window.__universe().diving), null, 60000);
      await page.keyboard.up('Shift');
      await page.keyboard.up('w');
      await phase('dive');
      await until(() => !window.__universe().diving, null, 120000);
      await phase('hand');
      runs.rock = await take();
      analyse('rock', runs.rock);
    }
  }
}

writeFileSync(`${out}/descent-motion.json`, JSON.stringify({ runs, report }, null, 0));
console.log(errors.length ? `${errors.length} errors:\n${[...new Set(errors)].slice(0, 20).join('\n')}` : 'no errors');
await browser.close();
