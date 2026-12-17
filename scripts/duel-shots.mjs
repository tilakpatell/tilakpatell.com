/* global window, document, requestAnimationFrame */
// The Seven Forms duel in the Star Destroyer's training room (src/components/universe/duel/, started at
// the room's console: src/runtime/imperial/training.js), shot for its proof: a seeded fight the game's
// brain fences on both sides, the same every time, at each quality level.
//
// First the fight is stepped a frame at a time (1/60 s, the room's held hook) without pictures, to learn
// at which frame each blow comes; then it is started again with the same seed and each moment is shot as
// a strip of consecutive frames: a swing, a parry, a block, a hit. Then the fight is let run at the page's
// own pace and a frame's time measured mid-fight. Pictures are the canvas alone (the HUD hidden).
//
//   node scripts/duel-shots.mjs [--levels ultra,low] [--size 1920x1080] [--seed 7] [--frames 900]
//     [--strip 10] [--out lab/duel] [--port 5301]
//
// Writes <out>/duel-<level>-<moment>-<nn>.png, <out>/duel-<level>-full-<what>.png and <out>/duel-shots.json:
// each level's moments (the frame, the event, what each fighter was playing), the blend's offsets and the
// frame times (the middle, the 95th in a hundred, the worst, ms), and how far apart the drawn blades
// were at each meeting the fight called.
import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';
import { adapterFor, angleFor, findChromium, launchArgs } from './lib/chromium.mjs';

const HERE = fileURLToPath(new URL('..', import.meta.url));
const args = {};
const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i++) if (argv[i].startsWith('--')) args[argv[i].slice(2)] = argv[i + 1] === undefined || argv[i + 1].startsWith('--') ? true : argv[++i];
const levels = String(args.levels ?? 'ultra,low').split(',');
const [W, H] = String(args.size ?? '1920x1080').split('x').map(Number);
const seed = Number(args.seed ?? 7);
const total = Number(args.frames ?? 900);
const strip = Number(args.strip ?? 10);
const out = resolve(HERE, String(args.out ?? process.env.OUT ?? 'lab/duel'));
const port = Number(args.port ?? 5301);
await mkdir(out, { recursive: true });

const { createServer } = await import(pathToFileURL(join(HERE, 'node_modules/vite/dist/node/index.js')).href);
process.chdir(HERE);
const server = await createServer({ root: HERE, server: { host: '127.0.0.1', port, strictPort: true, hmr: false, watch: null }, logLevel: 'error' });
await server.listen();
const browser = await chromium.launch({ executablePath: findChromium(), args: launchArgs({ angle: angleFor(), webgpu: false, adapter: adapterFor(), uncapped: true }) });
const report = { size: [W, H], seed, levels: {} };
let failed = false;

for (const level of levels) {
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, screen: { width: W, height: H } });
  ctx.setDefaultNavigationTimeout(300000);
  await ctx.addInitScript(() => {
    const set = (k, v) => window.localStorage.setItem(k, v);
    set('tp-intro', '1');
    set('tp-sound', 'off');
    set('tp-worlds', JSON.stringify('load'));
    set('tp-tour', 'skipped');
    window.__tpNoShaderChecks = true;
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto(`http://127.0.0.1:${port}/?quality=${level}#/deathstar/inside?ship=destroyer&view=training`, { waitUntil: 'domcontentloaded' });
  const ready = await page
    .waitForFunction(() => document.querySelector('.imperial-tour[data-ready="true"]') && window.__trainingDuel, null, { timeout: 300000, polling: 250 })
    .then(() => true, () => false);
  if (!ready) {
    await page.screenshot({ path: join(out, `duel-${level}-failed.png`) }).catch(() => {});
    report.levels[level] = { failed: 'the room never came', errors };
    failed = true;
    await ctx.close();
    continue;
  }
  // the canvas alone: everything else hidden
  await page.addStyleTag({ content: 'body * { visibility: hidden !important } canvas { visibility: visible !important }' });
  const start = () =>
    page.evaluate(async (s) => {
      const d = window.__trainingDuel;
      d.end();
      d.hold(true);
      await d.spar({ watch: true, seed: s });
      return Boolean(d.duel());
    }, seed);
  // n frames stepped, each drawn, then the page's state
  const advance = (n) =>
    page.evaluate(
      (k) =>
        new Promise((done) => {
          const d = window.__trainingDuel;
          d.advance(k);
          const wait = () => (d.owed() > 0 ? requestAnimationFrame(wait) : requestAnimationFrame(() => requestAnimationFrame(() => done(d.duel()?.view().frames ?? -1))));
          wait();
        }),
      n,
    );
  const state = () =>
    page.evaluate(() => {
      const v = window.__trainingDuel.duel()?.view();
      const f = window.__trainingDuel.duel()?.run.duel.f ?? [];
      return { frame: v?.frames, camera: v?.shot ? { pos: v.shot.pos.map((p) => +p.toFixed(2)), look: v.shot.look.map((p) => +p.toFixed(2)) } : null, sources: v?.sources, offsets: v?.offsets, hp: f.map((x) => Math.ceil(x.hp)), pos: f.map((x) => x.pos.map((p) => +p.toFixed(2))), sparks: v?.sparks, blades: (v?.blades ?? []).map((b) => ({ on: b.on, tipSpeed: +b.tipSpeed.toFixed(2), a: b.a.map((p) => +p.toFixed(3)), b: b.b.map((p) => +p.toFixed(3)), hand: b.hand.map((p) => +p.toFixed(3)) })) };
    });

  // 1. the fight learnt: which frame each blow comes at
  const row0 = {};
  if (!(await start())) {
    report.levels[level] = { failed: 'the duel never started', errors };
    failed = true;
    await ctx.close();
    continue;
  }
  // (each frame measured as it is stepped: a planted foot's slide on the floor, and each bone's largest
  // turn in a frame, where a pop between clips would show as a jump)
  row0.motion = await page.evaluate(
    (n) =>
      new Promise((done) => {
        const d = window.__trainingDuel;
        window.__slideLog = [];
        const toes = [17, 21];
        const was = [];
        const slide = [];
        const ground = [];
        const by = {};
        const turn = [];
        const byBone = {};
        let worst = { rad: 0 };
        const at = (b) => (b.updateWorldMatrix(true, false), { x: b.matrixWorld.elements[12], y: b.matrixWorld.elements[13], z: b.matrixWorld.elements[14] });
        let k = 0;
        const frame = () => {
          const duel = d.duel();
          duel.fighters.forEach((f, i) => {
            const now = { q: f.bones.map((b) => (b ? b.quaternion.clone() : null)), toes: toes.map((t) => at(f.bones[t])), root: [f.root.position.x, f.root.position.z], yaw: f.root.rotation.y };
            const before = was[i];
            if (before) {
              let most = 0;
              now.q.forEach((q, j) => {
                if (!q || !before.q[j]) return;
                const r = 2 * Math.acos(Math.min(1, Math.abs(q.dot(before.q[j]))));
                if (r > most) most = r;
                (byBone[`${i}:${j}`] ??= []).push(r);
                if (r > worst.rad) worst = { rad: +r.toFixed(3), fighter: i, bone: j, frame: duel.view().frames, source: f.source() };
              });
              turn.push(most);
              now.toes.forEach((p, t) => {
                const q = before.toes[t];
                const low = Math.min(...now.toes.map((o) => o.y));
                // (planted: the lower foot, within 2.5 cm of the lowest that toe has stood, both this frame and the last)
                const floor = (ground[i * 2 + t] = Math.min(ground[i * 2 + t] ?? Infinity, p.y));
                if (p.y < floor + 0.025 && q.y < floor + 0.025 && p.y <= low + 1e-4) {
                  const speed = Math.hypot(p.x - q.x, p.z - q.z) * 60;
                  slide.push(speed);
                  const key = f.source().key;
                  (by[key] ??= []).push(speed);
                  if (window.__slideLog) window.__slideLog.push({ key, speed: +speed.toFixed(2), root: +(Math.hypot(now.root[0] - before.root[0], now.root[1] - before.root[1]) * 60).toFixed(2), spin: +(Math.abs(Math.atan2(Math.sin(now.yaw - before.yaw), Math.cos(now.yaw - before.yaw))) * 60).toFixed(2), t: +f.source().t.toFixed(3) });
                }
              });
            }
            was[i] = now;
          });
          if (++k >= n) {
            const pct = (a, p) => (a.length ? +[...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(p * a.length))].toFixed(3) : null);
            return done({ frames: k, planted: slide.length, slide: { p50: pct(slide, 0.5), p95: pct(slide, 0.95), by: Object.fromEntries(Object.entries(by).map(([k, a]) => [k, { n: a.length, p50: pct(a, 0.5), p95: pct(a, 0.95) }])) }, turn: { p50: pct(turn, 0.5), p95: pct(turn, 0.95), max: pct(turn, 1) }, worst,
              // the bones that turn most in a frame (fighter:bone, by their 95th in a hundred): where to look
              bones: Object.entries(byBone).map(([k, a]) => ({ bone: k, p50: pct(a, 0.5), p95: pct(a, 0.95), max: pct(a, 1) })).sort((a, b) => b.p95 - a.p95).slice(0, 6) });
          }
          d.advance(1);
          const wait = () => (d.owed() > 0 ? requestAnimationFrame(wait) : requestAnimationFrame(frame));
          wait();
        };
        frame();
      }),
    total,
  );
  console.log(`${level} motion: ${JSON.stringify(row0.motion)}`);
  if (args.slides) await writeFile(join(out, `duel-${level}-slides.json`), JSON.stringify(await page.evaluate(() => window.__slideLog)));
  const events = await page.evaluate(() => window.__trainingDuel.duel()?.view().events ?? []);
  const first = (type, after = 60) => events.find((e) => e.type === type && e.frame >= after);
  const moments = { swing: first('strike'), parry: first('parry'), block: first('block'), hit: first('hit') };
  // how far apart the drawn blades were each time the fight said they met (m): 0 is touching
  const gaps = await page.evaluate(() => window.__trainingDuel.duel()?.view().gaps ?? []);
  const sorted = gaps.map((g) => g.gap).sort((a, b) => a - b);
  const pick = (p) => (sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))] : null);
  const meets = { n: sorted.length, p50: pick(0.5), p95: pick(0.95), within10cm: sorted.filter((g) => g <= 0.1).length, all: gaps };
  console.log(`${level} blades met: ${meets.n}, gap p50 ${meets.p50} m, p95 ${meets.p95} m, within 10 cm ${meets.within10cm}`);
  const row = { moments: {}, events: events.length, motion: row0.motion, meets, errors, frames: null };

  // 2. each moment shot as a strip, the fight started again on the same seed
  for (const [what, e] of Object.entries(moments)) {
    if (!e) {
      row.moments[what] = null;
      continue;
    }
    await start();
    const from = Math.max(0, e.frame - Math.floor(strip / 2));
    if (from) for (let at = 0; at < from; at += 60) await advance(Math.min(60, from - at));
    const shots = [];
    for (let k = 0; k < strip; k++) {
      await advance(1);
      const name = `duel-${level}-${what}-${String(k).padStart(2, '0')}.png`;
      await page.screenshot({ path: join(out, name) });
      shots.push({ name, ...(await state()) });
    }
    row.moments[what] = { event: e, shots };
    console.log(`${level} ${what}: frame ${e.frame} ${e.type} by ${e.by}${e.move ? ` (${e.move})` : ''} → ${shots.length} frames`);
  }

  // 3. the fight at the page's own pace, its frame time mid-fight
  await start();
  await advance(120);
  await page.evaluate(() => window.__trainingDuel.hold(false));
  await page.waitForTimeout(1500);
  row.frames = await page.evaluate(
    (ms) =>
      new Promise((done) => {
        const t = [];
        let last = performance.now();
        const end = last + ms;
        const tick = (now) => {
          t.push(now - last);
          last = now;
          if (now < end) requestAnimationFrame(tick);
          else {
            t.sort((a, b) => a - b);
            const at = (p) => +t[Math.min(t.length - 1, Math.floor(p * t.length))].toFixed(2);
            done({ frames: t.length, p50: at(0.5), p95: at(0.95), worst: +t[t.length - 1].toFixed(2) });
          }
        };
        requestAnimationFrame(tick);
      }),
    5000,
  );
  await page.screenshot({ path: join(out, `duel-${level}-full-running.png`) });
  row.end = await state();
  console.log(`${level} frame time: p50 ${row.frames.p50} ms, p95 ${row.frames.p95} ms, worst ${row.frames.worst} ms over ${row.frames.frames} frames`);
  if (errors.length) {
    console.log(`${level} errors:\n  ${errors.join('\n  ')}`);
    failed = true;
  }
  report.levels[level] = row;
  await ctx.close();
}
await writeFile(join(out, 'duel-shots.json'), JSON.stringify(report, null, 2));
await browser.close();
await server.close();
process.exit(failed ? 1 : 0);
