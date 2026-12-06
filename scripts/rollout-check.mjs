/* global window, document, requestAnimationFrame, KeyboardEvent */
// Roll out, played in a browser (src/components/cybertron/rollout/): opens
// /#/cybertron, gets past the hardware gate the way a visitor on software
// WebGL would (it presses “Load the 3D” and “Play anyway”: nothing in the gate
// is changed), picks the side, the bot, the level and the
// stage on the garage card, and plays the run through the page's own
// controls: the keys, a pad's numbers (navigator.getGamepads stood in for) or
// a phone's thumbs (real touches: a drag to steer, the Boost / Jump and
// Transform buttons). The hands are the game's own autopilot (rollout/pilot.js),
// handed the controls instead of the rules. It notes every stage, boss and
// hit, the frame's cost (the renderer's calls, triangles, geometries, textures
// and programs) at each, the frame times, whether the loop sleeps out of
// sight and while paused, and that leaving the page gives the context back. Pictures and a JSON in
// --out. Exit 1 on a page error, a run that ends neither won nor lost, a
// control that does nothing, or a loop still drawing out of sight.
//
//   node scripts/rollout-check.mjs [--url http://127.0.0.1:5173] [--out lab/rollout]
//        [--runs optimus:autobot:keys,knockout:recruit:touch:2] [--hard] [--size 960x540] [--limit 400]
//
// A run is bot:level:input[:stage]: optimus, bumblebee, breakdown or knockout;
// recruit, autobot or prime; keys, pad or touch; the stage it starts from (0).
// With no --runs it plays the four bots, one on each level and input, the
// whole campaign each. --hard draws the full pipeline on software WebGL
// (tp-gl-force, development only), for the picture; without it the game draws
// as software WebGL gets it. --limit is the seconds a run may take.
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, readdir, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { createServer } from 'node:net';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const args = {};
const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i++) {
  if (!argv[i].startsWith('--')) continue;
  const next = argv[i + 1];
  args[argv[i].slice(2)] = next === undefined || next.startsWith('--') ? true : argv[++i];
}
const OUT = resolve(ROOT, typeof args.out === 'string' ? args.out : 'lab/rollout');
const HARD = Boolean(args.hard);
const LIMIT = Number(args.limit) || 400;
const [W, H] = (typeof args.size === 'string' ? args.size : '960x540').split('x').map(Number);
const RUNS = (typeof args.runs === 'string' ? args.runs : 'optimus:autobot:keys,bumblebee:prime:pad,breakdown:recruit:touch,knockout:autobot:keys')
  .split(',')
  .map((r) => {
    const [bot, level = 'autobot', input = 'keys', stage = '0'] = r.split(':');
    return { bot, level, input, stage: Number(stage) || 0, side: bot === 'breakdown' || bot === 'knockout' ? 'decepticon' : 'autobot' };
  });

const freePort = () =>
  new Promise((res) => {
    const s = createServer();
    s.listen(0, '127.0.0.1', () => {
      const p = s.address().port;
      s.close(() => res(p));
    });
  });
let server = null;
let base = typeof args.url === 'string' ? args.url.replace(/\/$/, '') : null;
if (!base) {
  const port = await freePort();
  const vite = join(dirname(createRequire(import.meta.url).resolve('vite/package.json')), 'bin/vite.js');
  server = spawn(process.execPath, [vite, '--port', String(port), '--strictPort', '--host', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' });
  base = `http://127.0.0.1:${port}`;
  const up = Date.now();
  for (;;) {
    try {
      if ((await fetch(base)).ok) break;
    } catch {
      /* not yet */
    }
    if (Date.now() - up > 60000) throw new Error('the dev server did not start');
    await new Promise((r) => setTimeout(r, 300));
  }
}

await mkdir(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const misses = [];
const miss = (what) => {
  misses.push(what);
  console.log(`  MISS ${what}`);
};

// the browser: --chromium, CHROMIUM, a cloud session's own, or Playwright's
const exe =
  (typeof args.chromium === 'string' ? args.chromium : null) ??
  process.env.CHROMIUM ??
  ['/opt/pw-browsers/chromium', ...(await readdir('/opt/pw-browsers').catch(() => [])).filter((d) => /^chromium-\d+$/.test(d)).map((d) => `/opt/pw-browsers/${d}/chrome-linux/chrome`)].find(existsSync);
const browser = await chromium.launch({ executablePath: exe, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl'] });

// ── what runs in the page: the autopilot's hands on the page's controls ──
async function drive({ input }) {
  const { autopilot } = await import('/src/components/cybertron/rollout/pilot.js');
  const screen = document.querySelector('.ro-screen');
  const D = (window.__RODRIVE__ = { input, frames: 0, dts: [], held: {}, stop: false, hits: [], want: null, taps: [], boost: false, seen: {} });
  const key = (type, k) => window.dispatchEvent(new KeyboardEvent(type, { key: k, bubbles: true, cancelable: true }));
  const hold = (k, on) => {
    if (Boolean(D.held[k]) === on) return;
    D.held[k] = on;
    key(on ? 'keydown' : 'keyup', k);
  };
  const pad = { connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
  if (input === 'pad') window.__PAD__ = pad;
  const press = [0, 0, 0]; // frames each of A, B, X stays down for a tap
  let last = performance.now();
  const tick = (now) => {
    if (D.stop) {
      for (const k of Object.keys(D.held)) hold(k, false);
      window.__PAD__ = null;
      return;
    }
    requestAnimationFrame(tick);
    D.frames += 1;
    if (D.dts.length < 30000) D.dts.push(now - last);
    last = now;
    const g = window.__ROLLOUT__;
    if (g && g !== D.run) {
      D.run = g;
      D.shields = g.shields;
    }
    if (g && g.shields < D.shields) {
      const why = [...g.log].reverse().find((l) => l.startsWith('hit:'))?.slice(4) ?? '?';
      D.hits.push({ why, stage: g.stage, boss: g.boss?.kind ?? null, z: Math.round(g.z) });
    }
    if (g) D.shields = g.shields;
    const running = screen.dataset.phase === 'running' && g && g.status === 'running';
    if (!running) {
      for (const k of Object.keys(D.held)) hold(k, false);
      pad.axes[0] = 0;
      for (const b of pad.buttons) b.pressed = false;
      D.want = null;
      D.boost = false;
      return;
    }
    let target = g.tx;
    let wantT = false;
    let wantJ = false;
    autopilot(g, {
      transform: () => {
        wantT = true;
        return true;
      },
      jump: () => {
        wantJ = true;
        return true;
      },
      steer: (x) => {
        target = x;
      },
    });
    const boost = Boolean(g.input?.boost) && g.mode === 'vehicle' && !wantT;
    const dx = target - g.tx;
    if (input === 'keys') {
      hold('ArrowRight', dx > 0.5);
      hold('ArrowLeft', dx < -0.5);
      if (g.mode === 'vehicle') hold(' ', boost);
      else hold(' ', false);
      if (wantT) {
        hold(' ', false);
        key('keydown', 'Shift');
        key('keyup', 'Shift');
      }
      if (wantJ && g.mode === 'robot') {
        key('keydown', 'ArrowUp');
        key('keyup', 'ArrowUp');
      }
    } else if (input === 'pad') {
      pad.axes[0] = Math.max(-1, Math.min(1, dx / 1.2));
      if (wantT && !press[2]) press[2] = 3;
      if (wantJ && g.mode === 'robot' && !press[0]) press[0] = 3;
      pad.buttons[2].pressed = press[2] > 1;
      pad.buttons[0].pressed = g.mode === 'vehicle' ? boost : press[0] > 1;
      for (let i = 0; i < 3; i++) if (press[i] > 0) press[i] -= 1;
    } else {
      // a phone: Node moves the fingers (real touches), told here where and what
      D.want = { tx: target, at: g.tx };
      D.boost = boost;
      if (wantT) D.taps.push('transform');
      if (wantJ && g.mode === 'robot') D.taps.push('jump');
    }
  };
  requestAnimationFrame(tick);
}

const state = () => {
  const g = window.__ROLLOUT__;
  const r = window.__RO3D__;
  const phase = document.querySelector('.ro-screen')?.dataset.phase ?? null;
  const info = r?.info ? { ...r.info(), programs: r.stage.renderer.info.programs?.length ?? 0 } : null;
  return {
    phase,
    info,
    g: g ? { status: g.status, stage: g.stage, z: Math.round(g.z), shields: g.shields, score: g.score, mode: g.mode, energon: Math.round(g.energon), boss: g.boss ? { kind: g.boss.kind, hp: g.boss.hp, alive: g.boss.alive } : null, bridge: g.bridge > 0, t: Math.round(g.t), x: g.x, tx: g.tx } : null,
    drive: window.__RODRIVE__ ? { frames: window.__RODRIVE__.frames, hits: window.__RODRIVE__.hits.length, want: window.__RODRIVE__.want, boost: window.__RODRIVE__.boost, taps: window.__RODRIVE__.taps.splice(0) } : null,
  };
};

const report = { date: new Date().toISOString(), hard: HARD, size: [W, H], runs: [] };

async function open(run) {
  const phone = run.input === 'touch';
  const ctx = await browser.newContext(
    phone ? { viewport: { width: 844, height: 390 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true } : { viewport: { width: W + 80, height: H + 260 }, deviceScaleFactor: 1 },
  );
  await ctx.addInitScript(
    ({ hard }) => {
      localStorage.setItem('tp-intro', '1');
      localStorage.setItem('tp-quality', 'low'); // the world at the top of the page, kept cheap: it is not what is checked
      localStorage.setItem('tp-rollout-reached', '2');
      localStorage.setItem('tp-rollout-reached-dcp', '2');
      if (hard) localStorage.setItem('tp-gl-force', 'hard');
      const real = navigator.getGamepads?.bind(navigator);
      navigator.getGamepads = () => (window.__PAD__ ? [window.__PAD__] : (real?.() ?? []));
    },
    { hard: HARD },
  );
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e.message ?? e).slice(0, 300)));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 300));
  });
  // (a phone is shown the classic site until it asks for the universe: ?universe=on is that ask, index.html)
  await page.goto(`${base}/#/cybertron${phone ? '?universe=on' : ''}`, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#roll-out', { timeout: 180000 }).catch(() => {});
  await page.evaluate(() => document.querySelector('#roll-out .ro, #roll-out .gate, #roll-out')?.scrollIntoView({ block: 'center' }));
  // the gates, passed as a visitor passes them: the world's 3D asked for
  // (software WebGL and a phone are asked first), then “Play anyway”
  for (let i = 0; i < 40 && !(await page.locator('.ro-screen').count()); i++) {
    for (const name of [/^Load the 3D/, /^Play anyway/]) {
      const b = page.locator('#roll-out .gate').getByRole('button', { name });
      if (await b.count()) await b.first().click().catch(() => {});
    }
    await sleep(500);
  }
  await page.evaluate(() => document.querySelector('#roll-out .ro')?.scrollIntoView({ block: 'center' }));
  return { ctx, page, errors, phone };
}

async function play(run, n) {
  const name = `${n}-${run.bot}-${run.level}-${run.input}${run.stage ? `-from${run.stage}` : ''}`;
  console.log(`\n▶ ${name}`);
  const out = { ...run, name, marks: [], stages: [], end: null, errors: [] };
  report.runs.push(out);
  const { ctx, page, errors, phone } = await open(run);
  out.errors = errors;
  try {
    if (run.side === 'decepticon') {
      // (the world's start card and the page both offer the side: either sets the one record)
      await page.getByRole('button', { name: 'Join the Decepticons' }).first().click();
      await page.waitForSelector('.ro-screen[data-side="decepticon"]', { timeout: 30000 }).catch(() => {});
      await page.evaluate(() => document.querySelector('#roll-out .ro')?.scrollIntoView({ block: 'center' }));
    }
    const t0 = Date.now();
    await page.waitForSelector('.ro-screen[data-phase="ready"]', { timeout: 300000 });
    out.loadMs = Date.now() - t0;
    await page.evaluate(() => document.querySelector('#roll-out .ro')?.scrollIntoView({ block: 'center' }));
    await page.locator(`.ro-pick button[data-bot="${run.bot}"]`).click();
    await page.locator('[aria-label="Difficulty"] button', { hasText: new RegExp(`^${run.level}`, 'i') }).click();
    if (run.stage) await page.locator('[aria-label="Start from"] button').nth(run.stage).click();
    await sleep(1500);
    out.ready = await page.evaluate(state);
    await page.screenshot({ path: join(OUT, `${name}-0-garage.png`) });
    await page.locator('.ro-card .btn-primary').click();
    await page.waitForSelector('.ro-screen[data-phase="running"]', { timeout: 20000 });
    await page.evaluate(drive, { input: run.input });

    // a phone's fingers: one dragging on the road, one for the buttons
    const cdp = phone ? await ctx.newCDPSession(page) : null;
    const box = await page.locator('.ro-screen').boundingBox();
    let finger = null;
    let holding = null; // the Boost button, held
    const centre = async (sel) => {
      const b = await page.locator(sel).boundingBox({ timeout: 400 }).catch(() => null); // (gone: the run just ended)
      return b ? { x: b.x + b.width / 2, y: b.y + b.height / 2 } : null;
    };
    const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((p) => ({ x: Math.round(p.x), y: Math.round(p.y), id: p.id })) });
    const fingers = () => [finger && { ...finger, id: 1 }, holding && { ...holding, id: 2 }].filter(Boolean);

    let last = null;
    let shot = 0;
    const began = Date.now();
    let lastShot = 0;
    let costAt = 0;
    for (;;) {
      const s = await page.evaluate(state);
      const g = s.g;
      if (!g) break;
      const key = `${g.stage}|${g.boss?.kind ?? ''}|${g.bridge}|${s.phase}`;
      if (key !== last) {
        last = key;
        const mark = { at: Math.round((Date.now() - began) / 1000), stage: g.stage, boss: g.boss?.kind ?? null, bridge: g.bridge, phase: s.phase, shields: g.shields, score: g.score, info: s.info };
        out.marks.push(mark);
        console.log(`  ${String(mark.at).padStart(4)}s stage ${g.stage}${g.boss ? ` boss ${g.boss.kind}` : ''}${g.bridge ? ' bridge' : ''} ${s.phase} shields ${g.shields} score ${g.score} calls ${s.info?.calls} tris ${s.info?.triangles}`);
        lastShot = Date.now() - 8000; // its first picture four seconds in
        costAt = Date.now() + 6000;
      }
      if (costAt && Date.now() > costAt && s.phase === 'running') {
        costAt = 0;
        const cost = await page.evaluate(() => ({ ...window.__RO3D__.info(), programs: window.__RO3D__.stage.renderer.info.programs?.length ?? 0, heaviest: window.__RO3D__.weigh().slice(0, 8) }));
        out.marks[out.marks.length - 1].cost = cost;
        console.log(`        cost: ${cost.calls} calls, ${cost.triangles} triangles, ${cost.geometries} geometries, ${cost.textures} textures, ${cost.programs} programs; heaviest ${cost.heaviest.slice(0, 4).map((h) => `${h[0]}×${h[2]}=${h[3]}`).join(', ')}`);
      }
      if (Date.now() - lastShot > 12000) {
        lastShot = Date.now();
        await page.screenshot({ path: join(OUT, `${name}-${++shot}-s${g.stage}${g.boss ? `-${g.boss.kind}` : ''}.png`) });
      }
      if (s.phase === 'won' || s.phase === 'lost') break;
      if (s.phase !== 'running') {
        miss(`${name}: the run stopped in phase ${s.phase}`);
        break;
      }
      if (Date.now() - began > LIMIT * 1000) {
        miss(`${name}: still running after ${LIMIT} s (stage ${g.stage}, z ${g.z})`);
        break;
      }
      if (phone && s.drive) {
        if (!finger) {
          finger = { x: box.x + box.width / 2, y: box.y + box.height * 0.45, x0: box.x + box.width / 2, tx0: g.tx };
          await touch('touchStart', fingers());
        }
        if (s.drive.want) finger.x = Math.max(box.x + 4, Math.min(box.x + box.width - 4, finger.x0 + ((s.drive.want.tx - finger.tx0) * box.width) / 16));
        const boostAt = s.drive.boost ? await centre('.ro-action') : null;
        const wasHolding = holding;
        holding = boostAt;
        await touch(holding && !wasHolding ? 'touchStart' : 'touchMove', fingers());
        if (!holding && wasHolding) await touch('touchEnd', fingers());
        for (const tap of s.drive.taps) {
          const at = await centre(tap === 'transform' ? '.ro-transform' : '.ro-action');
          if (!at) continue;
          if (holding) {
            holding = null;
            await touch('touchEnd', fingers());
          }
          await touch('touchStart', [...fingers(), { ...at, id: 3 }]);
          await touch('touchEnd', fingers());
        }
        await sleep(16);
      } else await sleep(250);
    }
    await sleep(1200);
    const end = await page.evaluate(state);
    const d = await page.evaluate(() => {
      const D = window.__RODRIVE__;
      D.stop = true;
      const dts = D.dts.slice(30).sort((a, b) => a - b);
      const at = (k) => Math.round(dts[Math.floor(dts.length * k)] ?? 0);
      return { frames: D.frames, hits: D.hits, ms: { p50: at(0.5), p95: at(0.95), max: at(0.999) }, card: document.querySelector('.ro-card')?.innerText ?? null };
    });
    out.end = { phase: end.phase, stage: end.g?.stage, score: end.g?.score, shields: end.g?.shields, t: end.g?.t, ...d };
    console.log(`  ${end.phase} at stage ${end.g?.stage}, score ${end.g?.score}, ${d.hits.length} hits, frame p50 ${d.ms.p50} ms p95 ${d.ms.p95} ms`);
    if (end.phase !== 'won' && end.phase !== 'lost' && !misses.some((m) => m.startsWith(name))) miss(`${name}: ended in phase ${end.phase}`);
    await page.screenshot({ path: join(OUT, `${name}-end.png`) });
    for (const e of errors) miss(`${name}: ${e}`);
  } catch (e) {
    miss(`${name}: ${String(e.message ?? e).split('\n')[0]}`);
    await page.screenshot({ path: join(OUT, `${name}-broke.png`) }).catch(() => {});
  }
  await ctx.close();
}

// ── the controls, pressed for real, and the loop out of sight ──
async function controls() {
  console.log('\n▶ controls and the loop');
  const run = { bot: 'optimus', level: 'recruit', input: 'keys', stage: 0, side: 'autobot' };
  const { ctx, page, errors } = await open(run);
  const out = { name: 'controls', checks: {}, errors };
  report.controls = out;
  const ok = (name, pass, got) => {
    out.checks[name] = { pass: Boolean(pass), got };
    console.log(`  ${pass ? 'ok  ' : 'MISS'} ${name}${got === undefined ? '' : ` (${JSON.stringify(got)})`}`);
    if (!pass) misses.push(`controls: ${name}`);
  };
  const G = (f, a) => page.evaluate(f, a);
  try {
    await page.waitForSelector('.ro-screen[data-phase="ready"]', { timeout: 300000 });
    await page.evaluate(() => document.querySelector('#roll-out .ro')?.scrollIntoView({ block: 'center' }));
    // the garage: the autopilot drives behind the card
    const z0 = await G(() => window.__RO3D__.info());
    ok('the garage draws', z0.calls > 0, z0);
    await page.locator('.ro-screen').focus();
    await page.keyboard.press('Enter');
    await page.waitForSelector('.ro-screen[data-phase="running"]', { timeout: 20000 });
    ok('Enter on the frame starts a run', true);
    // (the run goes on under these: a recruit's five shields are plenty for a few seconds)
    const x0 = await G(() => window.__ROLLOUT__.tx);
    await page.keyboard.down('ArrowRight');
    await sleep(700);
    await page.keyboard.up('ArrowRight');
    const x1 = await G(() => window.__ROLLOUT__.tx);
    ok('→ steers right', x1 > x0 + 0.5, [x0, x1]);
    await page.keyboard.down('a');
    await sleep(700);
    await page.keyboard.up('a');
    const x2 = await G(() => window.__ROLLOUT__.tx);
    ok('A steers left', x2 < x1 - 0.5, [x1, x2]);
    await page.keyboard.down(' ');
    await sleep(600);
    const boosting = await G(() => window.__ROLLOUT__.boosting);
    await page.keyboard.up(' ');
    ok('Space boosts as a vehicle', boosting === true, boosting);
    await page.keyboard.press('Shift');
    await sleep(900);
    ok('Shift transforms', (await G(() => window.__ROLLOUT__.mode)) === 'robot');
    await page.keyboard.press(' ');
    await sleep(120);
    ok('Space jumps as a robot', (await G(() => window.__ROLLOUT__.grounded)) === false);
    await page.keyboard.press('p');
    await sleep(400);
    ok('P pauses', (await G(() => document.querySelector('.ro-screen').dataset.phase)) === 'paused');
    const zp = await G(() => window.__ROLLOUT__.z);
    await sleep(800);
    ok('a paused run stands still', (await G(() => window.__ROLLOUT__.z)) === zp);
    await page.keyboard.press('p');
    await sleep(400);
    ok('P resumes', (await G(() => document.querySelector('.ro-screen').dataset.phase)) === 'running');
    // a pad: Start pauses and resumes, X transforms
    await G(() => {
      window.__PAD__ = { connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
    });
    const padPress = async (i, ms = 350) => {
      await G((b) => (window.__PAD__.buttons[b].pressed = true), i);
      await sleep(ms);
      await G((b) => (window.__PAD__.buttons[b].pressed = false), i);
      await sleep(ms);
    };
    await padPress(9);
    ok('a pad’s Start pauses', (await G(() => document.querySelector('.ro-screen').dataset.phase)) === 'paused');
    await padPress(9);
    ok('a pad’s Start resumes', (await G(() => document.querySelector('.ro-screen').dataset.phase)) === 'running');
    const m0 = await G(() => window.__ROLLOUT__.mode);
    await padPress(2, 700);
    ok('a pad’s X transforms', (await G(() => window.__ROLLOUT__.mode)) !== m0);
    await G(() => (window.__PAD__ = null));

    // out of sight: the run pauses and nothing is drawn
    await page.evaluate(() => window.scrollTo(0, 0));
    await sleep(1500);
    ok('scrolled out of sight, the run pauses', (await G(() => document.querySelector('.ro-screen').dataset.phase)) === 'paused');
    const f0 = await G(() => window.__RO3D__.stage.renderer.info.render.frame);
    await sleep(2000);
    const f1 = await G(() => window.__RO3D__.stage.renderer.info.render.frame);
    ok('out of sight, no frame is drawn', f1 === f0, [f0, f1]);
    await page.evaluate(() => document.querySelector('#roll-out .ro')?.scrollIntoView({ block: 'center' }));
    await sleep(1500);
    await page.screenshot({ path: join(OUT, 'controls-paused.png') });
    const f2 = await G(() => window.__RO3D__.stage.renderer.info.render.frame);
    ok('back in sight and still paused, the picture stands', f2 - f1 <= 2, [f1, f2]);
    await page.locator('.g3-overlay').getByRole('button', { name: 'Resume' }).click();
    await sleep(1500);
    const f3 = await G(() => window.__RO3D__.stage.renderer.info.render.frame);
    ok('resumed, it draws again', f3 > f2, [f2, f3]);
    await page.keyboard.press('Escape');
    await sleep(500);
    await page.getByRole('button', { name: 'Quit to the garage' }).click();
    await sleep(600);
    ok('Quit goes back to the garage', (await G(() => document.querySelector('.ro-screen').dataset.phase)) === 'ready');

    // leaving the page: the renderer is disposed and its context let go
    const before = await G(() => {
      const r = window.__RO3D__;
      window.__ROGONE__ = { r, mem: () => ({ ...r.stage.renderer.info.memory, programs: r.stage.renderer.info.programs?.length ?? 0 }) };
      return window.__ROGONE__.mem();
    });
    await page.evaluate(() => (window.location.hash = '#/contact'));
    await page.waitForFunction(() => !document.querySelector('#roll-out'), null, { timeout: 60000 }).catch(() => {});
    await sleep(1500);
    const after = await G(() => ({ ...window.__ROGONE__.mem(), disposed: window.__ROGONE__.r.stage.disposed, lost: window.__ROGONE__.r.stage.renderer.getContext().isContextLost(), canvas: document.querySelectorAll('.g3-canvas').length }));
    ok('leaving the page disposes the stage and takes its canvas', after.disposed === true && after.canvas === 0 && after.geometries === 0, { before, after });
    // (the textures the renderer still counts went with the context: the cast's are kept by the page to be drawn again)
    ok('and its WebGL context is given back', after.lost === true, after.lost);
    for (const e of errors) miss(`controls: ${e}`);
  } catch (e) {
    miss(`controls: ${String(e.message ?? e).split('\n')[0]}`);
    await page.screenshot({ path: join(OUT, 'controls-broke.png') }).catch(() => {});
  }
  await ctx.close();
}

if (!args['no-controls']) await controls();
let n = 0;
for (const run of RUNS) {
  if (run.bot === 'none') continue;
  await play(run, ++n);
}

report.misses = misses;
await writeFile(join(OUT, 'report.json'), JSON.stringify(report, null, 1));
await browser.close();
server?.kill();
console.log(misses.length ? `\n${misses.length} missed:\n${misses.map((m) => `  ${m}`).join('\n')}` : '\nRoll out plays, by keys, pad and touch.');
process.exit(misses.length ? 1 : 0);
