#!/usr/bin/env node
// The stations' measure: every space station a visitor docks at or walks in, measured on the one ruler
// (src/data/hulls.js's MAP_METRE; a walked place 1 unit a metre) from the site's own pure modules, and judged by the
// scale gate's own rule (scripts/scale/rule.mjs, through scripts/lib/stations-measure/table.mjs). No browser; seconds.
// The owner, 2026-12-17: “the UX for space stations suck and also they need more photoeslasim and better assets for
// the space station and need to be in scale”. The evidence: docs/superpowers/evidence/space-stations-measure/.
//
//   node scripts/stations-measure.mjs            the table, worst first, and the counts
//   node scripts/stations-measure.mjs --md       the same as Markdown (for the coordination issue)
//   node scripts/stations-measure.mjs --json     every row as JSON (the evidence's data)
//   node scripts/stations-measure.mjs --check    exit 1 on a failure not in scripts/lib/stations-measure/known-failures.json,
//                                                or on a listed one that now passes (the list only shrinks)
//   node scripts/stations-measure.mjs --write-known   today's failures as the known list
//   --only <station>                             one station's rows
//   node scripts/stations-measure.mjs --size [--out <dir> [--png]]   how big each station is and what it holds;
//                                                with --out its data and the true-size sheet (SVG, a PNG with --png)
//   node scripts/stations-measure.mjs --assets   Part 2: what each station draws (its code's counts, every model's
//                                                triangles, maps and channels, what a level fetches, what is shipped
//                                                and never drawn), as JSON

import './lib/stations-measure/resolve.mjs';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { measured, worstFirst, keyOf, against, toMd } from './lib/stations-measure/table.mjs';
import { readStations } from './lib/stations-measure/read.mjs';

process.stdout.on('error', (e) => (e.code === 'EPIPE' ? process.exit(0) : null));
const ROOT = fileURLToPath(new URL('..', import.meta.url));
const KNOWN = join(ROOT, 'scripts/lib/stations-measure/known-failures.json');
const args = process.argv.slice(2);
const flag = (f) => args.includes(f);
const only = args.includes('--only') ? args[args.indexOf('--only') + 1] : null;
// (a piped stdout is written before the process ends: exit() alone cuts a long JSON short)
const say = (text) => new Promise((done) => process.stdout.write(`${text}\n`, done));

if (flag('--size')) {
  const { readSize } = await import('./lib/stations-measure/sizeRead.mjs');
  const out = args.includes('--out') ? args[args.indexOf('--out') + 1] : null;
  const size = await readSize(ROOT);
  if (out) {
    const { mkdirSync } = await import('node:fs');
    mkdirSync(out, { recursive: true });
    writeFileSync(join(out, 'true-size.svg'), size.sheet);
    const { sheet, ...data } = size;
    writeFileSync(join(out, 'size.json'), `${JSON.stringify(data, null, 1)}\n`);
    if (flag('--png')) {
      const { chromium } = await import('playwright-core');
      const { findChromium } = await import('./lib/chromium.mjs');
      const browser = await chromium.launch({ executablePath: findChromium() });
      const page = await browser.newPage({ deviceScaleFactor: 2 });
      await page.setContent(`<body style="margin:0">${sheet}</body>`);
      await page.locator('svg').screenshot({ path: join(out, 'true-size.png') });
      await browser.close();
    }
    console.log(`wrote ${out}`);
  } else {
    const data = { ...size, sheet: undefined };
    await say(JSON.stringify(data, null, 1));
  }
  process.exit(0);
}

if (flag('--assets')) {
  const { readAssets } = await import('./lib/stations-measure/assets.mjs');
  const { bodiesOf } = await import('./lib/stations-measure/bodies.mjs');
  const { homeThingsOf } = await import('../src/components/universe/places/homePlan.js');
  const bodies = await bodiesOf(ROOT, ['home', 'experience', 'projects', 'resume', 'contact', 'terminal']);
  await say(JSON.stringify(await readAssets(ROOT, { homeThingsOf, bodies }), null, 1));
  process.exit(0);
}

const { things, ships, notes } = await readStations(ROOT);
const rows = worstFirst(things.filter((t) => !only || t.station.toLowerCase().startsWith(only.toLowerCase())).map(measured));
const count = (s) => rows.filter((r) => r.status === s).length;
const summary = `${rows.length} things at ${new Set(rows.map((r) => r.station)).size} stations: ${count('out')} out of range, ${count('unstated')} not stated anywhere, ${count('ok')} in range`;

if (flag('--write-known')) {
  writeFileSync(KNOWN, `${JSON.stringify(rows.filter((r) => r.status === 'out').map(keyOf).sort(), null, 1)}\n`);
  console.log(`wrote ${KNOWN}`);
} else if (flag('--check')) {
  const known = existsSync(KNOWN) ? JSON.parse(readFileSync(KNOWN, 'utf8')) : [];
  const { fresh, healed } = against(rows, known);
  for (const k of fresh) console.log(`new failure: ${k}`);
  for (const k of healed) console.log(`passes now, take it off the known list: ${k}`);
  console.log(summary);
  process.exit(fresh.length || healed.length ? 1 : 0);
} else if (flag('--json')) {
  console.log(JSON.stringify({ summary, rows, ships, notes }, null, 1));
} else if (flag('--md')) {
  console.log(`**${summary}**\n\n${toMd(rows)}\n\n${ships.md}\n\n${notes.join('\n\n')}`);
} else {
  console.log(summary);
  for (const r of rows) console.log(`${r.status.padEnd(9)} ${r.station.padEnd(12)} ${r.thing.padEnd(44)} ${r.metres == null ? '—' : r.metres.toFixed(2)} m  ${r.cls}  ${r.verdict}  (${r.where})`);
  console.log(`\n${ships.text}`);
}
