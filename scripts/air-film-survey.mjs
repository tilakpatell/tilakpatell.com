// The air-and-light lane's survey: is the picture faded? One world of each
// kind drawn by the photoreal judge (scripts/astra-judge.mjs, run as it is,
// with the visitors' switches), at Ultra and Low, from orbit, 60 km, 2 km and
// standing (1.7 m), at noon and at low sun (the judge's dawn), then every
// shot measured by the bar's numbers (scripts/lib/film-measure.mjs; issue
// #3001, comment 7774508180) beside the judge's real photographs of the same
// type and view (scripts/astra-judge/references.json), and the bar's own
// pictures (the hangar and the deck).
//
//   node scripts/air-film-survey.mjs                         # draw and measure (minutes a shot in software GL)
//   node scripts/air-film-survey.mjs --measure-only          # measure what is in OUT and the references alone
//   on the owner's GPU: node scripts/desktop/proof.mjs script --ref <branch> --script air-film-survey --serve none
//
//   OUT     where the shots and the tables go, default lab/air-film
//   WORLDS  judge world ids, default one of each kind (below)
//   SIZE    the canvas, default 2560x1440 (measured at BAR.width, 1400, as the bar was)
//   SHOTS   judge shot names, default every view at noon and dawn on Ultra and at noon on Low
// Writes <OUT>/<world>/<shot>.jpg|png (the judge's), <OUT>/measures.json and <OUT>/measures.md.
// The judge runs as a child with this process's node flags first (judgeArgs, tested), so on the desktop the
// GPU hook (scripts/desktop/proof-hook.mjs, by --import) reaches the Chromium it draws with.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { isAbsolute, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { BAR, filmMeasure, misses } from './lib/film-measure.mjs';
import { ELEVATE } from '../src/lib/space/astraSwitches.js';

// The judge's command line. The parent's node flags come first: on the desktop they carry the --import of
// scripts/desktop/proof-hook.mjs, which moves every Chromium onto the GPU and records its renderer; a child
// without them draws nothing the run can count (run 49837465770). The judge joins --out onto the repository's
// root, so it is given relative to it (an absolute Windows path joined so is no path: run 49824059962).
export const judgeArgs = (execArgv, { root, out, worlds, shots, switches, size }) => [
  ...execArgv, join(root, 'scripts/astra-judge.mjs'), '--only', worlds.join(','), '--shots', shots.join(','),
  '--elevate', switches.join(','), '--size', size, '--jobs', '1', '--out', relative(root, out),
];

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const env = process.env;
const OUT = env.OUT ? (isAbsolute(env.OUT) ? env.OUT : join(process.cwd(), env.OUT)) : join(ROOT, 'lab/air-film');
const WORLDS = (env.WORLDS ?? 'pelara-forest,pelara-desert,pelara-glacier,pelara-ocean,vey-volcanic,airless').split(',').filter(Boolean);
const SIZE = env.SIZE ?? '2560x1440';
const SHOTS = env.SHOTS ? env.SHOTS.split(',') : [
  ...['orbit', 'high', 'low', 'foot'].flatMap((v) => [`ultra-${v}-noon`, `ultra-${v}-dawn`]),
  ...['orbit', 'high', 'low', 'foot'].map((v) => `low-${v}-noon`),
];
const REFS = join(ROOT, 'docs/superpowers/evidence/astra-judge/references');
const BAR_PICTURES = ['hangar-4k.webp', 'deck-4k.webp'].map((f) => join(ROOT, 'docs/superpowers/evidence/astra-entry', f));

async function measure(file) {
  const { data, info } = await sharp(file).removeAlpha().resize({ width: BAR.width }).raw().toBuffer({ resolveWithObject: true });
  return filmMeasure({ data, width: info.width, height: info.height, channels: info.channels });
}

async function main() {
  mkdirSync(OUT, { recursive: true });
  if (!process.argv.includes('--measure-only')) {
    const r = spawnSync(process.execPath, judgeArgs(process.execArgv, { root: ROOT, out: OUT, worlds: WORLDS, shots: SHOTS, switches: ELEVATE, size: SIZE }), { stdio: 'inherit', cwd: ROOT, env });
    if (r.status !== 0) console.error(`air-film-survey: the judge exited ${r.status}; measuring what it drew`);
  }

  const worlds = JSON.parse(readFileSync(join(ROOT, 'scripts/astra-judge/worlds.json'), 'utf8'));
  const list = Array.isArray(worlds) ? worlds : worlds.worlds;
  const typeOf = Object.fromEntries(list.map((w) => [w.id, w.type]));
  const rows = [];
  for (const file of BAR_PICTURES.filter(existsSync)) rows.push({ kind: 'bar', name: file.split('/').pop(), ...(await measure(file)) });
  const seen = new Set();
  for (const world of WORLDS) {
    const dir = join(OUT, world);
    if (!existsSync(dir)) continue;
    let shots = {};
    try { shots = Object.fromEntries((JSON.parse(readFileSync(join(dir, 'shots.json'), 'utf8')).shots ?? []).map((s) => [s.name ?? `${s.quality}-${s.view}-${s.time}`, s])); } catch { /* no record: every picture counts */ }
    for (const f of readdirSync(dir).filter((f) => /\.(jpg|png)$/.test(f)).sort()) {
      const name = f.replace(/\.\w+$/, '');
      if (shots[name] && shots[name].settled === false) continue;
      rows.push({ kind: 'shot', world, type: typeOf[world], name, ...(await measure(join(dir, f))) });
      seen.add(`${typeOf[world]}|${name.split('-')[1]}`);
    }
  }
  const refs = JSON.parse(readFileSync(join(ROOT, 'scripts/astra-judge/references.json'), 'utf8')).references;
  for (const ref of refs) {
    const file = join(REFS, `${ref.id}.jpg`);
    if (!existsSync(file)) continue;
    const types = ref.types.filter((t) => WORLDS.some((w) => typeOf[w] === t));
    if (!types.length) continue;
    rows.push({ kind: 'photo', name: ref.id, type: types.join('/'), view: ref.view, time: ref.time, ...(await measure(file)) });
  }

  const f2 = (v) => v.toFixed(2), f3 = (v) => v.toFixed(3);
  const line = (r) => `| ${r.kind} | ${r.world ?? r.type ?? ''} | ${r.name}${r.view ? ` (${r.view}, ${r.time})` : ''} | ${f2(r.dark)} | ${f2(r.median)} | ${f2(r.bright)} | ${f2(r.spread)} | ${f2(r.saturation)} | ${f3(r.detail)} | ${misses(r).join(', ') || '–'} |`;
  const md = [`# Air and film survey`, '', `Size ${SIZE}, measured at ${BAR.width} px wide. Switches: ${ELEVATE.join(', ')}. The bar: darkest 1 % under ${BAR.dark}, spread at least ${BAR.spread}, fine detail at least ${BAR.detail} (issue #3001, 7774508180; its detail is for 2 to 20 m, so orbit and 60 km shots are not held to it).`, '',
    '| kind | world | picture | dark 1 % | median | bright 1 % | spread | saturation | detail | misses |', '| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |', ...rows.map(line), ''].join('\n');
  writeFileSync(join(OUT, 'measures.json'), JSON.stringify({ size: SIZE, switches: ELEVATE, bar: BAR, rows }, null, 1));
  writeFileSync(join(OUT, 'measures.md'), md);
  console.log(md);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) await main();
