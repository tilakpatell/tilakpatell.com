// The flight sight's checks in a browser, one after the other, against one dev server: the checks that read its marks
// (scripts/flight-probe.mjs's scenarios, scripts/incoming-check.mjs, scripts/touch-flight-check.mjs) and its pictures
// (scripts/flight-sight-shots.mjs). Made for the desktop's GPU, whose `script` proof runs one script and hands it its
// server (BASE, PORT), where to write (OUT) and its browser (CHROME):
//
//   node scripts/desktop/proof.mjs script --script flight-sight-proof --ref <branch>
//   node scripts/flight-sight-proof.mjs     [ONLY=probe,incoming,touch,shots] [PROBES=sides,lead] [LEVELS=ultra,low] [SIZES=…] BASE=http://127.0.0.1:5173 OUT=<dir>
//
// Each check runs as its own process with the same environment and node flags (so the desktop's hook reaches it); its output is passed through, and a line a check
// says what it ended with. Exit 1 when any check did not pass; every check runs whatever the last one did.
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const BASE = (process.env.BASE ?? `http://127.0.0.1:${process.env.PORT ?? '5173'}`).replace(/\/$/, '');
const PORT = new URL(BASE).port || '5173';
const OUT = resolve(process.env.OUT ?? 'lab/flight-sight-proof');
const only = (k) => !process.env.ONLY || process.env.ONLY.split(',').includes(k);
mkdirSync(OUT, { recursive: true });

// the flight probe's scenarios that read the sight's marks (its header says what each checks); PROBES=a,b for some
const ALL_PROBES = ['sides', 'galaxy-sides', 'lead', 'galaxy-lead', 'missile', 'galaxy-missile', 'arc', 'galaxy-arc', 'tablet-arc', 'banked-arc', 'tap', 'threats'];
const PROBES = process.env.PROBES ? process.env.PROBES.split(',') : ALL_PROBES;

const CHECKS = [
  ...PROBES.map((p) => ({ kind: 'probe', name: `flight-probe ${p}`, file: 'flight-probe.mjs', args: [p, '--url', BASE, '--shot', join(OUT, 'probe')] })),
  { kind: 'incoming', name: 'incoming-check', file: 'incoming-check.mjs', args: ['--url', BASE, '--shot', join(OUT, 'incoming')] },
  { kind: 'touch', name: 'touch-flight-check', file: 'touch-flight-check.mjs', args: [], env: { OUT: join(OUT, 'touch') } },
  { kind: 'shots', name: 'flight-sight-shots', file: 'flight-sight-shots.mjs', args: [], env: { OUT: join(OUT, 'shots') } },
].filter((c) => only(c.kind));

const run = (c) =>
  new Promise((done) => {
    const env = { ...process.env, PORT, BASE, ...c.env };
    if (c.env?.OUT) mkdirSync(c.env.OUT, { recursive: true });
    // (with this process's own node flags: on the desktop, its `--import` of proof-hook.mjs, which moves every browser a
    // check launches onto the graphics chip and records its renderer; without it the checks drew in software)
    const p = spawn(process.execPath, [...process.execArgv, join(HERE, c.file), ...c.args], { env, stdio: 'inherit' });
    p.on('close', (code) => done(code ?? 1));
    p.on('error', () => done(1));
  });

const results = [];
for (const c of CHECKS) {
  console.log(`\n== ${c.name}`);
  const t = Date.now();
  const code = await run(c);
  results.push({ check: c.name, code, seconds: Math.round((Date.now() - t) / 1000) });
  console.log(`== ${c.name}: ${code === 0 ? 'passed' : `exit ${code}`} (${results.at(-1).seconds} s)`);
}
console.log('\nflight sight proof:');
for (const r of results) console.log(`${r.code === 0 ? 'ok  ' : 'FAIL'} ${r.check}${r.code === 0 ? '' : ` (exit ${r.code})`}`);
writeFileSync(join(OUT, 'flight-sight-proof.json'), JSON.stringify({ base: BASE, results }, null, 2));
process.exit(results.some((r) => r.code !== 0) ? 1 : 0);
