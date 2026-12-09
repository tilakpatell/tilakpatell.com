// Whether a pull request changes pages alone, so CI runs only the pages’ half
// (docs/decisions/2026-12-09-ci-for-pages-alone.md). A page cannot break the
// suite, the builds, the worlds, the AI tiers or the multiplayer check, so a
// pull request of nothing but pages leaves those out; the docs’ shapes, the
// tests that read the pages, the Battlefront ledgers and the measure still run.
//
//   node scripts/ci-scope.mjs               prints why, and sets code=true|false in GITHUB_OUTPUT
//   node scripts/ci-scope.mjs --page-tests  prints the tests that read the pages, for vitest
//
// The files are what the pull request’s merge commit changes against its
// first parent, main (CI checks it out two commits deep for that), as
// scripts/ai-e2e/render/changed.mjs reads them. Anything in doubt runs whole:
// a run by hand, a checkout that is not a merge commit, a change git cannot
// list. Node alone, no install: the Scope job checks out this file and nothing
// else.
import { execFileSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// A page: under docs/, the words, the pictures and the records made for them
// (a test, a tool or a lockfile there is code); and the entry files. Not every
// README: tests read some outside docs/ (public/cc0/README.md,
// src/data/bf2017/physics/NOTES.md), so a page here is narrower than the docs
// gate’s (scripts/docs-check.mjs, `isDoc`).
const PAGE = [
  /^docs\/.+\.(md|webp|jpe?g|png|gif|svg|avif|json|txt|csv|tsv)$/,
  /^(README|AGENTS|CLAUDE|CREDITS)\.md$/,
];

// The tests that read the pages as they are, which the pages’ half runs in
// place of the whole suite: the docs’ own (every test under docs/, held to
// this list by ci-scope.test.mjs) and the private words’, which reads docs/.
// A new test that reads a page joins this list.
export const PAGE_TESTS = ['docs/docs.test.js', 'docs/stack/stack.test.js', 'src/components/dickansh/private.test.js'];

export const isPage = (file) => PAGE.some((r) => r.test(file));

// { code, why }: `code` false only for a pull request’s merge commit (two
// parents) whose files are all pages.
export function scope({ event, parents, files }) {
  if (event !== 'pull_request') return { code: true, why: `a ${event || 'local'} run tests everything` };
  if (parents !== 2) return { code: true, why: 'the checkout is not the pull request’s merge commit, so its change against main is unknown' };
  if (!files.length) return { code: true, why: 'git listed no files changed, so there is nothing to tell from' };
  const code = files.filter((f) => !isPage(f));
  const n = `${files.length} file${files.length === 1 ? '' : 's'}`;
  if (code.length) return { code: true, why: `${n} changed, ${code.length} not a page (${code.slice(0, 3).join(', ')}${code.length > 3 ? ', …' : ''})` };
  return { code: false, why: `${n} changed, all of them pages` };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (process.argv.includes('--page-tests')) {
    console.log(PAGE_TESTS.join(' '));
    process.exit(0);
  }
  const git = (...args) => String(execFileSync('git', args, { encoding: 'utf8' }));
  let found;
  try {
    const parents = git('rev-list', '--parents', '-n', '1', 'HEAD').trim().split(/\s+/).length - 1;
    const files = parents === 2 ? git('diff', '--name-only', 'HEAD^1', 'HEAD').split('\n').filter(Boolean) : [];
    found = scope({ event: process.env.GITHUB_EVENT_NAME, parents, files });
  } catch (e) {
    found = { code: true, why: `git could not list the change (${String(e.message).split('\n')[0]})` };
  }
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `code=${found.code}\n`);
  if (process.env.GITHUB_ACTIONS && !found.code) console.log(`::notice title=Pages alone::${found.why}: CI runs the pages’ half; AI, Worlds and Multiplayer are left out (docs/SESSION.md, step 7)`);
  console.log(`${found.code ? 'whole' : 'pages alone'}: ${found.why}`);
}
