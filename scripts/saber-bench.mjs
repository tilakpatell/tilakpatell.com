// The saber fight's bench by the hundred: every scripted player's habit
// (src/lib/combat/sevenFormsBots.js) against an opponent that reads it and one
// that does not, at every level, and a party of three; seeded, at below-normal
// priority on at most four threads (this machine is shared). Writes the
// tables to docs/superpowers/evidence/saber-combat/bench.md and the raw
// figures beside it as bench.json. The runner is src/lib/combat/sevenFormsBench.js.
//
//   node scripts/saber-bench.mjs [--seeds 100] [--threads 4] [--out docs/superpowers/evidence/saber-combat]

import os from 'node:os';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { fight, tally } from '../src/lib/combat/sevenFormsBench.js';
import { HABITS } from '../src/lib/combat/sevenFormsBots.js';

const LEVELS = ['easy', 'normal', 'hard', 'outlaw'];

if (!isMainThread) {
  try {
    os.setPriority(os.constants.priority.PRIORITY_BELOW_NORMAL);
  } catch {
    // a thread may not set its own priority everywhere; the process's holds
  }
  parentPort.postMessage(workerData.jobs.map((j) => ({ cell: j.cell, r: fight(j.o) })));
} else {
  const arg = (name, d) => {
    const k = process.argv.indexOf(`--${name}`);
    return k > 0 ? process.argv[k + 1] : d;
  };
  const seeds = Number(arg('seeds', 100));
  const threads = Math.max(1, Math.min(4, Number(arg('threads', 4))));
  const out = arg('out', 'docs/superpowers/evidence/saber-combat');
  try {
    os.setPriority(os.constants.priority.PRIORITY_BELOW_NORMAL);
  } catch {
    // not allowed here: run as it is
  }

  const cells = [];
  for (const level of LEVELS) for (const habit of HABITS) for (const read of [true, false]) cells.push({ key: `${level}|${habit}|${read ? 'reads' : 'blind'}`, o: { level, habit, read } });
  for (const level of ['normal', 'hard']) for (const read of [true, false]) cells.push({ key: `${level}|mixed|${read ? 'reads' : 'blind'}|3 foes`, o: { level, habit: 'mixed', read, foes: 3 } });
  const jobs = cells.flatMap((c, cell) => Array.from({ length: seeds }, (_, k) => ({ cell, o: { ...c.o, seed: k + 1 } })));
  const t0 = Date.now();
  const parts = Array.from({ length: threads }, (_, t) => jobs.filter((_, k) => k % threads === t));
  const done = await Promise.all(parts.map((p) => new Promise((ok, no) => new Worker(new URL(import.meta.url), { workerData: { jobs: p } }).once('message', ok).once('error', no))));
  const by = cells.map(() => []);
  for (const { cell, r } of done.flat()) by[cell].push(r);
  const rows = cells.map((c, k) => ({ ...c, t: tally(by[k]) }));
  const secs = (Date.now() - t0) / 1000;

  const pct = (x) => `${Math.round(x * 100)} %`;
  const top = (ch) =>
    Object.entries(ch)
      .filter(([, v]) => v > 0.005)
      .sort((a, b) => b[1] - a[1])
      .map(([k, v]) => `${k} ${Math.round(v * 100)}`)
      .join(', ');
  const line = ({ key, t }) => {
    const [level, habit, mind, party] = key.split('|');
    return `| ${level} | ${habit}${party ? ` (${party})` : ''} | ${mind} | ${pct(t.foeWins)} | ${pct(t.playerWins)} | ${pct(t.hurt)} | ${t.meanSecs.toFixed(0)} s | ${t.parriesPerMin.toFixed(1)} | ${t.foeParriesPerMin.toFixed(1)} | ${t.longestOut.toFixed(2)} s | ${top(t.choices)} |`;
  };
  const levelHurt = LEVELS.map((level) => {
    const all = rows.filter((r) => r.o.level === level && !r.o.foes);
    return `| ${level} | ${pct(all.reduce((a, r) => a + r.t.hurt, 0) / all.length)} | ${pct(all.reduce((a, r) => a + r.t.foeWins, 0) / all.length)} |`;
  });
  const md = [
    '# The saber fight’s bench',
    '',
    `Written by \`node scripts/saber-bench.mjs --seeds ${seeds}\` on ${new Date().toISOString().slice(0, 10)}: ${jobs.length} fights, ${seeds} seeds a row, ${threads} threads at below-normal priority, ${secs.toFixed(0)} s. A fight ends when a side is down or at 150 s (a draw).`,
    '',
    'The player is a scripted bot with one habit (`src/lib/combat/sevenFormsBots.js`); “reads” is a mind that learns it, “blind” one that does not (`read: false`). Opponent wins and player wins are shares of the row’s fights; “hurt” is the share of the player’s health lost, the mean over the row; parries a minute are the player’s and the opponents’; “longest out” is the longest anyone was out of control (staggered or hit) in any fight of the row, held to 1.6 s; the choices are the minds’ shares of what they chose when they chose.',
    '',
    '| level | player | mind | opponent wins | player wins | hurt | length | player parries / min | opponent parries / min | longest out | choices (%) |',
    '| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |',
    ...rows.map(line),
    '',
    '## By level, every habit and both minds',
    '',
    '| level | hurt | opponent wins |',
    '| --- | --- | --- |',
    ...levelHurt,
    '',
  ].join('\n');
  mkdirSync(out, { recursive: true });
  writeFileSync(join(out, 'bench.md'), md);
  writeFileSync(join(out, 'bench.json'), `${JSON.stringify({ seeds, threads, secs, rows: rows.map(({ key, o, t }) => ({ key, ...o, ...t })) }, null, 1)}\n`);
  console.log(md);
}
