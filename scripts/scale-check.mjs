#!/usr/bin/env node
// The scale gate: every model the site serves, held to the real size its row of the declared table says it is, on
// the one ruler (src/data/hulls.js's MAP_METRE; the rule, scripts/scale/rule.mjs; the table, scripts/scale/declared.mjs).
// A GLB is measured from its JSON chunk alone (scripts/scale/glb.mjs): its bounds through its nodes, times the scale its
// scene applies. The owner, 2026-12-17: “make sure that whatever gets generated … things are to scale”.
//
//   node scripts/scale-check.mjs                 the report: counts, then what fails, worst first
//   node scripts/scale-check.mjs --md            the same as a Markdown table (for the coordination issue)
//   node scripts/scale-check.mjs --json          every row, as JSON
//   node scripts/scale-check.mjs --check         exit 1 on a failure not in scripts/scale/known-failures.json,
//                                                or on a known failure that now passes (the list only shrinks)
//   node scripts/scale-check.mjs --write-known   write today's failures as the known list
//   node scripts/scale-check.mjs <files…>        only these (a model before it is uploaded: declare it, then run this)
//   --under <dir>                                only files under public/<dir>

import { readdirSync, readFileSync, writeFileSync, existsSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readGltf, boundsOf } from './scale/glb.mjs';
import { canonical, declarationOf, judge, ranked } from './scale/rule.mjs';
import { DECLARED } from './scale/declared.mjs';
import { HULLS } from '../src/data/hulls.js';
import { NodeIO, Logger } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import { bounds as boundsThroughBones } from './lib/surface-model.mjs';

// a skinned model stands where its bones hold it, which its JSON alone does not say (an armature's 0.01 is in its
// joints' inverse bind matrices): those few are read whole and measured through their bones
await MeshoptDecoder.ready;
const io = new NodeIO().setLogger(new Logger(Logger.Verbosity.ERROR)).registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
async function skinnedBounds(path) {
  const doc = await io.read(path);
  const root = doc.getRoot();
  const { min, max } = boundsThroughBones(doc, root.getDefaultScene() ?? root.listScenes()[0]);
  return { min, max, size: [0, 1, 2].map((r) => max[r] - min[r]), skinned: true };
}

process.stdout.on('error', (e) => (e.code === 'EPIPE' ? process.exit(0) : null));
const ROOT = fileURLToPath(new URL('..', import.meta.url));
const PUBLIC = join(ROOT, 'public');
const KNOWN = join(ROOT, 'scripts/scale/known-failures.json');

const args = process.argv.slice(2);
const flag = (f) => args.includes(f);
const under = args.includes('--under') ? args[args.indexOf('--under') + 1] : null;
const named = args.filter((a, i) => !a.startsWith('--') && args[i - 1] !== '--under');

function* glbs(dir) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) yield* glbs(p);
    else if (e.name.endsWith('.glb')) yield p;
  }
}

const files = named.length ? named.map((f) => join(ROOT, f)) : [...glbs(under ? join(PUBLIC, under) : PUBLIC)];
const rows = [];
for (const path of files) {
  // (forward slashes, as the table's rows are written, whatever the machine's own)
  const file = (relative(PUBLIC, path).startsWith('..') ? relative(ROOT, path) : relative(PUBLIC, path)).split(sep).join('/');
  const decl = declarationOf(DECLARED, file);
  let bounds = null;
  let error = null;
  if (decl?.is !== 'skip') {
    try {
      if (!existsSync(path) || statSync(path).size < 20) throw new Error('missing or empty');
      const gltf = readGltf(path);
      // a file of clips alone (an idle, a walk) has no size of its own: it moves a model that has
      if (!gltf.meshes?.length && gltf.animations?.length) {
        rows.push({ file, status: 'skipped', why: 'clips alone, no mesh', is: decl?.is ?? null, lane: decl?.lane ?? null, row: decl?.match ?? null });
        continue;
      }
      bounds = boundsOf(gltf);
      if (bounds?.skinned) bounds = await skinnedBounds(path);
    } catch (e) {
      error = e.message;
    }
  }
  const r = judge(decl, bounds, { hulls: HULLS });
  // a fitted file's own units decide nothing a visitor sees, but a file not made in metres is a file the next scene
  // draws at the wrong size: said beside it, not failed
  const made = decl?.fit !== undefined && bounds && decl.is !== 'hull' ? judge({ ...decl, fit: undefined, unit: 1 }, bounds, { hulls: HULLS }) : null;
  rows.push({
    file,
    ...r,
    ...(error ? { why: error } : {}),
    is: decl?.is ?? null,
    lane: decl?.lane ?? null,
    row: decl?.match ?? null,
    raw: bounds?.size?.map((n) => +n.toPrecision(4)),
    ...(made?.status === 'out' ? { notMetres: made.why } : {}),
  });
}

const count = (s) => rows.filter((r) => r.status === s).length;
const bad = ranked(rows);
const m = (n) => (n === undefined ? '' : n >= 100 ? Math.round(n).toLocaleString('en-GB') : n >= 1 ? n.toFixed(2) : n.toPrecision(2));
const range = (w) => (w ? `${m(w[0])}–${m(w[1])}` : '');
const summary = `${rows.length} models: ${count('ok')} pass, ${count('out')} out of range, ${count('undeclared')} undeclared, ${count('unreadable')} unreadable, ${count('fitted')} fitted by a size the gate does not read yet (${rows.filter((r) => r.notMetres).length} of all fitted not made in metres), ${count('skipped')} not measured`;

if (flag('--write-known')) {
  const known = [...new Set(bad.map((r) => canonical(r.file)))].sort();
  writeFileSync(KNOWN, JSON.stringify(known, null, 1) + '\n');
  console.log(`${summary}\nwrote ${known.length} known failures to ${relative(ROOT, KNOWN)}`);
} else if (flag('--check')) {
  const known = new Set(existsSync(KNOWN) ? JSON.parse(readFileSync(KNOWN, 'utf8')) : []);
  const failing = new Set(bad.map((r) => canonical(r.file)));
  const fresh = [...failing].filter((f) => !known.has(f));
  const mended = [...known].filter((f) => !failing.has(f) && rows.some((r) => canonical(r.file) === f));
  console.log(summary);
  for (const f of fresh) {
    const r = bad.find((b) => canonical(b.file) === f);
    console.log(`NEW  ${f}  ${r.status}${r.metres !== undefined ? ` ${m(r.metres)} m, wants ${range(r.want)}` : ''}  ${r.why ?? ''}`);
  }
  for (const f of mended) console.log(`MENDED  ${f}: take it out of ${relative(ROOT, KNOWN)} (the list only shrinks)`);
  process.exit(fresh.length || mended.length ? 1 : 0);
} else if (flag('--json')) {
  console.log(JSON.stringify({ summary, rows }, null, 1));
} else if (flag('--md')) {
  console.log(`${summary}\n\n| # | file | is | measured (m) | wants (m) | off | why | lane |\n| --- | --- | --- | --- | --- | --- | --- | --- |`);
  bad.forEach((r, i) => console.log(`| ${i + 1} | \`${r.file}\` | ${r.is ?? '—'} | ${m(r.metres)} | ${range(r.want)} | ${r.off ? `×${m(r.off)}` : ''} | ${r.why ?? ''} | ${r.lane ?? ''} |`));
} else {
  console.log(summary);
  for (const r of bad) console.log(`${r.status.padEnd(10)} ${r.file}  ${r.is ?? ''}${r.metres !== undefined ? ` ${m(r.metres)} m, wants ${range(r.want)}` : ''}  ${r.why ?? ''}`);
}
