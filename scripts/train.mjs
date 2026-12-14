// A merge train in one command: several pull requests merged onto today’s
// main in a branch of the train’s own, checked once, and opened as one pull
// request (docs/SESSION.md, “A train”). What the merge captain did by hand.
//
//   node scripts/train.mjs 6 2496 2538 2532      # train 6 of those three, in that order
//   node scripts/train.mjs 6 --continue          # after a conflict was settled by hand and committed
//   node scripts/train.mjs 6 2496 2538 --no-open # build and check; push and open nothing
//   node scripts/train.mjs 6 2496 --no-checks    # build and open; the checks are CI’s alone
//
// What it does, in a worktree of its own (../train-<name> beside this
// checkout, so no session’s files are touched):
//   1. fetches main and each pull request’s head, and cuts claude/merge-train-<name> from main
//   2. merges each head in turn with a merge commit. git merges here, so the
//      union rule of .gitattributes is honoured (GitHub’s own merge ignores
//      it). A merge that conflicts stops the train: settle it in the
//      worktree, commit, and run again with --continue
//   3. moves whatever the train’s pull requests added to a frozen page into
//      files (docs-entries.mjs unshare), so the train itself adds no line to
//      a page another pull request adds to; and fails on a conflict marker
//      left in a file
//   4. runs the five checks (npm ci first when the lockfile is not this checkout’s)
//   5. pushes the branch and opens the pull request, its body naming each one
//      it carries; merging it with a merge commit lands them all, and GitHub
//      marks each as merged
//
// It merges nothing into main: the captain does, when the train’s checks are
// green. Node and git alone, and `gh api` to read and open pull requests.
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
export const CHECKS = [['npm', 'run', 'lint'], ['npm', 'test'], ['npm', 'run', 'build'], ['node', 'scripts/health.mjs', '--check', '--skip', 'build'], ['node', 'scripts/docs-check.mjs']];

// { name, prs, continue, open, checks } from the command’s words
export function plan(argv) {
  const flags = new Set(argv.filter((a) => a.startsWith('--')));
  const [name, ...rest] = argv.filter((a) => !a.startsWith('--'));
  const unknown = [...flags].filter((f) => !['--continue', '--no-open', '--no-checks'].includes(f));
  if (unknown.length) throw new Error(`unknown flag ${unknown[0]}`);
  if (!name || !/^[a-z0-9][a-z0-9-]*$/.test(name)) throw new Error('usage: train.mjs <name> <pull request numbers…> [--continue] [--no-open] [--no-checks]: the name is letters, digits and hyphens (6, 6b)');
  const prs = rest.map((n) => Number(String(n).replace(/^#/, '')));
  if (prs.some((n) => !Number.isInteger(n) || n <= 0)) throw new Error(`not a pull request’s number: ${rest.find((n) => !/^#?\d+$/.test(n))}`);
  if (new Set(prs).size !== prs.length) throw new Error('a pull request is listed twice');
  if (!prs.length && !flags.has('--continue')) throw new Error('no pull request listed');
  return { name, prs, continue: flags.has('--continue'), open: !flags.has('--no-open'), checks: !flags.has('--no-checks') };
}

export const branchOf = (name) => `claude/merge-train-${name}`;
export const titleOf = (name, prs) => `Merge train ${name}: ${prs.join(', ')}`;

// the train’s pull request, under the template’s four headings
export function bodyOf({ prs, checks }) {
  return [
    '## What changed',
    '',
    'A merge train: these pull requests, each merged onto today’s `main` with a merge commit, in this order.',
    '',
    ...prs.map((p) => `- #${p.number} ${p.title}`),
    '',
    '## Why',
    '',
    'One run of the checks for all of them, where landing them one at a time restarts every other’s. Built by `node scripts/train.mjs`: git merged them, so the pages that only grow merged by `.gitattributes`, and what they added to a frozen page was moved into files (`scripts/docs-entries.mjs unshare`).',
    '',
    '## Checks',
    '',
    checks.length ? checks.map((c) => `- \`${c.cmd}\`: ${c.ok ? 'passed' : 'FAILED'} (${c.seconds} s)`).join('\n') : 'Not run on the machine (`--no-checks`): CI’s are the checks.',
    '',
    '## Docs',
    '',
    'Each pull request carries its own pages; the train adds none.',
    '',
    'Docs: none, a train merges pull requests that each wrote their own page',
    '',
  ].join('\n');
}

const run = (cwd, cmd, args, opts = {}) => execFileSync(cmd, args, { cwd, maxBuffer: 256 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'], ...opts }).toString().trim();
const say = (line) => console.log(`train: ${line}`);

function repo() {
  const m = run(ROOT, 'git', ['remote', 'get-url', 'origin']).match(/[/:]([^/:]+)\/([^/]+?)(?:\.git)?$/);
  if (!m) throw new Error('origin is not a GitHub repository');
  return `${m[1]}/${m[2]}`;
}

function main() {
  const p = plan(process.argv.slice(2));
  const branch = branchOf(p.name);
  const dir = resolve(ROOT, '..', `train-${p.name}`);
  // (git’s own folder, which in a worktree is not ./.git)
  const state = join(resolve(ROOT, run(ROOT, 'git', ['rev-parse', '--git-common-dir'])), `train-${p.name}.json`);
  const slug = repo();
  const git = (...args) => run(dir, 'git', args);

  let s;
  if (p.continue) {
    if (!existsSync(state) || !existsSync(dir)) throw new Error(`no train ${p.name} to continue`);
    s = JSON.parse(readFileSync(state, 'utf8'));
    if (git('status', '--porcelain')) throw new Error(`${dir} has changes not committed: settle the conflict, commit, then --continue`);
    s.done.push(s.todo.shift()); // the one settled by hand
  } else {
    if (existsSync(dir)) throw new Error(`${dir} is there already: --continue it, or take it away (git worktree remove ${dir})`);
    const prs = p.prs.map((n) => JSON.parse(run(ROOT, 'gh', ['api', `repos/${slug}/pulls/${n}`, '--jq', '{number, title, state, draft, sha: .head.sha}'])));
    const shut = prs.find((x) => x.state !== 'open');
    if (shut) throw new Error(`#${shut.number} is ${shut.state}`);
    run(ROOT, 'git', ['fetch', '--no-tags', 'origin', 'main', ...prs.map((x) => `+refs/pull/${x.number}/head:refs/remotes/train/${x.number}`)]);
    for (const x of prs) if (run(ROOT, 'git', ['rev-parse', `train/${x.number}`]) !== x.sha) throw new Error(`#${x.number} moved while it was fetched: run again`);
    run(ROOT, 'git', ['worktree', 'add', '-b', branch, dir, 'origin/main']);
    s = { base: run(ROOT, 'git', ['rev-parse', 'origin/main']), todo: prs, done: [] };
    say(`${branch} cut from main at ${s.base.slice(0, 8)}, in ${dir}`);
  }
  const keep = () => writeFileSync(state, JSON.stringify(s, null, 2));

  while (s.todo.length) {
    const x = s.todo[0];
    keep();
    const merged = spawnSync('git', ['merge', '--no-ff', '--no-edit', '-m', `Merge pull request #${x.number} into train ${p.name}: ${x.title}`, `train/${x.number}`], { cwd: dir, encoding: 'utf8' });
    if (merged.status !== 0) {
      const files = git('diff', '--name-only', '--diff-filter=U');
      console.error(`train: #${x.number} conflicts with what is before it:\n${files.split('\n').map((f) => `  ${f}`).join('\n')}\nSettle it in ${dir}, commit, then: node scripts/train.mjs ${p.name} --continue\n(or leave it out: git -C ${dir} merge --abort, take it off the list and start the train again)`);
      process.exit(1);
    }
    say(`merged #${x.number} ${x.title}`);
    s.done.push(s.todo.shift());
  }
  keep();

  // what the train’s pull requests added to a frozen page, into files
  const moved = run(dir, 'node', ['scripts/docs-entries.mjs', 'unshare', '--base', s.base]);
  if (!/adds to no frozen page/.test(moved)) {
    console.log(moved);
    git('add', '-A', 'docs', 'proofs');
    git('commit', '-m', `Move what train ${p.name} added to the frozen pages into files\n\nDocs: none, the entries are the pull requests’ own, moved by docs-entries.mjs unshare`);
  }
  const marks = spawnSync('node', ['scripts/conflict-markers.mjs'], { cwd: dir, encoding: 'utf8' });
  if (marks.status !== 0) throw new Error(`a conflict marker was left in:\n${marks.stdout}`);

  const checks = [];
  if (p.checks) {
    const same = existsSync(join(ROOT, 'node_modules')) && readFileSync(join(dir, 'package-lock.json'), 'utf8') === readFileSync(join(ROOT, 'package-lock.json'), 'utf8');
    if (!existsSync(join(dir, 'node_modules'))) {
      if (same) symlinkSync(join(ROOT, 'node_modules'), join(dir, 'node_modules'));
      else spawnSync('npm', ['ci'], { cwd: dir, stdio: 'inherit' });
    }
    for (const [cmd, ...args] of CHECKS) {
      const t = Date.now();
      const r = spawnSync(cmd, args, { cwd: dir, stdio: 'inherit' });
      checks.push({ cmd: [cmd, ...args].join(' '), ok: r.status === 0, seconds: Math.round((Date.now() - t) / 1000) });
      say(`${checks.at(-1).cmd}: ${r.status === 0 ? 'passed' : 'FAILED'}`);
    }
    if (checks.some((c) => !c.ok)) {
      console.error(`train: a check failed, so nothing was pushed. Fix it in ${dir} (or drop the pull request that broke it and start again), then run the checks there and push by hand.`);
      process.exit(1);
    }
  }

  const title = titleOf(p.name, s.done.map((x) => x.number));
  const body = bodyOf({ prs: s.done, checks });
  if (!p.open) { say(`built, not pushed (--no-open): ${dir}\n\n${title}\n\n${body}`); return; }
  // (the hooks’ docs gate runs on this push, as on any)
  if (spawnSync('git', ['push', '-u', 'origin', branch], { cwd: dir, stdio: 'inherit' }).status !== 0) throw new Error(`the push was refused: nothing opened. The train is in ${dir}`);
  const url = run(ROOT, 'gh', ['api', '-X', 'POST', `repos/${slug}/pulls`, '-f', `title=${title}`, '-f', `head=${branch}`, '-f', 'base=main', '-f', `body=${body}`, '--jq', '.html_url']);
  say(`opened ${url}\nWhen its checks are green: merge it with a merge commit, then git worktree remove ${dir}`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  try { main(); } catch (e) { console.error(`train: ${e.message}`); process.exit(1); }
}
