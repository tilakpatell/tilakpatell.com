// The Claude Code hooks (.claude/settings.json): the part of docs/SESSION.md
// a session cannot forget, wherever this repository’s settings are read (on
// the web, in the desktop app, in a terminal, in an IDE).
//
//   node scripts/hooks/claude.mjs session-start   the brief, and the git hook put in place
//   node scripts/hooks/claude.mjs pre-tool        before a Bash command: a `git push` waits on the docs gate
//   node scripts/hooks/claude.mjs stop            as a turn ends: one reminder when code changed with no page
//
// Each reads the hook’s JSON on stdin. Exit 2 is Claude Code’s “blocked”:
// the command does not run (pre-tool), or the turn goes on (stop), and what
// is written to stderr is what Claude is told. An error of the hook’s own
// lets the session go on (exit 0): CI and the deploy run the same gate.
import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { install } from './install.mjs';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const CHECK = fileURLToPath(new URL('../docs-check.mjs', import.meta.url));
const git = (...args) => { try { return execFileSync('git', args, { cwd: ROOT, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch { return ''; } };

// what a session is told as it starts: where it stands, and the steps of
// docs/SESSION.md that are easiest to forget. Pure, so the test can hand it
// any state.
export function brief({ branch = '', behind = 0, dirty = 0, hooks = '' } = {}) {
  const where = [];
  if (!branch) where.push('Not on a branch: cut one from origin/main before any change.');
  else if (branch === 'main') where.push('On main: nothing is committed here. Cut a branch from origin/main (the one your harness names, or <tool>/<slug>).');
  else where.push(`On ${branch}.`);
  if (behind > 0) where.push(`${behind} commit${behind === 1 ? '' : 's'} behind origin/main as last fetched: git fetch origin main, then merge it in (never rebase).`);
  if (dirty > 0) where.push(`${dirty} uncommitted file${dirty === 1 ? '' : 's'} in this checkout: whose are they?`);
  if (hooks.startsWith('other:')) where.push(`git’s hooks path is ${hooks.slice(6)}, not .githooks: the docs gate runs only from this session’s hook and CI.`);
  return [
    'tilakpatell.com: these steps are mandatory for every session (docs/SESSION.md).',
    ...where,
    'Phones use Classic only. Keep all Universe entry points blocked, including QA and saved visits. Test touch gameplay on a supported tablet (docs/health/RULES.md).',
    '1. Start from today’s main, on your own branch. Orient on demand (do not read big docs whole): rg -n "<path>" docs/architecture/, read only ## Left / ## Checks in the area’s hand-off, and grep docs/superpowers/landed/ if needed.',
    '2. A change leaves its page in the same commits (docs/DOCUMENTING.md says which), or a commit says “Docs: none, <why>”. A push without either is refused. What it adds (what landed, a decision, a proof, a line of what is left) is a new file, never a line added to a shared page (“An entry is a file”).',
    // the checks hold the pull request, not each push: item 5 asks for a push
    // at least every 30 minutes, green or not
    '3. Before the pull request is marked ready or merged: npm run lint, npm test, npm run build, node scripts/health.mjs --check --skip build, node scripts/docs-check.mjs. Run targeted vitest files while iterating; an earlier push’s commit says WIP and what was checked.',
    '4. Open a pull request to main, wait for every check (CI, AI, Docs, Worlds), merge with a merge commit. Never push to main, never merge red.',
    // a session can stop at any moment (a usage limit, a switch of account),
    // and sessions on other accounts read only what is posted or pushed
    '5. Post everything to the coordination issue #3001: read it with `node scripts/coord.mjs --area <area>` (never `gh issue view 3001 --comments`), post a CLAIM now, every PR, the owner’s words as received, and a STATE comment kept current. Commit and push at every green step, at least every 30 minutes (docs/SESSION.md).',
  ].join('\n');
}

// what the shell runs of a command, without the words it only carries: a
// heredoc’s body and a quoted string are text (a test or a doc that says
// “git push” is not one)
export function spoken(command = '') {
  let s = command.replace(/<<-?\s*(['"]?)(\w+)\1[^\n]*\n[\s\S]*?\n[ \t]*\2[ \t]*(?=\n|$)/g, '');
  s = s.replace(/'[^']*'/g, "''").replace(/"(?:\\.|[^"\\])*"/g, '""');
  return s;
}

// a shell command that runs `git push`: `git` where a command starts (the
// line’s start, or after ; & | ( or $( ), with any -C, -c or --option before
// `push`, and any VAR=value before `git`
const PUSH = /(?:^|[;&|(\n]|\$\()\s*(?:\w+=\S*\s+)*git(?:\s+-[Cc]\s+\S+|\s+--[\w-]+(?:=\S+)?)*\s+push\b([^;&|\n]*)/g;
export const isPush = (command = '') => [...spoken(command).matchAll(PUSH)].length > 0;
export const skipsHooks = (command = '') => [...spoken(command).matchAll(PUSH)].some((m) => /(^|\s)--no-verify\b/.test(m[1]));

// Issue #3001 holds 2,200+ comments (4+ MB). Dumping all comments via raw `gh`
// blows up a session’s context window in one command; use scripts/coord.mjs.
const RAW_COORD_VIEW = /(?:^|[;&|(\n]|\$\()\s*(?:\w+=\S*\s+)*gh\s+issue\s+view\s+3001\b[^;&|\n]*(?:--comments\b|-c\b)/;
const RAW_COORD_API = /(?:^|[;&|(\n]|\$\()\s*(?:\w+=\S*\s+)*gh\s+api\b[^;&|\n]*issues\/3001\/comments[^;&|\n]*--paginate\b/;
export const isRawCoordDump = (command = '') => {
  const s = spoken(command);
  return RAW_COORD_VIEW.test(s) || RAW_COORD_API.test(s);
};

function input() {
  try { return JSON.parse(readFileSync(0, 'utf8') || '{}'); } catch { return {}; }
}

const runCheck = (...args) => spawnSync(process.execPath, [CHECK, ...args], { cwd: ROOT, encoding: 'utf8' });

function main(event) {
  if (event === 'session-start') {
    let hooks = '';
    try { hooks = install(ROOT); } catch { /* the brief all the same */ }
    const branch = git('rev-parse', '--abbrev-ref', 'HEAD').replace(/^HEAD$/, '');
    const behind = Number(git('rev-list', '--count', 'HEAD..origin/main')) || 0;
    const dirty = git('status', '--porcelain').split('\n').filter(Boolean).length;
    console.log(brief({ branch, behind, dirty, hooks }));
    return 0;
  }
  if (event === 'pre-tool') {
    const { tool_name: tool, tool_input: args } = input();
    const command = args?.command ?? '';
    if (tool !== 'Bash') return 0;
    if (isRawCoordDump(command)) {
      process.stderr.write('Issue #3001 holds 2,200+ comments (4+ MB) and burns context. Use `node scripts/coord.mjs --area <area>` (or `--last 10`, `--index`, `--prs`) instead.\n');
      return 2;
    }
    if (!isPush(command)) return 0;
    if (skipsHooks(command)) {
      process.stderr.write('A push with --no-verify skips the docs gate, which every session keeps (docs/SESSION.md, step 5). Push without it; if the gate refuses, write the page or the “Docs: none, <why>” line it asks for.\n');
      return 2;
    }
    const r = runCheck('--committed');
    if (r.status === 1) {
      process.stderr.write(`${r.stderr}\n\nThe push was stopped by the docs gate (.claude/settings.json; docs/SESSION.md, step 5). Commit the page, or the line, and push again.\n`);
      return 2;
    }
    return 0;
  }
  if (event === 'stop') {
    if (input().stop_hook_active) return 0;
    const r = runCheck('--change');
    if (r.status === 1) {
      process.stderr.write(`${r.stderr}\n\nBefore this turn ends: write the change down (docs/DOCUMENTING.md), or say in a commit why no page changes. If the work is not finished, say so to the user instead; this reminder comes once a turn.\n`);
      return 2;
    }
    return 0;
  }
  return 0;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  let code = 0;
  try { code = main(process.argv[2]); } catch { code = 0; }
  process.exit(code);
}
