/* global window, document */
// Lane FL2’s “a repair changes no pixel” for Cybertron’s world (`/cybertron`),
// whose before draws on a renderer and a loop of its own and whose after
// draws on the runtime’s. Each run opens the page on Vite’s dev server of a
// checkout with the page’s clock installed and paused, Math.random a seeded
// sequence, and steps the world a frame at a time, so the same frames are
// drawn from the same state on both:
//
// - nothing of the game steps before the world is shown (its frame starts
//   with `gl === 'on'`, as it did), and the clock is stepped till then;
// - a bridge crossed holds the game (the sim is held by GameWorld itself;
//   the scene’s render is held here too), so the frames the far side took
//   to load, which differ from run to run, step nothing;
// - after each frame the page is left in real time till what it asked for
//   is in (a Decepticon’s figure, a shader the frame guard held back);
// - before each shot’s frames the page’s time is put at one moment and
//   the sequence started again.
//
// The shots: per tier (`?quality=`), Iacon at rest, the change to the truck
// half way and done, then Kaon, the base and Jasper; and a tablet (820 ×
// 1180, touch, an iPad’s agent, mid) at rest and playing, with its thumbs.
// Only the world’s own box (`section.cyw`) is shot, its HUD with it.
//
//   node cy-shots.mjs --ref origin/main --out <dir> [--tiers low,high] [--tablet] [--frames 40]
//   node cy-shots.mjs --out <dir> ...                 (this checkout)
//   node cy-shots.mjs --compare <dirA> <dirB>
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../../../../../../', import.meta.url));
const CLOCK = new Date('2026-12-06T12:00:00Z');
const SYNC = 600000; // ms of the page's time the first shot's frames start at; each after, a minute on
const TABLET_UA = 'Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';

const argv = process.argv.slice(2);
const args = {};
for (let i = 0; i < argv.length; i++) {
  if (!argv[i].startsWith('--')) continue;
  const next = argv[i + 1];
  args[argv[i].slice(2)] = next === undefined || next.startsWith('--') ? true : argv[++i];
}

const sharp = (await import('sharp')).default;

if (args.compare) {
  const a = resolve(args.compare);
  const b = resolve(argv[argv.indexOf('--compare') + 2]);
  let bad = 0;
  console.log('| shot | pixels | differing | most off (0–255) |');
  console.log('| --- | --- | --- | --- |');
  for (const f of readdirSync(a).filter((n) => n.endsWith('.png')).sort()) {
    if (!existsSync(join(b, f))) {
      console.log(`| ${f} | | missing in the second | |`);
      bad++;
      continue;
    }
    const [x, y] = await Promise.all([a, b].map((d) => sharp(join(d, f)).ensureAlpha().raw().toBuffer({ resolveWithObject: true })));
    if (x.info.width !== y.info.width || x.info.height !== y.info.height) {
      console.log(`| ${f} | | sizes differ | |`);
      bad++;
      continue;
    }
    let off = 0;
    let most = 0;
    for (let i = 0; i < x.data.length; i += 4) {
      let d = 0;
      for (let c = 0; c < 4; c++) d = Math.max(d, Math.abs(x.data[i + c] - y.data[i + c]));
      if (d) off++;
      most = Math.max(most, d);
    }
    if (off) bad++;
    console.log(`| ${f.replace(/\.png$/, '')} | ${x.info.width * x.info.height} | ${off} | ${most} |`);
  }
  process.exit(bad ? 1 : 0);
}

const out = resolve(args.out ?? 'shots');
const tiers = String(args.tiers ?? 'low,high').split(',').filter(Boolean);
const FRAMES = Number(args.frames) || 40;
mkdirSync(out, { recursive: true });

const { chromium } = await import('playwright-core');
const { findChromium, angleFor, launchArgs } = await import(join(ROOT, 'scripts/lib/chromium.mjs'));

async function serve(root, cacheDir) {
  const { createServer } = await import('vite');
  const server = await createServer({ root, configFile: join(root, 'vite.config.js'), cacheDir, server: { host: '127.0.0.1', port: 0, hmr: false, watch: null, fs: { allow: [root, join(ROOT, 'node_modules')] } }, logLevel: 'error' });
  await server.listen();
  return { base: `http://127.0.0.1:${server.httpServer.address().port}`, close: () => server.close() };
}

let wt = null;
let root = ROOT;
if (args.ref) {
  wt = mkdtempSync(join(tmpdir(), 'cy-shots-'));
  rmSync(wt, { recursive: true, force: true });
  execFileSync('git', ['worktree', 'add', '--detach', wt, args.ref], { cwd: ROOT, stdio: 'ignore' });
  symlinkSync(join(ROOT, 'node_modules'), join(wt, 'node_modules'));
  root = wt;
}
const sha = execFileSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: root }).toString().trim();
const server = await serve(root, join(tmpdir(), `cy-shots-vite-${sha}`));
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM ?? findChromium(), args: [...launchArgs({ angle: angleFor(), webgpu: false }), '--js-flags=--max-old-space-size=4096'] });
const report = { sha, ref: args.ref ?? 'HEAD', clock: CLOCK.toISOString(), frames: FRAMES, runs: {} };

const runs = tiers.map((tier) => ({ name: tier, tier, tablet: false }));
if (args.tablet) runs.push({ name: 'tablet', tier: 'mid', tablet: true });

try {
  for (const run of runs) {
    const viewport = run.tablet ? { width: 820, height: 1180 } : { width: 1280, height: 800 };
    const ctx = await browser.newContext({ viewport, deviceScaleFactor: 1, ...(run.tablet ? { hasTouch: true, isMobile: true, userAgent: TABLET_UA } : {}) });
    await ctx.addInitScript((tier) => {
      const set = (k, v) => window.localStorage.setItem(k, v);
      set('tp-intro', '1');
      set('tp-sound', 'off');
      set('tp-tour', 'skipped');
      set('tp-quality', tier);
      set('tp-3d', 'on');
      set('tp-worlds', JSON.stringify('load')); // (the world's download gate: never ask)
      // (no GPU timer: in software its clock wanders, and the page's is stopped)
      for (const C of [window.WebGL2RenderingContext, window.WebGLRenderingContext]) {
        const get = C?.prototype.getExtension;
        if (get) {
          C.prototype.getExtension = function (name) {
            return /disjoint_timer_query/i.test(name) ? null : get.call(this, name);
          };
        }
      }
      // (mulberry32: the same sequence on every run)
      let s = 0x2f6b1d3;
      window.__reseed = (n) => {
        s = n;
      };
      Math.random = () => {
        s = (s + 0x6d2b79f5) | 0;
        let t = Math.imul(s ^ (s >>> 15), 1 | s);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
    }, run.tier);
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message.split('\n')[0]));
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text().slice(0, 200)));
    await page.clock.install({ time: CLOCK });
    await page.clock.pauseAt(new Date(CLOCK.getTime() + 1000));
    await page.goto(`${server.base}/?quality=${run.tier}&calibrate=off#/cybertron`, { waitUntil: 'domcontentloaded', timeout: 180000 });
    const t0 = Date.now();
    // the world up: its clock stepped till then, nothing of the game stepped meanwhile
    for (;;) {
      const on = await page.evaluate(() => Boolean(window.__CY__?.api?.current && document.querySelector('.cyw') && !document.querySelector('.cyw-loading')));
      if (on) break;
      if (Date.now() - t0 > 900000) throw new Error(`${run.name}: the world never came on`);
      await page.clock.runFor(16);
      await page.waitForTimeout(25);
    }
    const tookMs = Date.now() - t0;
    // (the scene's render held while __hold is set: a bridge's crossing)
    await page.evaluate(() => {
      const a = window.__CY__.api.current;
      const was = a.render;
      a.render = (...x) => (window.__hold ? undefined : was(...x));
    });
    await page.waitForTimeout(4000);
    // what a frame asked for, in: the scene's objects counted, and the guard's
    const settle = async () => {
      let lastSig = null;
      let same = 0;
      for (let n = 0; n < 80 && same < 3; n++) {
        await page.waitForTimeout(n ? 60 : 20);
        const sig = await page.evaluate(() => {
          let k = 0;
          window.__CY__.api.current.scene.traverse(() => k++);
          return `${k}/${window.__tpGuardPending?.() ?? 0}/${document.querySelector('.cyw-fade') ? 1 : 0}`;
        });
        same = sig === lastSig && sig.endsWith('/0/0') ? same + 1 : 0;
        lastSig = sig;
      }
    };
    let shotN = 0;
    const frames = async (n) => {
      for (let i = 0; i < n; i++) {
        await page.clock.runFor(16);
        await settle();
      }
    };
    const sync = async () => {
      const when = SYNC + shotN * 60000;
      const now = await page.evaluate(() => performance.now());
      if (now < when) await page.clock.fastForward(Math.ceil(when - now));
      await page.clock.setSystemTime(new Date(CLOCK.getTime() + when));
      await page.evaluate((k) => window.__reseed(0x51a7e + k), shotN);
    };
    const shoot = async (name) => {
      await page.waitForTimeout(300);
      const file = join(out, `${run.name}-${name}.png`);
      await page.locator('section.cyw').screenshot({ path: file, type: 'png', animations: 'disabled', caret: 'hide', timeout: 120000 });
      const st = await page.evaluate(() => {
        const s = window.__CY__.sim;
        const p = s.player;
        return { area: s.area.id, mode: p.mode, x: +p.x.toFixed(3), z: +p.z.toFixed(3), enemies: s.enemies.length, info: window.__CY__.api.current.info() };
      });
      (report.runs[run.name] ??= { tookMs, shots: {} }).shots[name] = st;
      console.log(run.name, name, JSON.stringify(st));
      shotN++;
    };
    const cross = async (to) => {
      await page.evaluate(() => (window.__hold = true));
      // (not awaited: the crossing waits on the page's clock, stepped below)
      await page.evaluate((a) => void window.__CY__.go(a), to);
      const c0 = Date.now();
      for (;;) {
        const done = await page.evaluate((a) => window.__CY__.sim.area.id === a && !document.querySelector('.cyw-fade'), to);
        if (done) break;
        if (Date.now() - c0 > 900000) throw new Error(`${run.name}: never reached ${to}`);
        await page.clock.runFor(16);
        await page.waitForTimeout(25);
      }
      await page.evaluate(() => (window.__hold = false));
      await page.waitForTimeout(3000);
    };

    await sync();
    await frames(FRAMES);
    await shoot('iacon');
    if (run.tablet) {
      await page.locator('.cyw-start .btn-primary').tap();
      await page.waitForTimeout(500);
      await sync();
      await frames(FRAMES);
      await shoot('iacon-playing');
    } else {
      await sync();
      await page.evaluate(() => window.__CY__.ctl.current.edges.add('transform'));
      await frames(24);
      await shoot('iacon-change');
      await sync();
      await frames(FRAMES);
      await shoot('iacon-truck');
      for (const to of ['kaon', 'base', 'jasper']) {
        await cross(to);
        await sync();
        await frames(FRAMES);
        await shoot(to);
      }
    }
    report.runs[run.name].errors = errors;
    if (errors.length) console.log(run.name, 'errors:', errors.slice(0, 10));
    await ctx.close();
  }
} finally {
  writeFileSync(join(out, 'report.json'), JSON.stringify(report, null, 2));
  await browser.close();
  await server.close();
  if (wt) {
    try {
      execFileSync('git', ['worktree', 'remove', '--force', wt], { cwd: ROOT, stdio: 'ignore' });
    } catch {
      // (left for git worktree prune)
    }
  }
}
process.exit(0);
