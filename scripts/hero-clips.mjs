#!/usr/bin/env node
// The hand check on the published packs: for each walrus figure of the cast
// (lib/cast/bodies.js), the clips its idle, walk, run and jump play with
// empty hands (its own pack over the humanoid's, then its rest stance from
// walrusSets/stance.js's locomotionFor), each clip's game name, and what that
// clip's hands hold (holdOf) against what the figure carries (holdsFor).
// Reads the public bucket only (assets.tilakpatell.com, by galaxyAssets.json's hashes).
//
//   node scripts/hero-clips.mjs [--check] [--json out.json]
//   (--check: exit 1 where a figure's idle, walk or run holds what it does not carry)
import { readFile, writeFile } from 'node:fs/promises';
import { BODIES } from '../src/lib/cast/bodies.js';
import { STANCE_SET, borrowsOf, holdOf, holdsFor, locomotionFor } from '../src/lib/three/walrusSets/stance.js';
import { PUBLIC } from './lib/bucket.mjs';

const MOVES = ['idle', 'walk', 'run', 'jump'];
const assets = JSON.parse(await readFile(new URL('../src/data/galaxyAssets.json', import.meta.url), 'utf8'));
const cache = new Map();
async function pack(name) {
  if (cache.has(name)) return cache.get(name);
  const key = `models/galaxy/bf2017/clips-${name}.glb`;
  const row = assets[key];
  let out = {};
  if (row) {
    for (let i = 0; i < 4; i++) {
      try {
        const r = await fetch(`${PUBLIC}/${row.hash}/${key}`);
        if (!r.ok) throw new Error(`${r.status}`);
        const b = Buffer.from(await r.arrayBuffer());
        const j = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString());
        out = Object.fromEntries((j.animations ?? []).map((a) => [a.name, a.extras?.source ?? null]));
        break;
      } catch (e) {
        if (i === 3) console.error(`clips-${name}: ${e.message}`);
        await new Promise((r) => setTimeout(r, 1500 * (i + 1)));
      }
    }
  }
  cache.set(name, out);
  return out;
}

const rows = [];
const humanoid = await pack('humanoid');
for (const [kind, body] of Object.entries(BODIES)) {
  if (body.rig !== 'walrus') continue;
  const own = body.pack ? await pack(body.pack) : {};
  const rest = locomotionFor(kind, null, body.pack);
  const stance = rest === 'own' ? {} : { ...(await pack(`stance-${rest}`)) };
  for (const [m, other] of Object.entries(rest === 'own' ? {} : borrowsOf(rest))) stance[`stance.${rest}.${m}`] ??= (await pack(`stance-${other}`))[`stance.${other}.${m}`];
  const want = holdsFor(rest);
  const row = { kind, pack: body.pack ?? null, rest, moves: {} };
  for (const m of MOVES) {
    const source = stance[`stance.${rest}.${m}`] ?? own[m] ?? humanoid[m] ?? null;
    const from = stance[`stance.${rest}.${m}`] ? `stance-${rest}` : own[m] ? body.pack : humanoid[m] ? 'humanoid' : null;
    const hold = holdOf(source);
    row.moves[m] = { source, from, hold, ok: hold === null || want.includes(hold) };
  }
  // (named in the set but not in the pack: a clip the stance asks for and lacks)
  if (rest !== 'own') row.missing = Object.keys(STANCE_SET(rest)).filter((n) => !(n in stance));
  rows.push(row);
}

const pad = (s, n) => String(s ?? '—').padEnd(n);
for (const r of rows) console.log(pad(r.kind, 14), pad(r.rest, 7), MOVES.map((m) => `${m}:${r.moves[m].ok ? '' : '✗'}${r.moves[m].hold ?? '?'}<${r.moves[m].from ?? '—'}>`).join('  '));
const bad = rows.filter((r) => ['idle', 'walk', 'run'].some((m) => !r.moves[m].ok));
const jumps = rows.filter((r) => !r.moves.jump.ok);
console.log(`\n${rows.length} figures; idle/walk/run holding what the hands do not: ${bad.length}; jumps: ${jumps.length} (${jumps.map((r) => r.kind).join(' ')})`);
const at = process.argv.indexOf('--json');
if (at > 0) await writeFile(process.argv[at + 1], JSON.stringify(rows, null, 1) + '\n');
if (process.argv.includes('--check') && bad.length) process.exit(1);
