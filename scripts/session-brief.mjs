// What a session is told as it starts (.claude/settings.json runs this on
// SessionStart; any other tool can run it by hand): where it stands in git,
// and the few steps of docs/SESSION.md that are easiest to forget. It only
// reads and prints, and never fails a session: any error is swallowed.
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const git = (...args) => { try { return execFileSync('git', args, { cwd: ROOT, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch { return ''; } };

// pure, so the test can hand it any state
export function brief({ branch = '', behind = 0, dirty = 0 } = {}) {
  const where = [];
  if (!branch) where.push('Not on a branch: cut one from origin/main before any change.');
  else if (branch === 'main') where.push('On main: nothing is committed here. Cut a branch from origin/main (the one your harness names, or <tool>/<slug>).');
  else where.push(`On ${branch}.`);
  if (behind > 0) where.push(`${behind} commit${behind === 1 ? '' : 's'} behind origin/main as last fetched: git fetch origin main, then merge it in (never rebase).`);
  if (dirty > 0) where.push(`${dirty} uncommitted file${dirty === 1 ? '' : 's'} in this checkout: whose are they?`);
  return [
    'tilakpatell.com: every session keeps docs/SESSION.md.',
    ...where,
    '1. Start from today’s main, on your own branch. Read docs/README.md, then your part’s entry in docs/architecture.md and its hand-off.',
    '2. A change leaves its page in the same pull request (docs/DOCUMENTING.md says which), or the pull request says “Docs: none, <why>”.',
    '3. Before the push: npm run lint, npm test, npm run build, node scripts/health.mjs --check --skip build, node scripts/docs-check.mjs.',
    '4. Open a pull request to main, wait for every check, merge with a merge commit. Never push to main, never merge red.',
  ].join('\n');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  try {
    const branch = git('rev-parse', '--abbrev-ref', 'HEAD').replace(/^HEAD$/, '');
    const behind = Number(git('rev-list', '--count', 'HEAD..origin/main')) || 0;
    const dirty = git('status', '--porcelain').split('\n').filter(Boolean).length;
    console.log(brief({ branch, behind, dirty }));
  } catch { /* a session starts all the same */ }
}
