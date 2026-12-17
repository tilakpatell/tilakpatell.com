/* global window, document, getComputedStyle, innerWidth, innerHeight */
// Every screen of the game that is not a fight, as it is on main, in every state it can be in, shot and counted: the
// game UX and UI lane’s audit (the owner, 17 December 2026: “the current UX ui sucks sitewide anyways”; the
// evidence: docs/superpowers/evidence/game-ui/README.md; the part of the map: docs/architecture/game-ui.md). A
// surface a sheet of the audit, a driver a surface under scripts/lib/game-ui/surfaces/, its states named in
// scripts/lib/game-ui/plan.mjs. It builds on the combat UI lane’s runner and changes none of it: the page’s reader,
// the hold and the plate (scripts/lib/combat-ui/page.mjs, through install({ roots }) with this lane’s roots), the
// count (scripts/lib/hud-census.mjs) and the contact sheet (scripts/lib/combat-ui/sheet.mjs). Beside the census, the
// five counts this lane needs are worked out from the same rows (scripts/lib/game-ui/counts.mjs): the controls and
// those under the hit floor, the deepest nesting of frames, the corners and borders, the lowest contrast on a sheet,
// and a sheet’s share of the screen.
//
// Each state is shot twice with no frame drawn between: as a player sees it, and as a plate with every element hidden.
// No state is shot on trust: a driver waits until the page itself says the state holds (an element, a dev hook’s
// answer), and a state that cannot be reached in software GL, or does not exist on main, is written absent with its
// reason. A change is also shot as a strip of six frames on a clock the script steps (scripts/lib/game-ui/clock.mjs:
// 0, 50, 100, 150, 250 and 400 ms after the cause; for a thing that lasts, its last frame and the frame after), and
// once more with motion reduced, where each must be a cut.
//
// Here (software GL: layout and behaviour, never looks or a frame’s time):
//   node scripts/game-ui-shots.mjs --serve [--surfaces esc-menu,notices,ways-in,flying,on-foot,kit,calm]
//     [--sizes 1920x1080,1180x820t,820x1180t,3840x2160] [--hands keys,pad] [--quality low] [--motion off]
//     [--only tab-,open] [--out lab/game-ui-shots] [--tag before] [--port 5173] [--patience 1]
//   (--serve starts a dev server of its own, hot reload off; else one is expected up on --port. A size ending in t is a
//   tablet by touch, shot by touch alone; a desk is shot by --hands, a pad being a standard controller put in
//   navigator.getGamepads)
//   node scripts/game-ui-shots.mjs --plan      (the surfaces and their states; nothing opened)
//   node scripts/game-ui-shots.mjs --recount --out <a run’s folder>   (its count made again from the rows each picture
//     kept, <picture>.rows.json; nothing opened)
//   node scripts/game-ui-shots.mjs --sheets --out <a run’s folder>    (its contact sheets, WebPs and census.md made again
//     from its report, for a run stopped before its end; nothing opened)
//
// Writes, under OUT: <surface>/<nnn>-<state>-<size>-<quality>[-<hands>][-t<ms>][-reduced][-<tag>][-plate].png;
// game-ui-shots.json (each picture: what the page said, the census, the five counts; the absent states with their
// reasons; the notes; each run’s page errors); census.md (the counts as tables); sheets/<surface>-<size>-<hands>.webp
// (a contact sheet under 1 MB); webp/… (each picture as a WebP under 1 MB, for the pictures’ branch).
// Exit 1 only if a surface failed to open or a run threw; an absent state is not a failure.
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';
import { findChromium } from './lib/chromium.mjs';
import { PAD_SCRIPT } from './lib/dock-walk.mjs';
import { census } from './lib/hud-census.mjs';
import { install } from './lib/combat-ui/page.mjs';
import { sheet, webp } from './lib/combat-ui/sheet.mjs';
import { counts } from './lib/game-ui/counts.mjs';
import { installClock } from './lib/game-ui/clock.mjs';
import { tableOf } from './lib/game-ui/table.mjs';
import { SURFACES, handsFor, parseArgs, planned, shotName, sizeOf, stripTimes } from './lib/game-ui/plan.mjs';

const argv = process.argv.slice(2);
if (argv.includes('--plan')) {
  for (const s of SURFACES) {
    console.log(`\nsheet ${s.sheet}, ${s.id}: ${s.what}`);
    for (const t of s.states) console.log(`  ${t.id}${t.strip ? ' (a strip)' : ''}: ${t.what}`);
  }
  process.exit(0);
}
const opts = parseArgs(argv, process.env);
// --recount: a run’s count made again from the rows it kept (OUT’s or --out’s), nothing opened
if (argv.includes('--recount')) {
  const { readFileSync, existsSync } = await import('node:fs');
  const at = join(opts.out, 'game-ui-shots.json');
  const r = JSON.parse(readFileSync(at, 'utf8'));
  let made = 0;
  for (const p of r.pictures) {
    const file = join(opts.out, p.picture.replace(/\.png$/, '.rows.json'));
    if (!existsSync(file)) continue;
    const rows = JSON.parse(readFileSync(file, 'utf8'));
    const view = sizeOf(p.size);
    const five = counts(rows, view, p.base);
    p.census = census(rows, view);
    p.counts = { ...five, contrast: { ...five.contrast, runs: five.contrast.runs.slice(0, 8) } };
    made++;
  }
  writeFileSync(at, JSON.stringify(r, null, 2));
  console.log(`${made} of ${r.pictures.length} pictures counted again from their rows`);
  process.exit(0);
}
// --sheets: a run’s contact sheets, WebPs and tables made again from its report (a run stopped before its end has
// none), nothing opened
if (argv.includes('--sheets')) {
  const { readFileSync } = await import('node:fs');
  await finish(JSON.parse(readFileSync(join(opts.out, 'game-ui-shots.json'), 'utf8')));
  process.exit(0);
}
const ROOT = fileURLToPath(new URL('..', import.meta.url));
const url = (process.env.BASE || `http://127.0.0.1:${opts.port}`).replace(/\/$/, '');
const server =
  opts.serve && !process.env.BASE
    ? await (await import(pathToFileURL(join(ROOT, 'node_modules/vite/dist/node/index.js')).href)).createServer({ root: ROOT, server: { host: '127.0.0.1', port: opts.port, strictPort: true, hmr: false, watch: null }, logLevel: 'error' })
    : null;
if (server) await server.listen();
mkdirSync(opts.out, { recursive: true });
const report = { made: new Date().toISOString(), args: argv.join(' '), sizes: opts.sizes, quality: opts.quality, gl: 'software (SwiftShader): layout and behaviour, never looks or a frame’s time', pictures: [], absent: [], notes: [], runs: [] };
const save = () => writeFileSync(join(opts.out, 'game-ui-shots.json'), JSON.stringify(report, null, 2));
let failed = 0;
const SWIFT = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl', '--js-flags=--max-old-space-size=4096'];
// the saves the checks seed (the brief: the launch skipped, the universe first, the tour skipped, online off, the
// world gate never asking, software GL allowed, sound off)
export const SEED = { 'tp-intro': '1', 'tp-start': '"universe"', 'tp-tour': '"skipped"', 'tp-universe-ship': '"falcon"', 'tp-universe-online': '"off"', 'tp-worlds': '"load"', 'tp-software': '"on"', 'tp-sound': 'off', 'tp-3d': 'on' };
// this lane’s roots, tried before the fights’ own, so a row names the sheet it hangs from
const ROOTS = ['.pause-menu', '.universe-pause', '.settings-sheet', '.guide', '.palette', '.toast', '.hud-toast', '.launch', '.universe-loading', '.loading-veil', '.world-gate', '.view-way', '.ground-menu', '.foot-hint', '.hm-root'];

async function shootSurface(surface, size, quality, hands) {
  const view = sizeOf(size);
  const mod = await import(pathToFileURL(join(ROOT, 'scripts/lib/game-ui/surfaces', `${surface}.mjs`)).href);
  const run = { surface, size, quality, hands, errors: [], opened: false };
  report.runs.push(run);
  let n = 0;
  let page = null;
  const browsers = [];
  const ctx = {
    url,
    view,
    size,
    quality,
    hands,
    patience: opts.patience,
    want: (prefix) => !opts.only.length || opts.only.some((o) => o.startsWith(prefix) || prefix.startsWith(o)),
    // a page opened at `route` (a hash route, '/' for the launch) with the seed and `store` over it; `session`: the
    // session store; `reduced`: motion reduced from the first frame; `wait`: what the page must say before it is used
    async open(route, { store = {}, session = { 'tp-gl-anyway': 'true' }, reduced = false, wait = null, viewport = null } = {}) {
      const browser = await chromium.launch({ executablePath: findChromium(), args: SWIFT });
      browsers.push(browser);
      const vp = viewport ?? view;
      const c = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, reducedMotion: reduced ? 'reduce' : 'no-preference', ...(vp.touch ? { deviceScaleFactor: 1, hasTouch: true, isMobile: true } : {}) });
      await c.addInitScript(
        ([s, ss, q]) => {
          for (const [k, v] of Object.entries(s)) if (v === null) window.localStorage.removeItem(k);
          else window.localStorage.setItem(k, v);
          for (const [k, v] of Object.entries(ss)) window.sessionStorage.setItem(k, v);
          window.localStorage.setItem('tp-quality', q);
          window.__tpKeepFrames = true;
        },
        [{ ...SEED, ...store }, session, quality],
      );
      if (hands === 'pad') await c.addInitScript(PAD_SCRIPT);
      page = await c.newPage();
      run.errors = [];
      page.on('pageerror', (e) => run.errors.push(String(e.message ?? e).slice(0, 200)));
      const sep = route.startsWith('#') ? `/?quality=${quality}` : '';
      await page.goto(`${url}${sep}${route}`, { waitUntil: 'domcontentloaded', timeout: 180000 });
      if (wait) await page.waitForFunction(wait, null, { timeout: 600000 * opts.patience, polling: 500 });
      await page.evaluate(install, { roots: ROOTS });
      await page.evaluate(installClock);
      if (hands === 'pad') await page.evaluate(() => window.dispatchEvent(new Event('gamepadconnected')));
      run.opened = true;
      return page;
    },
    page: () => page,
    closeAll: async () => Promise.all(browsers.splice(0).map((b) => b.close().catch(() => {}))),
    until: (fn, arg, ms = 20000) => page.waitForFunction(fn, arg, { timeout: ms * opts.patience, polling: 100 }).then(() => true, () => false),
    settle: (ms) => page.waitForTimeout(ms * opts.patience),
    // a pad’s button, pressed and let go (the standard mapping: A 0, B 1, X 2, Y 3, LB 4, RB 5, Start 9, the D-pad 12 to 15),
    // held long enough for a frame in software GL to read it (the page reads the pad once a frame)
    async pad(i, ms = 700) {
      await page.evaluate((b) => Object.assign(window.__checkPad.buttons[b], { pressed: true, value: 1 }), i);
      await page.waitForTimeout(ms);
      await page.evaluate((b) => Object.assign(window.__checkPad.buttons[b], { pressed: false, value: 0 }), i);
    },
    // a state: the picture and its plate, no frame drawn between; what the page said, the census, the five counts.
    // `holds`: the page’s word that the state still held once the picture was taken (asked again after it); a picture
    // it held for is kept, one it did not is thrown away and the state written absent (a picture in software GL takes
    // a second or more, and a passing state can be gone by its end)
    async shot(state, said = () => null, extra = {}, holds = null) {
      n++;
      if (!planned(surface, state)) report.notes.push({ surface, size, hands, text: `shot a state the plan does not name: ${state}` });
      if (opts.only.length && !opts.only.some((o) => state.startsWith(o))) return;
      const name = shotName({ surface, n, state, size, quality, hands, tag: opts.tag, frame: extra.frame ?? null, reduced: extra.reduced ?? false });
      const plateName = name.replace(/\.png$/, '-plate.png');
      mkdirSync(join(opts.out, surface), { recursive: true });
      await page.evaluate(() => window.__cu.hold());
      try {
        const before = await page.evaluate(() => window.__cu.drawn());
        await page.screenshot({ path: join(opts.out, name), timeout: 180000 });
        if (holds && !(await page.evaluate(holds).catch(() => false))) {
          rmSync(join(opts.out, name), { force: true });
          ctx.absent(state, 'it was gone by the time its picture was taken (the page no longer said it held)');
          return;
        }
        const rows = await page.evaluate(() => window.__cu.read());
        // (the ground under every box: black where a scene’s canvas covers the screen, the dark of the picture; else the
        // page’s own background, the body’s, else the root’s, else clear and so black)
        const base = await page.evaluate(() =>
          [...document.querySelectorAll('canvas')].some((c) => { const r = c.getBoundingClientRect(); return r.width * r.height >= innerWidth * innerHeight * 0.25 && getComputedStyle(c).visibility !== 'hidden'; })
            ? 'rgb(0, 0, 0)'
            : ([document.body, document.documentElement].map((e) => getComputedStyle(e).backgroundColor).find((c) => c && c !== 'transparent' && !/rgba\([^)]*,\s*0\)$/.test(c)) ?? 'rgb(0, 0, 0)'),
        );
        const says = await page.evaluate(said).catch((e) => ({ error: String(e?.message ?? e).slice(0, 120) }));
        await page.evaluate(() => window.__cu.plate());
        await page.screenshot({ path: join(opts.out, plateName), timeout: 180000 });
        await page.evaluate(() => window.__cu.unplate());
        const after = await page.evaluate(() => window.__cu.drawn());
        // (the rows kept beside the picture, so a count changed later is run again without a browser: --recount)
        writeFileSync(join(opts.out, name.replace(/\.png$/, '.rows.json')), JSON.stringify(rows));
        const count = census(rows, view);
        const five = counts(rows, view, base);
        report.pictures.push({ surface, state, size, quality, hands, picture: name, plate: plateName, base, held: before === after, said: says, census: count, counts: { ...five, contrast: { ...five.contrast, runs: five.contrast.runs.slice(0, 8) } }, ...extra });
        console.log(`${name}  cover ${(count.cover * 100).toFixed(1)}%  words ${count.words}  controls ${five.controls.count} (${five.controls.under.length} small)  nest ${five.nesting}  contrast ${five.contrast.lowest ?? '–'}`);
      } finally {
        await page.evaluate(() => window.__cu.release());
      }
      save();
    },
    // a strip: `cause` done, then each frame of the clock shot; `lasts`: ms a lasting thing is up (its last frame and
    // the frame after are shot by the wall)
    async strip(state, cause, { said = () => null, lasts = 0, reduced = false } = {}) {
      if (opts.only.length && !opts.only.some((o) => state.startsWith(o))) return;
      if (!opts.motion) return ctx.absent(state, 'motion off for this run (--motion off)');
      await page.evaluate(() => window.__guxClock.cause());
      await cause();
      const t0 = Date.now();
      n++; // (a strip’s frames share one number)
      for (const t of stripTimes(lasts)) {
        if (t > 400) {
          // a thing that lasts: the wall’s clock, its animations let go
          await page.evaluate(() => window.__guxClock.release());
          const wait = t - (Date.now() - t0);
          if (wait > 0) await page.waitForTimeout(wait);
        } else await page.evaluate((ms) => window.__guxClock.at(ms), t);
        n--;
        await ctx.shot(state, said, { frame: t, reduced });
      }
      await page.evaluate(() => window.__guxClock.release());
    },
    absent(state, why) {
      if (opts.only.length && !opts.only.some((o) => state.startsWith(o))) return;
      report.absent.push({ surface, state, size, quality, hands, why });
      console.log(`absent ${surface} ${state} ${size} ${hands}: ${why}`);
      save();
    },
    note(text) {
      report.notes.push({ surface, size, hands, text });
      console.log(`note ${surface}: ${text}`);
      save();
    },
  };
  try {
    await mod.run(ctx);
  } catch (e) {
    failed++;
    run.failed = String(e?.message ?? e).slice(0, 400);
    console.log(`FAIL ${surface} ${size} ${hands}: ${run.failed}`);
    if (page) await page.screenshot({ path: join(opts.out, `failed-${surface}-${size}-${hands}.png`) }).catch(() => {});
  } finally {
    await ctx.closeAll();
  }
  save();
}

async function finish(report) {
  // the sheets, a surface, size and hands each; each picture as a WebP under 1 MB
  mkdirSync(join(opts.out, 'sheets'), { recursive: true });
  const pct = (v) => `${(v * 100).toFixed(1)}%`;
  const groups = new Map();
  for (const p of report.pictures) {
    const k = `${p.surface}-${p.size}-${p.quality}-${p.hands}`;
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(p);
  }
  for (const [k, these] of groups) {
    const v = sizeOf(these[0].size);
    const file = join(opts.out, 'sheets', `${k}${opts.tag ? `-${opts.tag}` : ''}.webp`);
    const tiles = these.map((p) => ({ picture: join(opts.out, p.picture), plate: join(opts.out, p.plate), label: `${p.state}${p.frame != null ? ` t${p.frame}` : ''}${p.reduced ? ' reduced' : ''}`, note: `cover ${pct(p.census.cover)} · words ${p.census.words} · controls ${p.counts.controls.count}/${p.counts.controls.under.length} small · nest ${p.counts.nesting} · contrast ${p.counts.contrast.lowest ?? '–'}` }));
    const made = await sheet(tiles, file, { cols: v.width < v.height ? 4 : 3 }).catch((e) => ({ bytes: 0, error: String(e.message ?? e) }));
    console.log(`sheet ${file}: ${(made.bytes / 1e3).toFixed(0)} kB${made.error ? ` (${made.error})` : ''}`);
    for (const p of these)
      for (const f of [p.picture, p.plate]) {
        const to = join(opts.out, 'webp', f.replace(/\.png$/, '.webp'));
        mkdirSync(dirname(to), { recursive: true });
        await webp(join(opts.out, f), to).catch(() => {});
      }
  }
  const md = [];
  for (const [k, these] of groups) md.push(`#### ${k}`, '', tableOf(these), '');
  if (report.absent.length) md.push('#### Absent', '', ...report.absent.map((a) => `- ${a.surface} ${a.state} (${a.size}, ${a.hands}): ${a.why}`), '');
  writeFileSync(join(opts.out, 'census.md'), md.join('\n'));
}

for (const surface of opts.surfaces) for (const quality of opts.quality) for (const size of opts.sizes) for (const hands of handsFor(size, opts.hands)) await shootSurface(surface, size, quality, hands);

await finish(report);
save();
console.log(`${report.pictures.length} pictures, ${report.absent.length} states absent, ${failed} runs failed`);
await server?.close();
process.exit(failed ? 1 : 0);
