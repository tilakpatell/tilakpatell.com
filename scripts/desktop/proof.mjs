// Ask the owner's desktop for a real-GPU proof of a branch: starts
// .github/workflows/desktop-proof.yml (the workflow from main, the subject
// from --ref) and says where the result will land. From any machine with gh
// signed in, a cloud session included (REST only).
//
//   node scripts/desktop/proof.mjs <sheet|frames|script> --ref <branch> [options] [--dry-run]
//
//   --routes /universe,/galaxy/hoth/surface   sheet and frames: the routes
//   --levels ultra,high,mid,low               default ultra,low
//   --size 3840x2160                          default 3840x2160
//   --seconds 10                              frames: seconds a route and level
//   --budget-ms 16.7                          frames: a frame over this is over budget
//   --script reveal-check                     script: any scripts/<name>.mjs on the ref
//   --serve dev|dist|none                     script: what it needs up first (dev by default)
//   --args "universe CHECK=1"                 script: its arguments and settings
//   --evidence <lane> --pr                    a pull request to --ref adding the result under docs/superpowers/evidence/<lane>/proof/
//   --dry-run                                 print the request and the plan, start nothing
//   --workflow-ref <branch>                   the workflow's own version (default main: a change to it, tried from its branch)
//
// The inputs are checked here, again on GitHub's runner, and only then does
// the desktop see them (scripts/desktop/README.md, "Proofs on the desktop's GPU").

import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PROOFS, planMarkdown, planOf } from './proof-plan.mjs';

export const WORKFLOW = 'desktop-proof.yml';

export function parse(argv) {
  const o = { proof: argv[0] };
  for (let i = 1; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--pr') o.pr = true;
    else if (a === '--dry-run') o.dry = true;
    else if (a === '--workflow-ref') o.workflowRef = argv[++i];
    else if (a.startsWith('--')) o[a.slice(2).replace(/-/g, '_')] = argv[++i];
  }
  return o;
}

// The options → the workflow's inputs (only those given, all strings).
export function inputsOf(o) {
  const keys = ['ref', 'proof', 'script', 'serve', 'routes', 'levels', 'size', 'seconds', 'budget_ms', 'args', 'evidence'];
  const inputs = Object.fromEntries(keys.filter((k) => o[k] != null && o[k] !== '').map((k) => [k, String(o[k])]));
  if (o.pr) inputs.pr = 'true';
  return inputs;
}

export const repoOf = (url = '') => url.match(/github\.com[/:]([^/]+\/[^/]+?)(?:\.git)?\/?$/)?.[1] ?? null;

// Where the result lands, in words.
export function landing(repo, plan, runUrl) {
  const runs = runUrl ?? `https://github.com/${repo}/actions/workflows/${WORKFLOW}`;
  return [`run: ${runs}`, `result: that run's summary, and its artifact desktop-proof-<run id> (result.json, README.md, full/ at full size)`, plan.pr ? `evidence: a pull request to ${plan.ref} adding docs/superpowers/evidence/${plan.evidence}/proof/<date>-${plan.proof}-<run id>/` : 'evidence: the artifact only (add --evidence <lane> --pr for a pull request)'].join('\n');
}

function main(argv) {
  const o = parse(argv);
  if (!PROOFS[o.proof]) {
    console.error(`usage: node scripts/desktop/proof.mjs <${Object.keys(PROOFS).join('|')}> --ref <branch> [options]\n(see the top of scripts/desktop/proof.mjs)`);
    return 2;
  }
  const inputs = inputsOf(o);
  let plan;
  try {
    plan = planOf(inputs);
  } catch (e) {
    console.error(`refused: ${e.message}`);
    return 1;
  }
  const repo = process.env.GITHUB_REPOSITORY ?? repoOf(execFileSync('git', ['remote', 'get-url', 'origin'], { encoding: 'utf8' }).trim());
  const body = { ref: o.workflowRef ?? 'main', inputs, return_run_details: true };
  console.log(planMarkdown(plan).replace(/ {2}\n/g, '\n'));
  if (o.dry) {
    console.log(`\n(dry run) POST repos/${repo}/actions/workflows/${WORKFLOW}/dispatches\n${JSON.stringify(body, null, 1)}`);
    console.log(`\n${landing(repo, plan)}`);
    return 0;
  }
  let out = '';
  try {
    out = execFileSync('gh', ['api', '-X', 'POST', `repos/${repo}/actions/workflows/${WORKFLOW}/dispatches`, '--input', '-'], { input: JSON.stringify(body), encoding: 'utf8', stdio: ['pipe', 'pipe', 'inherit'] });
  } catch {
    console.error('the request was not accepted (is desktop-proof.yml on main, and gh signed in?)');
    return 1;
  }
  let runUrl = null;
  try {
    runUrl = JSON.parse(out).html_url ?? null;
  } catch {
    /* an older API: no run details */
  }
  console.log(`\nasked.\n${landing(repo, plan, runUrl)}`);
  return 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = main(process.argv.slice(2));
