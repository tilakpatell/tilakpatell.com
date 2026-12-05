// Puts this repository’s git hooks (.githooks/: the docs gate before a
// push) in place by setting core.hooksPath, which every worktree of the
// clone shares. `npm ci` and `npm install` run it (package.json’s
// `prepare`), and so does a Claude Code session as it starts
// (scripts/hooks/claude.mjs); by hand, `node scripts/hooks/install.mjs`.
//
// It never fails an install: outside a git checkout, or where the hooks
// path is already set to something else (the owner’s choice, left alone),
// it says so and stops.
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const HOOKS = '.githooks';

// 'installed' | 'already' | 'other:<path>' | 'no-git'
export function install(root) {
  const git = (...args) => execFileSync('git', args, { cwd: root, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
  try { git('rev-parse', '--git-dir'); } catch { return 'no-git'; }
  let current = '';
  try { current = git('config', '--get', 'core.hooksPath'); } catch { /* unset */ }
  if (current === HOOKS) return 'already';
  if (current) return `other:${current}`;
  git('config', 'core.hooksPath', HOOKS);
  return 'installed';
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  try {
    const r = install(fileURLToPath(new URL('../..', import.meta.url)));
    if (r === 'installed') console.log('git hooks: the docs gate is in place (core.hooksPath = .githooks)');
    else if (r.startsWith('other:')) console.log(`git hooks: core.hooksPath is ${r.slice(6)}, left as it is; the docs gate runs in CI (docs/SESSION.md)`);
  } catch { /* an install goes on without it */ }
}
