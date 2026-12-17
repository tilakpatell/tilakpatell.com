/* global window, document */
// Every screen a visitor meets at a station, in every state it can be in, shot and counted by one script: the space
// stations lane’s UX audit (the owner, 17 December 2026: “the UX for space stations suck”; the evidence:
// docs/superpowers/evidence/space-stations/README.md). Each surface opens its station through the hooks and helpers
// the stations’ own checks use and walks a fixed, named list of states (scripts/lib/stations-ux/plan.mjs; a driver a
// surface under scripts/lib/stations-ux/surfaces/). Each state is shot twice with no frame drawn between: as a
// visitor sees it, and as a plate with the interface hidden, for a design to be laid over (scripts/lib/stations-ux/
// page.mjs); what the page said is written beside it word for word, with every control and its box; at a sheet, the
// order its controls are reached in by the keys alone, a controller alone, and whether each is a finger's size; each
// journey as numbers (scripts/lib/stations-ux/journey.mjs).
//
// It changes nothing in the site and re-implements no journey. A state that cannot be reached here, or does not
// exist on main, is written as absent with its reason; nothing is staged to look like a state it is not.
//
// Here (software GL shows layout, flow, words and counts; never looks or frame times):
//   node scripts/stations-ux-shots.mjs --serve [--surfaces home-approach,home-inside,dock-approach,dock-inside,galaxy-port,menus,refused,phones]
//     [--stations home,experience,projects,resume,contact,terminal] [--sizes 1920x1080,1366x768,1180x820t,820x1180t]
//     [--hands keys,pad] [--part where] [--quality low] [--out lab/stations-ux-shots] [--tag before] [--port 5173] [--patience 1]
//   (a size ending in t is a tablet by touch, its hands a finger; the others' hands are --hands; --serve starts a dev
//   server of its own with hot reload off, else one is expected up on --port)
//   node scripts/stations-ux-shots.mjs --check [--out <a run's folder> | --report <its json>]   (the gate: the design's
//     budgets, scripts/lib/stations-ux/check.mjs; nothing opened)
//   node scripts/stations-ux-shots.mjs --plan    (the surfaces and their states, and what is known absent; nothing opened)
//
// On the owner’s desktop (its RTX 5090; the lane’s manager starts it, scripts/desktop/README.md; the runner serves the
// dev server on 5173 and sets OUT):
//   node scripts/desktop/proof.mjs script --ref claude/stations-ux-shots --script stations-ux-shots --args "--quality ultra --sizes 3840x2160,1920x1080"
//   node scripts/desktop/proof.mjs script --ref claude/stations-ux-shots --script stations-ux-shots --args "--quality low --sizes 3840x2160,1920x1080"
//
// Writes, under OUT: <surface>/<nn>-<state>-<size>-<quality>[-<hands>][-<tag>][-plate].png; stations-ux-shots.json
// (for each picture what the page said, its controls, its sheet's reach; the absent states with their reasons; the
// journeys; the notes; each run's page errors); journeys.md (the journeys as a table).
// Exit 1 only if a surface failed to open or a run threw; an absent state is not a failure.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';
import { adapterFor, angleFor, findChromium, launchArgs } from './lib/chromium.mjs';
import { PAD_SCRIPT, handsFor } from './lib/dock-walk.mjs';
import { FAMILIES, SURFACES, absentAtStart, parseArgs, shotName, sizeOf } from './lib/stations-ux/plan.mjs';
import { tableOf } from './lib/combat-ui/plan.mjs';
import { journey, namesOf, promptKey, summarise } from './lib/stations-ux/journey.mjs';
import { STATION_ROOTS, install } from './lib/stations-ux/page.mjs';
import { install as installCount } from './lib/combat-ui/page.mjs';
import { census } from './lib/hud-census.mjs';
import { sheet, webp } from './lib/combat-ui/sheet.mjs';

const argv = process.argv.slice(2);
if (argv.includes('--plan')) {
  for (const s of SURFACES) {
    console.log(`\n${s.id}: ${s.what} (hands: ${s.hands.join(', ')})`);
    for (const t of s.states) console.log(`  ${t.id}${t.each ? ` (each ${t.each})` : ''}: ${t.what}`);
  }
  console.log('\nknown absent:');
  for (const a of absentAtStart()) console.log(`  ${a.surface} ${a.state}: ${a.why}`);
  process.exit(0);
}
const opts = parseArgs(argv, process.env);
// --check: a run's report held to the journey's design (scripts/lib/stations-ux/check.mjs), nothing opened; the
// report is OUT's (or --out's) stations-ux-shots.json, or --report's. Exit 1 on a failure; a rule over today is
// pending till its piece lands, and one pending that passes everywhere is named to come off the list.
if (argv.includes('--check')) {
  const { check } = await import(pathToFileURL(join(fileURLToPath(new URL('.', import.meta.url)), 'lib/stations-ux/check.mjs')).href);
  const at = argv.includes('--report') ? argv[argv.indexOf('--report') + 1] : join(opts.out, 'stations-ux-shots.json');
  const r = check(JSON.parse(readFileSync(at, 'utf8')));
  for (const f of r.failures) console.log(`FAIL ${f.rule} ${f.state}: ${f.value} (most ${f.most})`);
  for (const f of r.pending) console.log(`pending ${f.rule} ${f.state}: ${f.value} (most ${f.most})`);
  if (r.cleared.length) console.log(`under budget everywhere now, to come off PENDING: ${r.cleared.join(', ')}`);
  console.log(`${r.checked} checked, ${r.failures.length} failed, ${r.pending.length} pending`);
  process.exit(r.failures.length ? 1 : 0);
}
// (on the owner's desktop the runner serves the site at BASE and gives its own browser as CHROME: both read here, a
// dev server and the container's Chromium only when they are not set; scripts/desktop/README.md, “Proofs on the
// desktop's GPU”)
if (process.env.CHROME && !process.env.CHROMIUM) process.env.CHROMIUM = process.env.CHROME;
const url = (process.env.BASE || `http://127.0.0.1:${opts.port}`).replace(/\/$/, '');
const ROOT = fileURLToPath(new URL('..', import.meta.url));
const server = opts.serve && !process.env.BASE
  ? await (await import(pathToFileURL(join(ROOT, 'node_modules/vite/dist/node/index.js')).href)).createServer({ root: ROOT, server: { host: '127.0.0.1', port: opts.port, strictPort: true, hmr: false, watch: null }, logLevel: 'error' })
  : null;
if (server) await server.listen();
mkdirSync(opts.out, { recursive: true });
const report = { made: new Date().toISOString(), args: argv.join(' '), sizes: opts.sizes, quality: opts.quality, pictures: [], absent: [], journeys: [], notes: [], lies: [], skips: [], esc: [], runs: [] };
const known = absentAtStart();
let failed = 0;
const save = () => writeFileSync(join(opts.out, 'stations-ux-shots.json'), JSON.stringify(report, null, 2));

// the keys each hand presses for what a visitor does at a station (the guide's own: src/components/guide/pages.js)
const NAMES = {
  keys: { board: 'E', list: 'L', back: 'Esc', screen: 'R', view: 'P', menu: 'Esc', next: 'Tab', pick: 'Enter' },
  pad: { board: 'X', list: 'B', back: 'B', screen: 'X', view: 'Y', menu: 'Start', next: 'D-pad down', pick: 'A' },
  touch: { board: 'the Board button', list: 'the things-to-do chip', back: 'the close button', screen: 'the Board button', view: 'the View button', menu: 'the menu button' },
};
const KEYS = { list: 'l', screen: 'r' };
const PAD = { list: 1, screen: 2 };
const TAPS = { list: '.home-do-chip', back: '.stall-dialog .close-btn, .home-do-list .close-btn, .home-do-chip', screen: '.universe-out' };

function handsOf(page, input) {
  const base = handsFor(page, input);
  return {
    input,
    name: (what) => NAMES[input][what] ?? what,
    walk: base.walk,
    async press(what) {
      if (input === 'keys' && KEYS[what]) return page.keyboard.press(KEYS[what]);
      if (input === 'pad' && PAD[what] !== undefined) {
        await page.evaluate((i) => Object.assign(window.__checkPad.buttons[i], { pressed: true, value: 1 }), PAD[what]);
        await page.waitForTimeout(500);
        return page.evaluate((i) => Object.assign(window.__checkPad.buttons[i], { pressed: false, value: 0 }), PAD[what]);
      }
      if (input === 'touch' && TAPS[what]) {
        const sel = await page.evaluate((s) => s.split(',').map((x) => x.trim()).find((x) => document.querySelector(x)), TAPS[what]);
        return sel ? page.tap(sel).catch(() => null) : null;
      }
      return base.press(what).catch(() => null);
    },
  };
}

// the universe map, opened as scripts/lib/flight-open.mjs's openUniverse opens it (its saves, its waits) but on the
// house's launcher (scripts/lib/chromium.mjs): the machine's own GPU where it has one (the owner's card through
// d3d11), software only here; flight-open's opener asks for software everywhere, so a run on the card drew none
async function openUniverse(base, { viewport, touch, quality, store, scale = 1 }) {
  const browser = await chromium.launch({ executablePath: findChromium(), args: [...launchArgs({ angle: angleFor(), webgpu: false, adapter: adapterFor(), uncapped: false }), '--ignore-gpu-blocklist', '--js-flags=--max-old-space-size=4096'] });
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: scale, ...(touch ? { hasTouch: true, isMobile: true } : {}) });
  await ctx.addInitScript(
    ([s, q]) => {
      const base = { 'tp-intro': '1', 'tp-start': '"universe"', 'tp-universe-ship': '"falcon"', 'tp-sound': 'off', 'tp-quality': q };
      for (const [k, v] of Object.entries({ ...base, ...s })) window.localStorage.setItem(k, v);
      window.__tpKeepFrames = true;
    },
    [store, quality],
  );
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e.message ?? e)));
  await page.goto(`${base}/?quality=${quality}#/universe`, { waitUntil: 'domcontentloaded', timeout: 180000 });
  await page.waitForFunction(() => typeof window.__universe === 'function' && window.__universe().ship && window.__universeDebug?.state?.model, null, { timeout: 300000 * opts.patience, polling: 250 });
  await page.waitForFunction(() => window.__universeDebug.renderer.domElement.parentElement?.dataset.gl === 'on', null, { timeout: 600000 * opts.patience, polling: 500 });
  return { browser, page, errors };
}

async function shootSurface(surface, size, quality, input, station = null) {
  const view = sizeOf(size);
  const mod = await import(pathToFileURL(join(ROOT, 'scripts/lib/stations-ux/surfaces', `${surface.split('-')[0]}.mjs`)).href);
  const run = { surface, station, size, quality, hands: input, errors: [], opened: false };
  report.runs.push(run);
  let n = report.pictures.filter((p) => p.surface === surface && p.size === size && p.quality === quality && p.hands === input).length;
  let page = null;
  let hands = null;
  const browsers = [];
  const at = async () => ({ t: Date.now(), frame: page ? await page.evaluate(() => window.__cu?.drawn() ?? 0).catch(() => 0) : 0 });
  const live = [];
  const ctx = {
    view,
    quality,
    url,
    patience: opts.patience,
    part: opts.part,
    // a surface that opens its own browser (the phones, the galaxy) hands it here to be shut, and each page it shoots
    adopt: (b) => browsers.push(b),
    async use(p, errors = []) {
      page = p;
      run.errors.push(...errors);
      run.opened = true;
      await page.evaluate(installCount, { roots: STATION_ROOTS });
      await page.evaluate(install);
      hands = handsOf(page, input);
      return { page, hands };
    },
    async openUniverse({ store = {} } = {}) {
      const s = { 'tp-tour': '"skipped"', 'tp-universe-online': '"off"', 'tp-worlds': '"load"', 'tp-software': '"on"', 'tp-map3d': 'force', ...store };
      const opened = await openUniverse(url, { viewport: { width: view.width, height: view.height }, touch: view.touch, quality, store: s, scale: view.scale ?? 1 });
      browsers.push(opened.browser);
      page = opened.page;
      run.errors = opened.errors;
      run.opened = true;
      await page.evaluate(installCount, { roots: STATION_ROOTS });
      await page.evaluate(install);
      if (input === 'pad') {
        await page.evaluate(PAD_SCRIPT);
        await page.evaluate(() => window.dispatchEvent(new Event('gamepadconnected')));
      }
      hands = handsOf(page, input);
      return { page, hands };
    },
    closeAll: async () => Promise.all(browsers.splice(0).map((b) => b.close().catch(() => {}))),
    until: (fn, arg, ms) => page.waitForFunction(fn, arg, { timeout: ms * opts.patience, polling: 250 }).then(() => true, () => false),
    settle: (ms) => page.waitForTimeout(ms * opts.patience),
    visible: (sel) => page.evaluate((s) => [...document.querySelectorAll(s)].some((e) => e.getBoundingClientRect().width > 0), sel),
    knownAbsent: (s, state) => {
      const k = known.find((a) => a.surface === s && a.state === state);
      if (k) ctx.absent(s, state, k.why);
      return Boolean(k);
    },
    async press(sel) {
      const hit = await page.evaluate((s) => [...document.querySelectorAll(s)].find((e) => e.getBoundingClientRect().width > 0)?.innerText?.trim().slice(0, 60) ?? null, sel);
      if (hit === null) return null;
      if (view.touch) await page.tap(sel).catch(() => page.click(sel));
      else await page.click(sel);
      return hit || sel;
    },
    // a state: the picture, then the plate, no frame drawn between; what the page said, its controls
    async shot(s, state, extra = {}) {
      n++;
      // (a phone's picture is named by the phone, whatever size the run was asked at)
      const name = shotName({ surface: s, n, state, size: extra.device ?? size, quality, tag: [input === 'touch' ? null : input, opts.tag].filter(Boolean).join('-') || null });
      const plate = name.replace(/\.png$/, '-plate.png');
      mkdirSync(join(opts.out, s), { recursive: true });
      await page.evaluate(() => window.__cu.hold());
      try {
        const frame = await page.evaluate(() => window.__cu.drawn());
        await page.screenshot({ path: join(opts.out, name), timeout: 180000 });
        const rows = await page.evaluate(() => window.__cu.read());
        const said = await page.evaluate(() => window.__sux.said());
        const controls = await page.evaluate(() => window.__sux.controls());
        await page.evaluate(() => window.__cu.plate());
        await page.screenshot({ path: join(opts.out, plate), timeout: 180000 });
        await page.evaluate(() => window.__cu.unplate());
        const held = frame === (await page.evaluate(() => window.__cu.drawn()));
        const count = census(rows, view);
        const roots = {};
        for (const r of rows) roots[r.root] = (roots[r.root] ?? 0) + 1;
        const phase = await page.evaluate(() => window.__universeDebug?.dock?.now().phase ?? null).catch(() => null);
        const prompts = said.filter((b) => b.runs.some((r) => r.kbd)).map((b) => ({ text: b.text, ...promptKey(b.runs) }));
        const small = controls.filter((c) => !c.disabled && (c.box[2] < (view.touch ? 44 : 36) || c.box[3] < (view.touch ? 44 : 36)));
        report.pictures.push({ surface: s, state, station, size, quality, hands: input, picture: name, plate, held, phase, said, prompts, controls, small: small.map((c) => `${c.name || c.where} ${c.box[2]}×${c.box[3]}`), names: namesOf(said.map((b) => b.text)), census: count, roots, ...extra });
        console.log(`${name}  cover ${(count.cover * 100).toFixed(1)}%  panels ${count.panels}  words ${count.words}  ${said.length} blocks, ${controls.length} controls, ${small.length} under the floor${held ? '' : '  (a frame drawn between picture and plate)'}`);
      } finally {
        await page.evaluate(() => window.__cu.release());
      }
      save();
    },
    // a sheet's controls reached by the hands in use alone, in order (the keys' Tab, the D-pad's down), never pressed
    async sheet(s, state, sel) {
      const inside = await page.evaluate((q) => window.__sux.controls(q), sel);
      const order = [];
      if (input !== 'touch') {
        for (let i = 0; i < Math.min(24, inside.length + 2); i++) {
          await hands.press('next');
          await page.waitForTimeout(250);
          const f = await page.evaluate((q) => {
            const el = document.activeElement;
            const pad = document.querySelector(`${q} [data-pad-focus], ${q} .pad-focus, ${q} [data-focus="pad"]`);
            const on = pad ?? el;
            return on && on !== document.body ? { name: (on.getAttribute('aria-label') || on.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 60), inside: Boolean(document.querySelector(q)?.contains(on)) } : null;
          }, sel);
          order.push(f);
        }
      }
      const reached = new Set(order.filter((f) => f?.inside).map((f) => f.name));
      const row = report.pictures.findLast((p) => p.surface === s && p.state === state);
      const out = { by: input, controls: inside.length, reached: input === 'touch' ? null : inside.filter((c) => reached.has(c.name)).length, order: order.map((f) => (f ? `${f.inside ? '' : '(outside) '}${f.name}` : '(nothing)')), underFloor: inside.filter((c) => c.box[2] < 44 || c.box[3] < 44).map((c) => `${c.name || c.where} ${c.box[2]}×${c.box[3]}`) };
      if (row) row.sheet = out;
      save();
    },
    absent(s, state, why) {
      report.absent.push({ surface: s, state, station, size, quality, hands: input, why });
      console.log(`absent ${s} ${state} ${size} ${input}: ${why}`);
    },
    // whether the plan has this state here (a state with `only` is planned at those stations alone)
    planned: (s, state) => SURFACES.find((x) => x.id === s)?.states.some((t) => t.id === state),
    // at a film, a seal, a lift, a blink: each key tried and what it did
    skip: (state, phase, tried) => report.skips.push({ surface, station, size, hands: input, state, phase, tried }),
    // what Esc did, press by press
    esc: (state, steps) => report.esc.push({ surface, station, size, hands: input, state, steps }),
    note: (text) => report.notes.push({ surface, station, size, hands: input, text }),
    lie: (state, shown, what) => report.lies.push({ surface, station, state, size, hands: input, shown, what }),
    journey(name) {
      const j = journey(name, { t: Date.now(), frame: 0 });
      const wrap = {};
      for (const k of ['state', 'input', 'read', 'dismiss']) wrap[k] = (v) => live.push(at().then((w) => j[k](v, w)));
      wrap.idle = (on) => live.push(at().then((w) => j.idle(on, w)));
      wrap.deadEnd = j.deadEnd;
      wrap.lie = j.lie;
      wrap.j = j;
      return wrap;
    },
    async done(w) {
      await Promise.all(live.splice(0));
      report.journeys.push({ surface, station, size, quality, hands: input, ...summarise(w.j.end(await at())), clock: 'wall, software GL' });
      save();
    },
  };
  try {
    await mod.run(ctx, station);
  } catch (e) {
    failed++;
    run.failed = String(e?.message ?? e).slice(0, 400);
    console.log(`FAIL ${surface} ${station ?? ''} ${size} ${input}: ${run.failed}`);
    if (page) await page.screenshot({ path: join(opts.out, `failed-${surface}-${station ?? ''}-${size}-${input}.png`) }).catch(() => {});
  } finally {
    await ctx.closeAll();
  }
  save();
}

// the home stations are shot in one visit a station for both their surfaces, and the generated ones in one a family
const surfaces = [...new Set(opts.surfaces.map((s) => (s.startsWith('home-') ? 'home' : s.startsWith('dock-') ? 'dock' : s)))];
for (const s of surfaces)
  for (const quality of opts.quality)
    for (const size of opts.sizes)
      for (const input of sizeOf(size).touch ? ['touch'] : opts.hands) {
        if (s === 'home') for (const station of opts.stations) await shootSurface('home-approach', size, quality, input, station);
        else if (s === 'dock') for (const family of FAMILIES) await shootSurface('dock-approach', size, quality, input, family);
        // (the phones are their own sizes: shot once, at the first size asked)
        else if (s === 'phones') {
          if (size === opts.sizes[0] && input === (sizeOf(size).touch ? 'touch' : opts.hands[0])) await shootSurface('phones', size, quality, 'touch');
        } else await shootSurface(s, size, quality, input);
      }

// the sheets, a surface, size and hands each, and each picture as a WebP under 1 MB for the bucket
mkdirSync(join(opts.out, 'sheets'), { recursive: true });
const pct = (v) => `${(v * 100).toFixed(1)}%`;
const groups = new Map();
for (const p of report.pictures) {
  const k = `${p.surface}-${p.size}-${p.quality}-${p.hands}`;
  if (!groups.has(k)) groups.set(k, []);
  groups.get(k).push(p);
}
for (const [k, these] of groups) {
  const v = sizeOf(these[0].size.replace(/^phones?$/, '390x844t'));
  const file = join(opts.out, 'sheets', `${k}${opts.tag ? `-${opts.tag}` : ''}.webp`);
  const tiles = these.map((p) => ({ picture: join(opts.out, p.picture), plate: join(opts.out, p.plate), label: p.state, note: `cover ${pct(p.census.cover)} · panels ${p.census.panels} · words ${p.census.words} · sizes ${p.census.typeSizes.length} · colours ${p.census.colours}` }));
  const made = await sheet(tiles, file, { cols: v.width < v.height ? 4 : 3 }).catch((e) => ({ bytes: 0, error: String(e.message ?? e) }));
  console.log(`sheet ${file}: ${(made.bytes / 1e3).toFixed(0)} kB${made.error ? ` (${made.error})` : ''}`);
  for (const p of these)
    for (const f of [p.picture, p.plate]) {
      const to = join(opts.out, 'webp', f.replace(/\.png$/, '.webp'));
      mkdirSync(dirname(to), { recursive: true });
      await webp(join(opts.out, f), to).catch(() => {});
    }
}
// the census as a table a group, and the absent states (what the evidence page takes)
const md = [];
for (const [k, these] of groups) md.push(`#### ${k}`, '', tableOf(these), '');
const gone = report.absent;
if (gone.length) md.push('#### Absent', '', ...gone.map((a) => `- ${a.surface} ${a.state} (${a.size}, ${a.hands}): ${a.why}`), '');
writeFileSync(join(opts.out, 'census.md'), md.join('\n'));

// the journeys as a table
const row = (j) => `| ${[j.station ?? j.surface, j.name, j.size, j.hands, j.inputs, j.keys.join(' '), j.reads, j.dismissals, j.states.join(' → '), j.secs.toFixed(1), j.frames, j.idleSecs.toFixed(1), j.deadEnds.length].join(' | ')} |`;
writeFileSync(join(opts.out, 'journeys.md'), ['| where | journey | size | hands | inputs | keys | reads | dismissed | screens | secs (wall) | frames | idle secs | dead ends |', `|${' --- |'.repeat(13)}`, ...report.journeys.map(row), ''].join('\n'));
save();
console.log(`${report.pictures.length} pictures, ${report.absent.length} states absent, ${report.journeys.length} journeys, ${failed} runs failed`);
await server?.close();
process.exit(failed ? 1 : 0);
