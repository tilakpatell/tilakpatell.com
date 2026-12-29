// What a pull request can break, so CI runs that and no more
// (docs/decisions/2026-12-14-ci-runs-what-a-change-can-break.md).
//
//   code  false when it changes pages alone: a page cannot break the suite,
//         the builds, the worlds, the AI tiers or the multiplayer checks, so
//         those are left out; the docs’ shapes, the tests that read the pages,
//         the Battlefront ledgers and the measure still run
//         (docs/decisions/2026-12-09-ci-for-pages-alone.md)
//   site  false when it changes nothing a browser is served: pages, proofs,
//         tests, and the tooling of the docs and the sessions (TOOL). Lint, the
//         suite and the builds still run; the jobs that open the site in a
//         browser (Worlds, Multiplayer) are left out, since nothing they load
//         or run changed
//
//   node scripts/ci-scope.mjs               prints why, and sets code and site in GITHUB_OUTPUT
//   node scripts/ci-scope.mjs --page-tests  prints the tests that read the pages, for vitest
//
// The files are what the pull request’s merge commit changes against its
// first parent, main (CI checks it out two commits deep for that), as
// scripts/ai-e2e/render/changed.mjs reads them. Anything in doubt runs whole:
// a run by hand, the merge queue’s run, a checkout that is not a merge commit,
// a change git cannot list. Node alone, no install: the Scope job checks out
// this file and little else.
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

// What no browser is served and no browser check runs: the proofs, a test,
// anything else under docs/, the hooks, the other workflows, and the tools
// the docs and the sessions are held by. A short list of names, not “all of
// scripts/”: the dev server and the browser checks import many scripts
// (ci-scope.test.mjs walks their imports and fails if one is listed here).
const TOOL = [
  /^proofs\//,
  /^docs\//,
  /\.test\.(js|jsx|mjs)$/,
  /^\.githooks\//,
  /^\.claude\//,
  /^\.(gitattributes|ignore|cursorignore|aiignore)$/,
  /^skills-lock\.json$/,
  /^\.github\/(?!workflows\/ci\.yml$)/,
  /^scripts\/(coord|docs-check|docs-tree|docs-scope|docs-entries|health|ci-scope|train|stack-census|conflict-markers)\.mjs$/,
  /^scripts\/(health|hooks)\//,
];
export const isTool = (file) => isPage(file) || TOOL.some((r) => r.test(file));

// { code, site, why }: `code` false only for a pull request’s merge commit
// (two parents) whose files are all pages; `site` false only for one whose
// files are all pages or tools.
export function scope({ event, parents, files }) {
  if (event !== 'pull_request') return { code: true, site: true, why: `a ${event || 'local'} run tests everything` };
  if (parents !== 2) return { code: true, site: true, why: 'the checkout is not the pull request’s merge commit, so its change against main is unknown' };
  if (!files.length) return { code: true, site: true, why: 'git listed no files changed, so there is nothing to tell from' };
  const code = files.filter((f) => !isPage(f));
  const site = files.filter((f) => !isTool(f));
  const n = `${files.length} file${files.length === 1 ? '' : 's'}`;
  const some = (list) => `${list.slice(0, 3).join(', ')}${list.length > 3 ? ', …' : ''}`;
  if (site.length) return { code: true, site: true, why: `${n} changed, ${site.length} of them served to a browser or run by its checks (${some(site)})` };
  if (code.length) return { code: true, site: false, why: `${n} changed, ${code.length} not a page (${some(code)}) and none served to a browser` };
  return { code: false, site: false, why: `${n} changed, all of them pages` };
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
    found = { code: true, site: true, why: `git could not list the change (${String(e.message).split('\n')[0]})` };
  }
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `code=${found.code}\nsite=${found.site}\n`);
  if (process.env.GITHUB_ACTIONS && !found.code) console.log(`::notice title=Pages alone::${found.why}: CI runs the pages’ half; Tests, AI, Worlds and Multiplayer are left out (docs/SESSION.md, step 7)`);
  else if (process.env.GITHUB_ACTIONS && !found.site) console.log(`::notice title=Tools alone::${found.why}: Worlds and Multiplayer are left out (docs/SESSION.md, step 7)`);
  console.log(`${found.code ? (found.site ? 'whole' : 'tools alone') : 'pages alone'}: ${found.why}`);
}
