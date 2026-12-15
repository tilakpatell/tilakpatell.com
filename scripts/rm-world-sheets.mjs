// The Curve's ten worlds, as they were and as they are, on a sheet each:
// the old build and the new at the same place, the same second of the wall
// clock and the same camera, at Ultra and at Low, grouped (the old first,
// then the new, never side by side) under a title, each picture captioned
// with what its frame cost and, on the new, the weather as it was drawn.
// The second is the next one after FROM at which the world's sky does what
// its atlas entry says it does (rickmorty/air.js's forecast: a dust storm
// on Gazorpazorp, rain in the mist on Bird World), so a sheet shows the
// weather, not a fair day. Two dev servers, one a build:
//
//   node scripts/rm-world-sheets.mjs <world …> --old http://127.0.0.1:5189 --new http://127.0.0.1:5188
//        --out docs/superpowers/evidence/rm-weather [--work <folder>] [--levels ultra,low]
//        [--surface-old gazorpazorp,birdworld] [--surface-new gazorpazorp,birdworld]
//        [--old-name "main 05e61316"] [--sheet-only] [--view 960x540] [--jobs 2]
//
// A world on the surface engine (--surface-old, --surface-new: which, in
// each build) is shot by scripts/surface-shot.mjs at its SURFACE view; one
// that is a place in C-137 by scripts/c137-shots.mjs at the view of its
// name. Each shot's numbers are kept beside it (<work>/<build>/<level>/<world>.json);
// --sheet-only lays the sheets out again from what is there. A sheet is a
// JPEG under 1 MB (docs/health/RULES.md, "Evidence is pictures on the
// bucket"), <out>/<world>.jpg, and <out>/numbers.json has every caption's.

import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright-core';
import { findChromium } from './lib/chromium.mjs';
import { WORLDS, secondsOf, weatherOf, whenOf } from '../src/components/rickmorty/air.js';

const args = process.argv.slice(2);
const flag = (name, dflt) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : dflt;
};
const FLAGS = ['--old', '--new', '--out', '--work', '--levels', '--surface-old', '--surface-new', '--old-name', '--view', '--jobs', '--from'];
const worlds = args.filter((a, i) => !a.startsWith('--') && !FLAGS.includes(args[i - 1]));
const bases = { old: flag('--old', 'http://127.0.0.1:5189'), new: flag('--new', 'http://127.0.0.1:5188') };
const out = resolve(flag('--out', 'docs/superpowers/evidence/rm-weather'));
const work = resolve(flag('--work', 'lab/rm-world-sheets'));
const levels = flag('--levels', 'ultra,low').split(',');
const surface = { old: flag('--surface-old', 'gazorpazorp,birdworld').split(','), new: flag('--surface-new', 'gazorpazorp,birdworld').split(',') };
const oldName = flag('--old-name', 'main');
const view = flag('--view', '960x540');
const jobs = Number(flag('--jobs', '2'));
const chrome = process.env.CHROME ?? findChromium();
for (const w of worlds) if (!WORLDS.includes(w)) throw new Error(`no world ${w} (there are ${WORLDS.join(', ')})`);

// What each world's sky is asked to be doing in its picture, and its name on the sheet.
export const SHOWN = {
  gazorpazorp: { name: 'Gazorpazorp', says: 'a dust storm', test: (w) => w.layers.sand > 0.45 },
  birdworld: { name: 'Bird World', says: 'rain through the basin’s mist', test: (w) => w.layers.rain > 0.5 && w.layers.motes > 0.2 },
  cronenberg: { name: 'Earth C-137', says: 'a shower under a front’s cloud', test: (w) => w.layers.rain > 0.6 },
  squanch: { name: 'Planet Squanch', says: 'warm rain off the sea, and spray', test: (w) => w.layers.rain > 0.6 },
  pluto: { name: 'Pluto', says: 'frost blown along the ground', test: (w) => w.layers.snow > 0.7 },
  gearworld: { name: 'Gear World', says: 'its smog, thick, with dust in it', test: (w) => w.layers.ash > 0.9 && w.layers.sand > 0.3 },
  resort: { name: 'The immortality resort', says: 'valley mist in still air', test: (w) => w.layers.motes > 0.9 },
  nuptia: { name: 'Nuptia 4', says: 'a rare shower', test: (w) => w.layers.rain > 0.4 },
  purge: { name: 'The Purge Planet', says: 'a dust storm in the red dusk', test: (w) => w.layers.sand > 0.4 },
  snakeplanet: { name: 'Snake Planet', says: 'a heavy shower', test: (w) => w.layers.rain > 0.6 },
};
// Where a world on the surface engine is looked at: surface-shot's view (x, z, distance, degrees, label, pitch).
const SURFACE = {
  gazorpazorp: '0,60,90,200,ground',
  birdworld: '0,-120,70,180,ground',
  cronenberg: '0,-30,46,180,ground',
};

const from = secondsOf(Date.parse(flag('--from', '2026-12-15T12:00:00Z')));
const J2000 = 946728000;
export const instantOf = (id) => {
  const t = whenOf(id, SHOWN[id].test, from, { within: 180 * 86400, step: 900 });
  if (t == null) throw new Error(`${id}: its sky never does that in 180 days`);
  return { t, ms: Math.round((t + J2000) * 1000), weather: weatherOf(id, t) };
};

const run = (cmd, argv, env) =>
  new Promise((done) => {
    const child = spawn(cmd, argv, { env: { ...process.env, ...env }, stdio: ['ignore', 'pipe', 'pipe'] });
    let text = '';
    child.stdout.on('data', (d) => (text += d));
    child.stderr.on('data', (d) => (text += d));
    child.on('close', (code) => done({ code, text }));
  });

async function shoot(id, build, level) {
  const dir = join(work, build, level);
  mkdirSync(dir, { recursive: true });
  const png = join(dir, `${id}.png`);
  const { ms } = instantOf(id);
  const env = { BASE: bases[build], AT: String(ms), QUALITY: level, OUT: dir, CHROME: chrome };
  const [w, h] = view.split('x');
  let numbers;
  const started = Date.now();
  if (surface[build].includes(id)) {
    const r = await run('node', ['scripts/surface-shot.mjs', id, SURFACE[id]], { ...env, HASH: `#/c-137/${id}`, QUERY: 'calibrate=off', VIEW: view });
    const frame = /frame (\{.*\})/.exec(r.text);
    const made = join(dir, `${id}-ground-${level}.png`);
    if (!existsSync(made)) throw new Error(`${id} ${build} ${level}: no picture\n${r.text.slice(-1500)}`);
    writeFileSync(png, readFileSync(made));
    const f = frame ? JSON.parse(frame[1]) : {};
    numbers = { engine: 'surface', calls: f.calls ?? null, triangles: f.tris ?? null, frameMs: null, air: f.air ?? null };
  } else {
    const r = await run('node', ['scripts/c137-shots.mjs', id], { ...env, INFO: '1', W: w, H: h });
    const line = r.text.split('\n').find((l) => l.startsWith('{"view"'));
    if (!existsSync(png) || !line) throw new Error(`${id} ${build} ${level}: no picture\n${r.text.slice(-1500)}`);
    const f = JSON.parse(line);
    numbers = { engine: 'c137', calls: f.calls, triangles: f.triangles, frameMs: f.frameMs ?? null, air: f.air ?? null, tier: f.tier };
  }
  numbers = { world: id, build, level, at: new Date(ms).toISOString(), seconds: Math.round((Date.now() - started) / 1000), ...numbers };
  writeFileSync(join(dir, `${id}.json`), JSON.stringify(numbers, null, 1));
  console.log(`${id} ${build} ${level}: ${numbers.seconds} s`, JSON.stringify({ calls: numbers.calls, triangles: numbers.triangles, frameMs: numbers.frameMs }));
}

if (!args.includes('--sheet-only')) {
  const todo = worlds.flatMap((id) => ['old', 'new'].flatMap((build) => levels.map((level) => [id, build, level])));
  // (a few at once: a software GL's frame is the processor's, and four cores draw two pages at a time)
  let next = 0;
  const failed = [];
  await Promise.all(
    Array.from({ length: jobs }, async () => {
      while (next < todo.length) {
        const job = todo[next++];
        await shoot(...job).catch((e) => {
          failed.push(job.join(' '));
          console.error(String(e.message ?? e));
        });
      }
    }),
  );
  if (failed.length) console.error('failed:', failed.join('; '));
}

// ── the sheets ──
const esc = (t) => String(t).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
const inline = (f) => `data:image/png;base64,${readFileSync(f).toString('base64')}`;
const pct = (k) => `${Math.round(k * 100)} %`;
const NAMES = { old: `Old: ${oldName}`, new: 'New: this change' };
mkdirSync(out, { recursive: true });
const all = [];
const browser = await chromium.launch({ executablePath: chrome });
for (const id of worlds) {
  const { ms, weather } = instantOf(id);
  const sections = [];
  for (const build of ['old', 'new']) {
    const tiles = [];
    for (const level of levels) {
      const base = join(work, build, level, id);
      if (!existsSync(`${base}.png`) || !existsSync(`${base}.json`)) continue;
      const n = JSON.parse(readFileSync(`${base}.json`, 'utf8'));
      all.push(n);
      const cost = [n.calls != null && `${n.calls} draws`, n.triangles != null && `${n.triangles.toLocaleString('en')} triangles`, n.frameMs != null && `${n.frameMs} ms a frame in software GL`].filter(Boolean).join(' · ');
      const air = n.air ? `drawn: ${Object.entries(n.air.layers).map(([k, v]) => `${k} ${pct(v)}`).join(', ')} · cloud added ${pct(n.air.deck)} · sun ${pct(n.air.dim)}` : 'no weather: the sky stands still';
      tiles.push(`<figure><img src="${inline(`${base}.png`)}"><figcaption><b>${esc(level[0].toUpperCase() + level.slice(1))}</b> · ${esc(n.engine === 'surface' ? 'the surface engine' : 'a place in C-137')}<br>${esc(cost)}<br><span>${esc(air)}</span></figcaption></figure>`);
    }
    if (tiles.length) sections.push(`<section><h2>${esc(NAMES[build])}</h2><div class="tiles">${tiles.join('')}</div></section>`);
  }
  if (sections.length < 2) {
    console.error(`${id}: a build has no picture, no sheet`);
    continue;
  }
  const page = `<!doctype html><meta charset="utf-8"><style>
body { margin: 0; padding: 26px 30px; background: #0d1014; color: #e8ecf1; font: 14px/1.4 system-ui, sans-serif; width: 1540px; }
h1 { font-size: 26px; margin: 0 0 4px; } p.sub { margin: 0 0 14px; color: #a7b0bb; max-width: 1300px; }
h2 { font-size: 19px; margin: 20px 0 10px; border-bottom: 1px solid #2a313a; padding-bottom: 4px; }
.tiles { display: flex; gap: 14px; } figure { margin: 0; flex: 1; }
img { width: 100%; display: block; border-radius: 3px; } figcaption { font-size: 13px; margin-top: 6px; } figcaption span { color: #9aa5b1; }
</style><h1>${esc(SHOWN[id].name)}: its weather, old and new, at Ultra and Low</h1>
<p class="sub">The forecast for ${esc(new Date(ms).toISOString().replace('.000Z', 'Z'))}: ${esc(weather.words.join(', ') || 'fair')}, ${esc(SHOWN[id].says)}; visibility ${Math.round(weather.visibility).toLocaleString('en')} m. Both builds at that second, the same place and camera, shot by scripts/rm-world-sheets.mjs in software GL at ${esc(view.replace('x', ' × '))}. The old first, the new after it.</p>${sections.join('')}`;
  const tab = await browser.newPage({ viewport: { width: 1600, height: 800 } });
  await tab.setContent(page, { waitUntil: 'load' });
  const file = join(out, `${id}.jpg`);
  for (const quality of [84, 76, 68, 60]) {
    await tab.screenshot({ path: file, type: 'jpeg', quality, fullPage: true });
    if (statSync(file).size < 1e6) break;
  }
  await tab.close();
  console.log('wrote', file, `${Math.round(statSync(file).size / 1024)} KB`);
}
await browser.close();
if (all.length) {
  const file = join(out, 'numbers.json');
  const kept = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')).filter((n) => !all.some((m) => m.world === n.world && m.build === n.build && m.level === n.level)) : [];
  writeFileSync(file, `${JSON.stringify([...kept, ...all].sort((a, b) => `${a.world}${a.build}${a.level}`.localeCompare(`${b.world}${b.build}${b.level}`)), null, 1)}\n`);
}
