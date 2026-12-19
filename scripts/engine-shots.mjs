/* global window */
// Every ship's engines, shot and measured: for each ship the universe map
// flies (the ones you fly, mounted as the map mounts them, and the fleet's,
// made by the map's fleet), its stern from five views at idle, cruise and
// boost on one titled sheet, and the numbers a look can't give: each bell's
// luminance from its throat to its rim, what clips past its lip, how far its
// bloom reaches, the hull's light beside it and 50 m off, the hull's clipped
// share in the sun, the lights it has and what the frame costs. Drawn by
// scripts/preview/engines.html in headless Chromium. Every sheet's title
// names what drew it: software GL here (no GPU: a frame's milliseconds then
// compare one run with another and say nothing of a real chip), or the chip
// on the owner's desktop (node scripts/desktop/proof.mjs script --script
// engine-shots --args "new SHIPS=hero:destroyer W=3840 H=2160 TILE=1920 JOBS=1").
// With the dev server up (npx vite --port 5173):
//   node scripts/engine-shots.mjs <out dir> [label]
//     label: old or new (the sheet's title and its folder; old by default)
//   SHIPS=hero:destroyer,fleet:corvette   which (every ship of both lists by default)
//   LEVELS=ultra,low   VIEWS=close,quarter,side,below,far   STATES=idle,cruise,boost
//   FOILS=0…1: an X-wing's wings held that far open
//   AIR=0 (1: at sea level)   SHEETS=1 (0: the numbers alone)   EACH=1 (each picture by itself too, a PNG)
//   views: close, bell, astern, quarter, front, side, below, far   JOBS=3   W=1280 H=720 TILE=480   PORT
// It writes <out>/<label>/<mode>-<kind>-<level>-<vacuum|air>.jpg and <out>/<label>.json
// ({ made, ships: [{ info, measures: { idle, cruise, boost }, wrong }] }); scripts/engine-table.mjs
// turns that into the table of docs/superpowers/evidence/engines/.
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { verdict } from './engine-samples.mjs';

// A setting may also be an argument in lower case (ships=hero:destroyer levels=ultra tile=1920): the desktop's proof
// job passes a script few settings by name (scripts/desktop/proof-plan.mjs), and any argument.
const plain = [];
for (const a of process.argv.slice(2)) {
  const m = a.match(/^([a-z]+)=(.*)$/);
  if (m) process.env[m[1].toUpperCase()] = m[2];
  else plain.push(a);
}
// (OUT: where a proof on the owner's desktop wants what is written, scripts/desktop/proof-run.mjs; the label is then the one argument)
const out = process.env.OUT ?? plain[0] ?? 'engine-shots';
const label = (process.env.OUT ? plain[0] : plain[1]) ?? 'old';
const PORT = process.env.PORT ?? '5173';
const W = Number(process.env.W ?? 1280);
const H = Number(process.env.H ?? 720);
const TILE = Number(process.env.TILE ?? 480);
const levels = (process.env.LEVELS ?? 'ultra,low').split(',');
const views = (process.env.VIEWS ?? 'close,quarter,side,below,far').split(',');
const states = (process.env.STATES ?? 'idle,cruise,boost').split(',');
const air = Number(process.env.AIR ?? 0);
const sheets = process.env.SHEETS !== '0';
const jobs = Number(process.env.JOBS ?? 3);
const medium = air > 0 ? 'air' : 'vacuum';
mkdirSync(`${out}/${label}`, { recursive: true });

const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const stage = (mode, kind, level) => `http://localhost:${PORT}/scripts/preview/engines.html?mode=${mode}&kind=${kind}&quality=${level}&w=${W}&h=${H}&air=${air}${process.env.RENDERER ? `&renderer=${process.env.RENDERER}` : ''}${process.env.LIGHT ? `&light=${process.env.LIGHT}` : ''}${process.env.FOILS ? `&foils=${process.env.FOILS}` : ''}`;

async function listed() {
  if (process.env.SHIPS) return process.env.SHIPS.split(',').map((s) => s.split(':'));
  const page = await browser.newPage();
  await page.goto(stage('fleet', 'xwing', 'low'), { waitUntil: 'commit', timeout: 120000 });
  await page.waitForFunction(() => window.__engines?.kinds, null, { timeout: 120000 });
  const kinds = await page.evaluate(() => window.__engines.kinds);
  await page.close();
  return [...kinds.hero.map((k) => ['hero', k]), ...kinds.fleet.map((k) => ['fleet', k])];
}

async function one(mode, kind, level) {
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 300)));
  try {
    await page.goto(stage(mode, kind, level), { waitUntil: 'commit', timeout: 120000 });
    await page.waitForFunction(() => window.__engines?.state.ready, null, { timeout: 300000, polling: 500 });
    const failed = await page.evaluate(() => window.__engines.state.error);
    if (failed) return { info: { mode, kind, level }, error: failed.slice(0, 600) };
    const measures = {};
    for (const s of states) measures[s] = await page.evaluate((name) => window.__engines.measure(name), s);
    const info = await page.evaluate(() => window.__engines.info());
    // what drew it: the chip's own name, so a sheet never passes software GL off as a GPU or the other way
    drew ??= await page.evaluate(() => {
      const gl = window.__engines.renderer.getContext();
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      return String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
    });
    const wrong = [...new Set(states.flatMap((s) => measures[s].bells.flatMap((b) => verdict(b).map((w) => `${s}: ${w}`))))];
    let file = null;
    if (sheets) {
      const tiles = [];
      for (const view of views)
        for (const s of states) {
          await page.evaluate((a) => window.__engines.shot(...a), [view, s]);
          const jpg = await page.locator('canvas').screenshot({ type: 'jpeg', quality: 88 });
          // (each picture also by itself at its own size, named for what it shows: a sheet's tiles are too small to judge a bell by)
          if (process.env.EACH === '1') writeFileSync(`${out}/${label}/${label}-${kind}-${mode}-${view}-${s}-${level}.png`, await page.locator('canvas').screenshot({ type: 'png' }));
          tiles.push({ label: `${view} · ${s}`, src: `data:image/jpeg;base64,${jpg.toString('base64')}` });
        }
      const th = Math.round((TILE * H) / W);
      const cols = states.length;
      const sheet = await browser.newPage({ viewport: { width: TILE * cols, height: 34 + (th + 18) * Math.ceil(tiles.length / cols) }, deviceScaleFactor: 1 });
      const title = `${label.toUpperCase()} · ${kind} (${mode === 'hero' ? 'the ship you fly' : 'the fleet’s'}) · ${level} · ${medium} · ${W} × ${H} · ${shortOf(drew)} · ${made}`;
      await sheet.setContent(
        `<body style="margin:0;background:#000;color:#ccc;font:12px sans-serif"><div style="height:34px;font:600 15px sans-serif;line-height:34px;padding-left:8px;color:#fff">${title}</div><div style="display:grid;grid-template-columns:repeat(${cols},${TILE}px)">${tiles.map((t) => `<div><div style="height:18px;padding-left:6px">${t.label}</div><img src="${t.src}" width=${TILE} height=${th}></div>`).join('')}</div></body>`,
      );
      file = `${label}/${mode}-${kind}-${level}-${medium}.jpg`;
      await sheet.screenshot({ path: `${out}/${file}`, type: 'jpeg', quality: 80, fullPage: true });
      await sheet.close();
    }
    return { info, measures, wrong, sheet: file, errors };
  } catch (e) {
    return { info: { mode, kind, level }, error: String(e).slice(0, 600), errors };
  } finally {
    await page.close();
  }
}

const made = new Date().toISOString().slice(0, 10);
let drew = null;
const shortOf = (name) => (/swiftshader|llvmpipe|software/i.test(name ?? '') ? 'software GL' : (name ?? 'unknown renderer').replace(/^ANGLE \(|\)$/g, '').split(',').slice(0, 2).join(',').slice(0, 60));
const ships = [];
try {
  const todo = (await listed()).flatMap(([mode, kind]) => levels.map((level) => [mode, kind, level]));
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.max(1, jobs) }, async () => {
      while (next < todo.length) {
        const [mode, kind, level] = todo[next++];
        const t0 = Date.now();
        const r = await one(mode, kind, level);
        ships.push(r);
        console.log(`${mode} ${kind} ${level}: ${r.error ? `FAILED ${r.error.split('\n')[0]}` : `${r.info.nozzles} nozzles, ${r.wrong.length} wrong`} (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
      }
    }),
  );
} finally {
  await browser.close();
}
ships.sort((a, b) => `${a.info.mode} ${a.info.kind} ${a.info.level}`.localeCompare(`${b.info.mode} ${b.info.kind} ${b.info.level}`));
writeFileSync(`${out}/${label}${air > 0 ? '-air' : ''}.json`, `${JSON.stringify({ made, label, medium, renderer: drew, size: [W, H], ships }, null, 1)}\n`);
console.log(`${ships.length} ships: ${out}/${label}${air > 0 ? '-air' : ''}.json`);
