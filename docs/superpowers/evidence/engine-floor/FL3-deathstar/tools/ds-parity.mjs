/* global window, document */
// Lane FL3’s parity for the Death Star’s page (`/deathstar`): FL2’s shooter
// (../../FL2-deathstar/tools/ds-shots.mjs), the page’s clock paused and
// stepped, Math.random seeded, the hero and the trench shot at Low and High,
// with `--gpu <kind>` (?gpu=webgl: the node renderer over WebGL 2 for a
// 'nodes' module, the classic renderer for a 'glsl' one) and a compare that
// judges each pair by the webgpu spec’s bar (scripts/gpu-parity/diff.mjs:
// PSNR ≥ 32 dB, under 2 % of pixels off by more than 16/255) as well as
// counting every pixel that differs.
//
//   node ds-parity.mjs --ref origin/main --out <dir> [--tiers low,high] [--frames 40] [--gpu webgl]
//   node ds-parity.mjs --out <dir> ...                 (this checkout)
//   node ds-parity.mjs --root <checkout> --out <dir>   (another, as it stands)
//   node ds-parity.mjs --compare <before> <after>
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
  const { diff, passes } = await import(join(ROOT, 'scripts/gpu-parity/diff.mjs'));
  const a = resolve(args.compare);
  const b = resolve(argv[argv.indexOf('--compare') + 2]);
  let bad = 0;
  console.log('| shot | PSNR (dB) | off > 16/255 | pixels differing | the bar |');
  console.log('| --- | --- | --- | --- | --- |');
  for (const f of readdirSync(a).filter((n) => n.endsWith('.png')).sort()) {
    if (!existsSync(join(b, f))) {
      console.log(`| ${f} | | | missing in the second | fails |`);
      bad++;
      continue;
    }
    const [x, y] = await Promise.all([a, b].map((d) => sharp(join(d, f)).removeAlpha().raw().toBuffer({ resolveWithObject: true })));
    if (x.info.width !== y.info.width || x.info.height !== y.info.height) {
      console.log(`| ${f} | | | sizes differ | fails |`);
      bad++;
      continue;
    }
    // (diff takes a flat raw picture: its data, width, height and channels)
    const d = diff({ data: x.data, ...x.info }, { data: y.data, ...y.info });
    let any = 0;
    for (let i = 0; i < x.data.length; i += 3) if (x.data[i] !== y.data[i] || x.data[i + 1] !== y.data[i + 1] || x.data[i + 2] !== y.data[i + 2]) any++;
    const ok = passes(d);
    if (!ok) bad++;
    console.log(`| ${f.replace(/\.png$/, '')} | ${Number.isFinite(d.psnr) ? d.psnr.toFixed(1) : '∞'} | ${(d.off * 100).toFixed(2)} % | ${any} | ${ok ? 'passes' : 'fails'} |`);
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
if (args.root) root = resolve(args.root); // (a checkout as it stands, an experiment's uncommitted change in it)
else if (args.ref) {
  wt = mkdtempSync(join(tmpdir(), 'ds-parity-'));
  rmSync(wt, { recursive: true, force: true });
  execFileSync('git', ['worktree', 'add', '--detach', wt, args.ref], { cwd: ROOT, stdio: 'ignore' });
  symlinkSync(join(ROOT, 'node_modules'), join(wt, 'node_modules'));
  root = wt;
}
const sha = execFileSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: root }).toString().trim();
const server = await serve(root, join(tmpdir(), `ds-parity-vite-${sha}`));
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM ?? findChromium(), args: [...launchArgs({ angle: angleFor(), webgpu: false }), '--js-flags=--max-old-space-size=4096'] });
const report = { sha, ref: args.ref ?? 'HEAD', gpu: args.gpu ?? null, clock: CLOCK.toISOString(), frames: FRAMES, runs: {} };

const runs = tiers.map((tier) => ({ name: tier, tier, tablet: false }));

try {
  for (const run of runs) {
    const viewport = run.tablet ? { width: 820, height: 1180 } : { width: 1280, height: 800 };
    const ctx = await browser.newContext({ viewport, deviceScaleFactor: 1, ...(run.tablet ? { hasTouch: true, isMobile: true, userAgent: TABLET_UA } : {}) });
    await ctx.addInitScript((tier) => {
      const set = (k, v) => window.localStorage.setItem(k, v);
      set('tp-intro', '1');
      set('tp-start', JSON.stringify('universe')); // (past the front door)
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
    await page.goto(`${server.base}/?quality=${run.tier}&calibrate=off${args.gpu ? `&gpu=${args.gpu}` : ''}#/deathstar`, { waitUntil: 'domcontentloaded', timeout: 180000 });
    const t0 = Date.now();
    const until = async (what, test) => {
      for (;;) {
        if (await page.evaluate(test)) return;
        if (Date.now() - t0 > 900000) throw new Error(`${run.name}: ${what} never came on`);
        await page.clock.runFor(16);
        await page.waitForTimeout(25);
      }
    };
    await until('the hero', () => Boolean(document.querySelector('.ds-gl canvas[data-on]')));
    const tookMs = Date.now() - t0;
    await page.waitForTimeout(4000);
    // what a frame asked for, in: the frame guard's queue empty three times running
    const settle = async () => {
      let same = 0;
      for (let n = 0; n < 80 && same < 3; n++) {
        await page.waitForTimeout(n ? 60 : 20);
        const pending = await page.evaluate(() => window.__tpGuardPending?.() ?? 0);
        same = pending === 0 ? same + 1 : 0;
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
    const shoot = async (name, box) => {
      await page.waitForTimeout(300);
      const file = join(out, `${run.name}-${name}.png`);
      await page.locator(box).first().screenshot({ path: file, type: 'png', animations: 'disabled', caret: 'hide', timeout: 120000 });
      (report.runs[run.name] ??= { tookMs, shots: {} }).shots[name] = { box };
      console.log(run.name, name);
      shotN++;
    };

    await sync();
    await frames(FRAMES);
    await shoot('hero', '.ds-hero');
    await page.evaluate(() => document.querySelector('.trench-screen')?.scrollIntoView({ block: 'center' }));
    await until('the trench', () => Boolean(document.querySelector('.trench-gl[data-on]') || document.querySelector('canvas.trench-gl')?.dataset.on));
    await page.waitForTimeout(3000);
    await sync();
    await frames(FRAMES);
    await shoot('trench', '.trench-screen');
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
