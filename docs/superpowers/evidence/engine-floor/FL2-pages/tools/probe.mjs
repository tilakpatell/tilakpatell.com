/* global window, document, performance, requestAnimationFrame */
// How the page scenes draw, before and after (lane FL2, the page scenes):
// the contact page's paper plane at each tier, from its first frame on for
// `--seconds`, in a real browser (software GL in the container). For each:
// the time to the plane's first frame, the frames' gaps (p50, p95, worst,
// frames a second) and the WebGL contexts the page made (getContext
// counted: before, the plane's own; after, the runtime's).
//
// `--scene cartridges` does the same with the projects page's cartridges;
// `--scene motifs` the experience page's six motifs: the first brought into
// view for its first frame, then the page scrolled top to bottom over the
// seconds measured, so each comes into view and draws.
// `--scene ambience` (or ambience-travel) with `--theme jedi` (a fan theme;
// the ambience is off at Low, so mid or high): the full-screen scene behind
// the experience (or travel) page, its first frame, then the page scrolled
// with its own scenes drawn over it.
// `--main`: the main thread's script and task time over those seconds too
// (Chrome's Performance counters), and the script a frame.
//
//   node probe.mjs [--root <checkout>] [--tiers low,high] [--seconds 10] [--built] [--scene plane|cartridges|motifs|travel|ambience|ambience-travel] [--theme jedi] [--main]
// (`--built`: the checkout's built site, its dist/, served as the deploy serves it)
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../../../../../../', import.meta.url));
const argv = process.argv.slice(2);
const arg = (k, d) => (argv.includes(`--${k}`) ? argv[argv.indexOf(`--${k}`) + 1] : d);
const root = resolve(arg('root', ROOT));
const tiers = String(arg('tiers', 'low,high')).split(',');
const seconds = Number(arg('seconds', 10));
const built = argv.includes('--built');
// a scene: its page, and its box (useScene's wrap, which carries data-gl)
const SCENES = { plane: { route: '/contact', box: '.paper-plane' }, cartridges: { route: '/projects', box: '.cartridges-stage' }, motifs: { route: '/experience', box: '.motif-3d', scroll: true }, travel: { route: '/travel', box: '.mist-3d, .globe3d, .peace-gl, .akd-gl', scroll: true }, ambience: { route: '/experience', box: '.ambience', count: '.ambience, .motif-3d', scroll: true }, 'ambience-travel': { route: '/travel', box: '.ambience', count: '.ambience, .mist-3d, .globe3d, .peace-gl, .akd-gl', scroll: true } };
const scene = SCENES[arg('scene', 'plane')];
// (a fan theme pinned for the session, as the theme picker does it: the ambience behind the page is a fan theme's)
const theme = arg('theme', null);

const vite = await import('vite');
const server = built
  ? await vite.preview({ root, configFile: join(root, 'vite.config.js'), preview: { host: '127.0.0.1', port: 0 }, logLevel: 'error' })
  : await vite.createServer({ root, configFile: join(root, 'vite.config.js'), cacheDir: join(root, 'node_modules/.vite-probe'), server: { host: '127.0.0.1', port: 0, hmr: false, watch: null, fs: { allow: [root, join(ROOT, 'node_modules')] } }, logLevel: 'error' });
if (!built) await server.listen();
const base = `http://127.0.0.1:${server.httpServer.address().port}`;
const { chromium } = await import('playwright-core');
const { findChromium, angleFor, launchArgs } = await import(join(ROOT, 'scripts/lib/chromium.mjs'));
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM ?? findChromium(), args: launchArgs({ angle: angleFor(), webgpu: false }) });
const q = (xs, p) => xs[Math.min(xs.length - 1, Math.floor(p * xs.length))];
const rows = [];
try {
  for (const tier of tiers) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    await page.addInitScript(([t, pin]) => {
      if (pin) window.sessionStorage.setItem('tp-theme-pin', pin);
      for (const [k, v] of [['tp-intro', '1'], ['tp-start', '"classic"'], ['tp-sound', 'off'], ['tp-tour', 'skipped'], ['tp-3d', 'on'], ['tp-quality', t]]) window.localStorage.setItem(k, v);
      window.__contexts = 0;
      const get = window.HTMLCanvasElement.prototype.getContext;
      window.HTMLCanvasElement.prototype.getContext = function (kind, ...rest) {
        const c = get.call(this, kind, ...rest);
        if (/webgl/.test(kind) && c && !this.__counted) {
          this.__counted = true;
          window.__contexts++;
        }
        return c;
      };
    }, [tier, theme]);
    const t0 = Date.now();
    await page.goto(`${base}/?quality=${tier}&calibrate=off#${scene.route}`, { waitUntil: 'domcontentloaded', timeout: 180000 });
    // (a scene below the fold is brought into view at once, and waited for there)
    await page.waitForFunction(
      ([box, scroll]) => {
        const b = document.querySelector(box);
        if (scroll) b?.scrollIntoView({ block: 'center' });
        return b?.dataset.gl === 'on';
      },
      [scene.box, Boolean(scene.scroll)],
      { timeout: 180000, polling: 100 },
    );
    const ready = Date.now() - t0;
    // (`--main`: the main thread's script and task time over the seconds measured, Chrome's own counters)
    const cdp = argv.includes('--main') ? await page.context().newCDPSession(page) : null;
    const counters = async () => Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map((m) => [m.name, m.value]));
    if (cdp) await cdp.send('Performance.enable');
    const m0 = cdp ? await counters() : null;
    const gaps = await page.evaluate(
      ([ms, scroll]) =>
        new Promise((done) => {
          const out = [];
          let last = 0;
          const start = performance.now();
          const end = start + ms;
          const height = document.documentElement.scrollHeight - window.innerHeight;
          if (scroll) window.scrollTo(0, 0);
          const beat = (now) => {
            if (last) out.push(now - last);
            last = now;
            if (scroll) window.scrollTo(0, Math.min(1, (now - start) / ms) * height);
            if (now < end) requestAnimationFrame(beat);
            else done(out);
          };
          requestAnimationFrame(beat);
        }),
      [seconds * 1000, Boolean(scene.scroll)],
    );
    const m1 = cdp ? await counters() : null;
    const main = cdp ? { script: Math.round((m1.ScriptDuration - m0.ScriptDuration) * 1000), task: Math.round((m1.TaskDuration - m0.TaskDuration) * 1000) } : null;
    const contexts = await page.evaluate(() => window.__contexts);
    const drawn = await page.evaluate((box) => [...document.querySelectorAll(box)].filter((b) => b.dataset.gl === 'on').length, scene.count ?? scene.box);
    const s = [...gaps].sort((a, b) => a - b);
    rows.push({ tier, ready, frames: gaps.length, fps: +(gaps.length / seconds).toFixed(1), p50: +q(s, 0.5).toFixed(1), p95: +q(s, 0.95).toFixed(1), worst: +s[s.length - 1].toFixed(1), contexts, drawn, main });
    await page.close();
  }
} finally {
  await browser.close();
  await (server.close?.() ?? server.httpServer.close());
}
console.log('| tier | first frame (ms) | frames | a second | p50 (ms) | p95 (ms) | worst (ms) | WebGL contexts | boxes drawn |');
console.log('| --- | --- | --- | --- | --- | --- | --- | --- | --- |');
for (const r of rows) console.log(`| ${r.tier} | ${r.ready} | ${r.frames} | ${r.fps} | ${r.p50} | ${r.p95} | ${r.worst} | ${r.contexts} | ${r.drawn} |`);
for (const r of rows) if (r.main) console.log(`${r.tier}: main thread over ${seconds} s, script ${r.main.script} ms, tasks ${r.main.task} ms; script a frame ${(r.main.script / Math.max(1, r.frames)).toFixed(1)} ms`);
process.exit(0);
