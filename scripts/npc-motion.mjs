#!/usr/bin/env node
// The NPC ships' motion, measured: flies every case in
// src/components/universe/npcMotion.test.js for two minutes each (60 and 144
// frames a second, and 60 with a 100 ms frame every two seconds), and prints
// each step a ship of its size could not make, by kind of ship and kind of
// step, with what the ship's group was doing at the time (src/lib/flight/shipMotion.js
// says what each step means). `--json` prints the whole record instead.
//
//   node scripts/npc-motion.mjs [--json] [--case <text in a case's name>]
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const args = process.argv.slice(2);
const json = args.includes('--json');
const only = args.includes('--case') ? args[args.indexOf('--case') + 1] : null;
const out = join(mkdtempSync(join(tmpdir(), 'npc-motion-')), 'motion.json');
execFileSync('npx', ['vitest', 'run', 'src/components/universe/npcMotion.test.js'], { stdio: 'inherit', env: { ...process.env, NPC_MOTION_OUT: out } });
const found = JSON.parse(readFileSync(out, 'utf8'));
if (json) {
  console.log(JSON.stringify(found, null, 1));
  process.exit(0);
}
for (const [name, r] of Object.entries(found)) {
  if (only && !name.includes(only)) continue;
  const faulty = r.faults.reduce((n, f) => n + f.frames, 0);
  console.log(`\n## ${name}: ${r.flights} flights, ${r.frames} frames drawn, ${faulty} frames at fault (${((100 * faulty) / Math.max(1, r.frames)).toFixed(1)}%)`);
  console.log('| ship | m | step | frames | flights | worst | its limit | doing |');
  console.log('| --- | ---: | --- | ---: | ---: | ---: | ---: | --- |');
  for (const f of r.faults.sort((a, b) => b.frames * b.metres - a.frames * a.metres)) {
    console.log(
      `| ${f.kind} | ${f.metres} | ${f.why} | ${f.frames} | ${f.flights} | ${f.worst.toFixed(2)} | ${f.limit.toFixed(2)} | ${Object.entries(f.doing ?? {})
        .map(([k, v]) => `${k} ${v}`)
        .join(', ')} |`,
    );
  }
}
