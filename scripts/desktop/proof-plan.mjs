// What a desktop proof may be: the fixed list of proofs, the lane scripts
// it may run, and the checks every input passes before the owner's desktop
// sees it (.github/workflows/desktop-proof.yml; scripts/desktop/README.md,
// "Proofs on the desktop's GPU"). Pure; tested beside.
//
//   node scripts/desktop/proof-plan.mjs            the plan from PROOF_* (the workflow's inputs), as JSON; exit 1 when refused
//   node scripts/desktop/proof-plan.mjs --list     the proofs and the scripts
//
// Nothing here is a command line: a proof is a name from PROOFS, a script a
// name from SCRIPTS, an option a value checked against its own pattern. A
// script's arguments are tokens of a narrow alphabet, spawned without a
// shell; its environment is only the names in SCRIPT_ENV.

import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const PROOFS = {
  sheet: 'a route sheet: each route at each quality level, one picture each, at the size asked (3,840 × 2,160 by default)',
  frames: 'frame times: each route at each level, every frame over the seconds asked (median, p95, p99, worst, frames over budget)',
  script: 'a lane’s own check script from the allow-list, run on the GPU (its browser moved onto the chip)',
};

export const LEVELS = ['ultra', 'high', 'mid', 'low'];

// A lane's own script. serve: what it needs up first (dev: Vite on PORT 5173,
// the shot scripts' default; dist: the built site on 5174 as BASE; none: it
// serves itself or draws nothing). draws: false for a script that opens no
// browser (then no renderer is asked of it).
export const SCRIPTS = {
  'reveal-check': { file: 'scripts/reveal-check.mjs', serve: 'none', build: true },
  'hero-clips': { file: 'scripts/hero-clips.mjs', serve: 'none', draws: false },
  'clip-shot': { file: 'scripts/clip-shot.mjs', serve: 'dev' },
  'engine-shots': { file: 'scripts/engine-shots.mjs', serve: 'dev' },
  'exhaust-shots': { file: 'scripts/exhaust-shots.mjs', serve: 'dev' },
  'galaxy-check': { file: 'scripts/galaxy-check.mjs', serve: 'dev' },
  'perf-probe': { file: 'scripts/perf-probe.mjs', serve: 'dev' },
  'loaders-shot': { file: 'scripts/loaders-shot.mjs', serve: 'dev' },
  'space-shots': { file: 'scripts/space-shots.mjs', serve: 'dev' },
  'hull-turn': { file: 'scripts/bf2017-hull-turn.mjs', serve: 'dev' },
};

// The environment a lane's script may be given (NAME=value tokens): its own
// knobs, never PATH, NODE_OPTIONS, a browser's path, a token or a GitHub name.
export const SCRIPT_ENV = ['SHIP', 'SEAT', 'KIND', 'VIEWS', 'LOOKS', 'STEPS', 'AIR', 'COLS', 'W', 'H', 'WAIT', 'VIEW', 'QUALITY', 'GPU', 'CHECK', 'CPU', 'NET', 'LIVE', 'DISTRICT', 'PHASE_WAIT', 'SHOT_WAIT', 'SETTLE', 'FLY', 'ONLY', 'CAP', 'DIAG', 'BUDGET', 'BUDGET_REPORT', 'JSON', 'PROFILE', 'TRACE', 'SECONDS', 'FRAMES', 'WHO', 'CLIP', 'MOVES', 'CAST'];

const REF = /^(?!-)(?!.*\.\.)(?!refs\/pull\/)[A-Za-z0-9._/-]{1,120}$/;
const ROUTE = /^\/[A-Za-z0-9/_@.-]{0,100}$/;
const TOKEN = /^[A-Za-z0-9_.,:=/@+-]{1,200}$/;
const LANE = /^[a-z0-9][a-z0-9-]{1,60}$/;
const SHA = /^[0-9a-f]{40}$/;

const list = (s) => String(s ?? '').split(/[\s,]+/).map((x) => x.trim()).filter(Boolean);

// The arguments a script is given → { args, env } or throws. NAME=value with
// an upper-case name is an environment variable from SCRIPT_ENV; anything
// else is an argument as it is.
export function scriptArgs(text) {
  const args = [];
  const env = {};
  for (const t of String(text ?? '').split(/\s+/).filter(Boolean)) {
    if (!TOKEN.test(t)) throw new Error(`argument "${t.slice(0, 40)}": only letters, digits and _ . , : = / @ + - are taken`);
    const m = t.match(/^([A-Z][A-Z0-9_]*)=(.*)$/);
    if (m) {
      if (!SCRIPT_ENV.includes(m[1])) throw new Error(`${m[1]}= is not a script setting this job passes (proof-plan.mjs SCRIPT_ENV)`);
      env[m[1]] = m[2];
    } else args.push(t);
  }
  if (args.length > 16) throw new Error('at most 16 arguments');
  return { args, env };
}

// "3840x2160" → [3840, 2160]
export function sizeOf(text = '3840x2160') {
  const m = String(text).match(/^(\d{3,4})x(\d{3,4})$/);
  if (!m) throw new Error(`size "${text}": width x height, e.g. 3840x2160`);
  const [w, h] = [Number(m[1]), Number(m[2])];
  if (w < 320 || w > 7680 || h < 240 || h > 4320) throw new Error(`size ${w}x${h}: from 320x240 to 7680x4320`);
  return [w, h];
}

// The workflow's inputs → the plan the desktop runs, or throws with what is wrong.
export function planOf(input = {}) {
  const ref = String(input.ref ?? '').trim();
  if (!REF.test(ref)) throw new Error(`ref "${ref}": a branch, tag or commit of this repository (no pull request refs, no "..")`);
  const proof = String(input.proof ?? '').trim();
  if (!PROOFS[proof]) throw new Error(`proof "${proof}": one of ${Object.keys(PROOFS).join(', ')}`);
  const levels = list(input.levels || 'ultra,low').map((l) => l.toLowerCase());
  for (const l of levels) if (!LEVELS.includes(l)) throw new Error(`level "${l}": one of ${LEVELS.join(', ')}`);
  if (!levels.length || levels.length > 4) throw new Error('one to four levels');
  const [width, height] = sizeOf(input.size || '3840x2160');
  const seconds = Number(input.seconds || 10);
  if (!Number.isInteger(seconds) || seconds < 1 || seconds > 120) throw new Error(`seconds "${input.seconds}": a whole number from 1 to 120`);
  const budgetMs = Number(input.budget_ms || 16.7);
  if (!(budgetMs >= 4 && budgetMs <= 100)) throw new Error(`budget_ms "${input.budget_ms}": 4 to 100`);
  const routes = list(input.routes);
  for (const r of routes) if (!ROUTE.test(r)) throw new Error(`route "${r.slice(0, 40)}": a path such as /galaxy/hoth/surface`);
  if (routes.length > 12) throw new Error('at most 12 routes');
  const lane = String(input.evidence ?? '').trim();
  if (lane && !LANE.test(lane)) throw new Error(`evidence "${lane}": the lane's folder under docs/superpowers/evidence/ (lower case, digits, -)`);
  const pr = input.pr === true || input.pr === 'true';
  if (pr && !lane) throw new Error('pr needs evidence: the lane folder the pictures go to');
  if (pr && SHA.test(ref)) throw new Error('pr needs a branch, not a commit: the pull request is to that branch');
  const plan = { ref, proof, levels, width, height, seconds, budgetMs, routes, evidence: lane || null, pr };
  if (proof === 'script') {
    const name = String(input.script ?? '').trim();
    const s = SCRIPTS[name];
    if (!s) throw new Error(`script "${name}": one of ${Object.keys(SCRIPTS).join(', ')} (a lane adds its own to SCRIPTS on main)`);
    return { ...plan, script: { name, ...s, draws: s.draws !== false, ...scriptArgs(input.args) } };
  }
  if (!routes.length) throw new Error(`${proof} needs routes: e.g. /universe,/galaxy/hoth/surface`);
  if (input.args) throw new Error('args are for a script proof only');
  return plan;
}

// The workflow's inputs as the environment gives them (PROOF_REF, …).
export const inputsFrom = (env) => ({ ref: env.PROOF_REF, proof: env.PROOF_PROOF, script: env.PROOF_SCRIPT, routes: env.PROOF_ROUTES, levels: env.PROOF_LEVELS, size: env.PROOF_SIZE, seconds: env.PROOF_SECONDS, budget_ms: env.PROOF_BUDGET_MS, args: env.PROOF_ARGS, evidence: env.PROOF_EVIDENCE, pr: env.PROOF_PR });

// What a reader sees of a plan (the run's summary, the dry run).
export function planMarkdown(p) {
  const what = p.proof === 'script' ? `\`${p.script.name}\` (${p.script.file}${p.script.args.length ? ` ${p.script.args.join(' ')}` : ''}${Object.keys(p.script.env).length ? `; ${Object.entries(p.script.env).map(([k, v]) => `${k}=${v}`).join(' ')}` : ''})` : `${p.routes.join(', ')} at ${p.levels.join(', ')}`;
  return [`**${p.proof}** on \`${p.ref}\`: ${what}`, `${p.width} × ${p.height}${p.proof === 'frames' ? `, ${p.seconds} s a route and level, budget ${p.budgetMs} ms` : ''}`, p.pr ? `evidence: a pull request to \`${p.ref}\` under docs/superpowers/evidence/${p.evidence}/proof/` : 'evidence: the run’s artifact'].join('  \n');
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.includes('--list')) {
    for (const [k, v] of Object.entries(PROOFS)) console.log(`${k.padEnd(8)} ${v}`);
    console.log('\nscripts:');
    for (const [k, v] of Object.entries(SCRIPTS)) console.log(`  ${k.padEnd(14)} ${v.file} (serve: ${v.serve})`);
  } else {
    try {
      console.log(JSON.stringify(planOf(inputsFrom(process.env)), null, 1));
    } catch (e) {
      console.error(`refused: ${e.message}`);
      process.exit(1);
    }
  }
}
