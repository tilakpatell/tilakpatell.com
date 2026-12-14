/* global window, document */
// Lane FL2’s “a repair changes no pixel” for the page scenes, whose before
// draws each on a renderer and a loop of its own (lib/three/useScene) and
// whose after draws them as views of the pages’ world (runtime/pageWorld.js,
// runtime/usePageScene.js). The Death Star’s shooter
// (../../FL2-deathstar/tools/ds-shots.mjs), the same way on both: the
// page’s clock installed and paused, Math.random a seeded sequence, the page
// stepped 16 ms a frame, and before each shot’s frames the page’s time put
// at one moment and the sequence started again.
//
// The runs: Low and High on a desktop (`?quality=`), the scene in flight and
// still (reduced motion: one frame, the same every time); a phone’s width,
// with 3D turned on and on Auto (where a handheld keeps the scene on its own
// renderer, usePageScene’s `onRuntimeHere`, and Auto has no 3D at all).
// The shots: each scene’s box, `--scenes` (the paper plane on /contact so
// far, the cartridges on /projects, the six motifs on /experience: `--scenes motifs` for all six, and the travel page's mist, globe, lamplight and Akshardham: `--scenes travel`; the ambience behind the pages, four families of it: `--scenes ambience`, not on Low). Lossless PNGs; `--compare` counts every pixel that differs at all.
//
//   node pages-shots.mjs --ref origin/main --out <dir> [--runs low,high,low-still,phone-on,phone-auto] [--frames 40]
//   node pages-shots.mjs --out <dir> ...                 (this checkout)
//   node pages-shots.mjs --root <checkout> --out <dir>   (another, as it stands)
//   node pages-shots.mjs --compare <dirA> <dirB>
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../../../../../../', import.meta.url));
const CLOCK = new Date('2026-12-06T12:00:00Z');
const SYNC = 600000; // ms of the page's time the first shot's frames start at; each after, a minute on
const PHONE_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';
// a scene: its page, its box, and what says it has drawn (useScene's data-gl)
const SCENES = { plane: { route: '/contact', box: '.paper-plane' }, cartridges: { route: '/projects', box: '.cartridges-stage' } };
// the experience page's six motifs, one a role down the page (src/data/roles.js's order): the nth box,
// scrolled to before it's waited for (a scene is made near the viewport, its entrance started on screen)
['capacity', 'roadmap', 'stream', 'spectrum', 'heatmap', 'graph'].forEach((m, nth) => (SCENES[`motif-${m}`] = { route: '/experience', box: '.motif-3d', nth }));
// the travel page's four: the mist over the hero and over the band, the globe, the lamplight, Akshardham
Object.assign(SCENES, {
  'travel-mist-hero': { route: '/travel', box: '.mist-3d', nth: 0 },
  'travel-mist-band': { route: '/travel', box: '.mist-3d', nth: 1 },
  // (each brought into view, as the nth box is: below the fold it isn't made)
  'travel-globe': { route: '/travel', box: '.globe3d', nth: 0 },
  'travel-lamplight': { route: '/travel', box: '.peace-gl', nth: 0 },
  'travel-akd': { route: '/travel', box: '.akd-gl', nth: 0 },
});
// the ambience behind the pages, a fan theme's (pinned for the session, as the theme picker does): four of its ten families, on the résumé (a page with no scene of its own)
for (const [family, pin] of [['starwars', 'jedi'], ['stark', 'stark'], ['dunder', 'dunder'], ['middleearth', 'shire']]) SCENES[`ambience-${family}`] = { route: '/resume', box: '.ambience', pin };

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
const names = String(args.runs ?? 'low,high,low-still,high-still,phone-on,phone-auto').split(',').filter(Boolean);
const GROUPS = { motifs: 'motif-', travel: 'travel-', ambience: 'ambience-' };
const scenes = String(args.scenes ?? Object.keys(SCENES).join(','))
  .split(',')
  .flatMap((n) => (GROUPS[n] ? Object.keys(SCENES).filter((k) => k.startsWith(GROUPS[n])) : [n]))
  .filter(Boolean);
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
  wt = mkdtempSync(join(tmpdir(), 'pages-shots-'));
  rmSync(wt, { recursive: true, force: true });
  execFileSync('git', ['worktree', 'add', '--detach', wt, args.ref], { cwd: ROOT, stdio: 'ignore' });
  symlinkSync(join(ROOT, 'node_modules'), join(wt, 'node_modules'));
  root = wt;
}
const sha = execFileSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: root }).toString().trim();
const server = await serve(root, join(tmpdir(), `pages-shots-vite-${sha}`));
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM ?? findChromium(), args: [...launchArgs({ angle: angleFor(), webgpu: false }), '--js-flags=--max-old-space-size=4096'] });
const report = { sha, ref: args.ref ?? 'HEAD', clock: CLOCK.toISOString(), frames: FRAMES, runs: {} };

// a run's name: low | high, -still for reduced motion; phone-on | phone-auto
const runs = names.map((name) => ({ name, phone: name.startsWith('phone'), tier: name.startsWith('phone') ? null : name.split('-')[0], still: name.endsWith('-still'), three: name === 'phone-auto' ? null : 'on' }));

try {
  for (const run of runs) {
    const viewport = run.phone ? { width: 390, height: 844 } : { width: 1280, height: 800 };
    const ctx = await browser.newContext({ viewport, deviceScaleFactor: 1, reducedMotion: run.still ? 'reduce' : 'no-preference', ...(run.phone ? { hasTouch: true, isMobile: true, userAgent: PHONE_UA } : {}) });
    await ctx.addInitScript(({ tier, three }) => {
      const set = (k, v) => window.localStorage.setItem(k, v);
      set('tp-intro', '1');
      set('tp-start', JSON.stringify('classic')); // (past the front door, to the pages)
      set('tp-sound', 'off');
      set('tp-tour', 'skipped');
      if (tier) set('tp-quality', tier);
      if (three) set('tp-3d', three);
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
    }, { tier: run.tier, three: run.three });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message.split('\n')[0]));
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text().slice(0, 200)));
    await page.clock.install({ time: CLOCK });
    await page.clock.pauseAt(new Date(CLOCK.getTime() + 1000));
    const t0 = Date.now();
    const until = async (what, test, arg) => {
      for (;;) {
        if (await page.evaluate(test, arg)) return true;
        if (Date.now() - t0 > 300000) {
          console.log(`${run.name}: ${what} never came on`);
          return false;
        }
        await page.clock.runFor(16);
        await page.waitForTimeout(25);
      }
    };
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
    for (const name of scenes) {
      const scene = SCENES[name];
      const url = `${server.base}/${run.tier ? `?quality=${run.tier}&calibrate=off` : ''}#${scene.route}`;
      await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 180000 });
      // (a theme pinned, then the page loaded again: the theme's read as the page starts)
      if (scene.pin) {
        await page.evaluate((pin) => window.sessionStorage.setItem('tp-theme-pin', pin), scene.pin);
        await page.reload({ waitUntil: 'domcontentloaded', timeout: 180000 });
      }
      // (Auto on a phone has no 3D: the box as the page leaves it)
      // (without 3D the page may leave the box out: ten seconds of the page's
      // time stepped, and the window shot, where the box would have been if it's there)
      let drawn = false;
      const at = { box: scene.box, nth: scene.nth ?? 0 };
      if (scene.nth != null) {
        await until(`${name}'s box`, ({ box, nth }) => document.querySelectorAll(box).length > nth, at);
        await page.evaluate(({ box, nth }) => document.querySelectorAll(box)[nth]?.scrollIntoView({ block: 'center' }), at); // (none without 3D, as the globe's)
      }
      if (run.three) drawn = await until(name, ({ box, nth }) => document.querySelectorAll(box)[nth]?.dataset.gl === 'on', at);
      else {
        for (let i = 0; i < 400; i++) {
          await page.clock.runFor(25);
          if (i % 20 === 0) await page.waitForTimeout(50);
        }
        await page.evaluate(({ box, nth }) => document.querySelectorAll(box)[nth]?.scrollIntoView({ block: 'center' }), at);
      }
      const tookMs = Date.now() - t0;
      await page.waitForTimeout(3000);
      await sync();
      await frames(FRAMES);
      await page.waitForTimeout(300);
      const file = join(out, `${run.name}-${name}.png`);
      // (a box that never drew may be hidden till it does, as the globe's is: no picture of it, and the report says so)
      if (run.three && !drawn) console.log(run.name, name, 'no shot: never drawn');
      else if (run.three) await page.locator(scene.box).nth(at.nth).screenshot({ path: file, type: 'png', animations: 'disabled', caret: 'hide', timeout: 120000 });
      else await page.screenshot({ path: file, type: 'png', animations: 'disabled', caret: 'hide', timeout: 120000 });
      const canvases = await page.evaluate(({ box, nth }) => document.querySelectorAll(box)[nth]?.querySelectorAll('canvas').length ?? 0, at);
      (report.runs[run.name] ??= { shots: {} }).shots[name] = { box: scene.box, drawn, tookMs, canvases };
      console.log(run.name, name, drawn ? 'drawn' : 'not drawn', `${canvases} canvas(es)`);
      shotN++;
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
