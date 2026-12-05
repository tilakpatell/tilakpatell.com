// A change leaves its page (docs/DOCUMENTING.md): a pull request that changes
// how the site works changes a doc in the same pull request, or says in a
// line why none was needed. This is the check that holds it.
//
//   node scripts/docs-check.mjs               # this branch and the working tree, against origin/main
//   node scripts/docs-check.mjs --base HEAD^1 # CI's: the pull request's merge commit against main
//
// The waiver is one line, in the pull request's body (CI reads PR_BODY) or
// in a commit message of the branch:
//
//   Docs: none, <why no page changes>
//
// It reads names and words only: no network, no install. Whether the page
// written is the right one is the session's judgement and the reviewer's;
// this only refuses the silent change.
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));

// what counts as how the site works: its code, its tools, its servers, its
// pipelines. Tests, fixtures and data records (the ship's log, the health
// snapshot, a baked table) are not: a record is written by a tool, and the
// tool is the thing with a page.
const CODE = [
  /^src\/.+\.(js|jsx|css)$/,
  /^scripts\/.+\.(mjs|js|py)$/,
  /^cloudflare\//,
  /^supabase\//,
  /^\.github\/workflows\//,
  /^public\/sw\.js$/,
  /^(vite|vitest\.[a-z]+|eslint|tailwind|postcss)\.config\.js$/,
  /^wrangler\.jsonc$/,
];
const NOT_CODE = [/\.test\.(js|jsx|mjs)$/, /(^|\/)fixtures\//, /^src\/data\//];

// what counts as a page: the docs, any README, the entry files, a skill
const DOCS = [/^docs\/.+\.md$/, /(^|\/)README\.md$/, /^(AGENTS|CLAUDE|CREDITS)\.md$/, /^\.claude\/skills\/.+\.md$/];

export const isCode = (file) => CODE.some((r) => r.test(file)) && !NOT_CODE.some((r) => r.test(file));
export const isDoc = (file) => DOCS.some((r) => r.test(file));

// the waiver's reason, or null. A comment is not a waiver (the pull request
// template shows the line in one), and a reason is a few words at least.
export function waiver(text = '') {
  const shown = text.replace(/<!--[\s\S]*?-->/g, '');
  const m = shown.match(/^[ \t>*-]*Docs:[ \t]*none\b[ \t,.:;()–—-]*(.*)$/im);
  const why = m?.[1].replace(/[)\s.]+$/, '').trim() ?? '';
  return why.length >= 10 ? why : null;
}

// { ok, why, code, docs }: `files` the paths the change touches, `text` the
// pull request's body and the branch's commit messages
export function verdict({ files = [], text = '' }) {
  const code = files.filter(isCode);
  const docs = files.filter(isDoc);
  if (!code.length) return { ok: true, why: 'no code changed', code, docs };
  if (docs.length) return { ok: true, why: `${docs.length} page${docs.length === 1 ? '' : 's'} changed with the code`, code, docs };
  const reason = waiver(text);
  if (reason) return { ok: true, why: `waived: ${reason}`, code, docs };
  return { ok: false, why: 'code changed, no page did, and no line says why', code, docs };
}

const git = (...args) => execFileSync('git', args, { cwd: ROOT, maxBuffer: 64 * 1024 * 1024 }).toString();
const lines = (s) => s.split('\n').map((l) => l.trim()).filter(Boolean);

function main() {
  const at = process.argv.indexOf('--base');
  const given = at > 0 ? process.argv[at + 1] : null;
  let base = given;
  if (!base) {
    try { base = git('merge-base', 'origin/main', 'HEAD').trim(); } catch {
      console.log('docs-check: no origin/main to compare with (git fetch origin main); nothing checked');
      return;
    }
  }
  // against the working tree, so a change not yet committed is counted; and
  // the files git does not know yet
  const files = [...new Set([...lines(git('diff', '--name-only', base)), ...lines(git('ls-files', '--others', '--exclude-standard'))])];
  let messages = '';
  try { messages = git('log', '--format=%B', `${base}..HEAD`); } catch { /* a shallow clone: the body alone */ }
  const v = verdict({ files, text: `${process.env.PR_BODY ?? ''}\n${messages}` });
  if (v.ok) { console.log(`docs-check: ok (${v.why})`); return; }
  console.error([
    `docs-check: ${v.why}.`,
    '',
    `${v.code.length} file${v.code.length === 1 ? '' : 's'} of code changed, the first of them:`,
    ...v.code.slice(0, 8).map((f) => `  ${f}`),
    '',
    'Either write the change down, in the page docs/DOCUMENTING.md names for it',
    '(most often the part’s entry in docs/architecture.md or its hand-off),',
    'or, when no page describes what changed, say so in one line of the pull',
    'request’s body or a commit message:',
    '',
    '  Docs: none, <why no page changes>',
  ].join('\n'));
  process.exit(1);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
