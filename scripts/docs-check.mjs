// The docs gate (docs/DOCUMENTING.md). Two questions:
//
//   the change: did code change with no page changing, and no line saying
//     why none was needed?
//   the tree:   is every page where and how it should be? (./docs-tree.mjs)
//
// The same script runs at every gate, so a session meets the same answer
// on its machine, on the pull request and before the deploy:
//
//   node scripts/docs-check.mjs                   # by hand: this branch and the working tree against origin/main, and the tree
//   node scripts/docs-check.mjs --committed       # the Claude Code hook before a push: the commits alone; the tree a warning
//   node scripts/docs-check.mjs --pre-push        # the git hook (.githooks/pre-push): the refs git is pushing, read from stdin
//   node scripts/docs-check.mjs --base HEAD^1     # CI’s Docs check: the pull request’s merge commit against main
//   node scripts/docs-check.mjs --files <list>    # the deploy: the files a push changed, a path a line
//   node scripts/docs-check.mjs --tree            # the tree alone (CI’s CI job)
//   node scripts/docs-check.mjs --change          # the change alone (the Claude Code hook as a turn ends)
//
// The change is also asked whether it adds a line to a page that takes no
// more (./docs-entries.mjs: an entry is a file of its own, so two pull
// requests never write the same line): said until that script’s
// WINDOW_ENDS, refused after.
//
// The line that says why no page changed, in a commit message of the change
// (read everywhere) or the pull request’s body (read by CI, from the file
// DOCS_TEXT_FILE names, or DOCS_TEXT; a file because a train’s many bodies
// outgrow what one environment variable may hold):
//
//   Docs: none, <why no page changes>
//
// Battlefront is left out of both (./docs-scope.mjs). Node alone: no install, no network. Whether the page written is the right
// one is the session’s judgement and the reviewer’s; this only refuses the
// silent change and the page out of its shape.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { addedToFrozen, oldForm, oldFormVerdict } from './docs-entries.mjs';
import { isBattlefront } from './docs-scope.mjs';
import { describeProblems, problems } from './docs-tree.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));

// what counts as how the site works: its code, its tools, its servers, its
// pipelines, its hooks. Tests, fixtures and data records (the ship’s log,
// the health snapshot, a baked table) are not: a record is written by a
// tool, and the tool is the thing with a page.
const CODE = [
  /^src\/.+\.(js|jsx|css)$/,
  /^scripts\/.+\.(mjs|js|py)$/,
  /^cloudflare\//,
  /^supabase\//,
  /^\.github\/workflows\//,
  /^\.githooks\//,
  /^\.claude\/settings\.json$/,
  /^public\/sw\.js$/,
  /^(vite|vitest\.[a-z]+|eslint|tailwind|postcss)\.config\.js$/,
  /^wrangler\.jsonc$/,
];
const NOT_CODE = [/\.test\.(js|jsx|mjs)$/, /(^|\/)fixtures\//, /^src\/data\//];

// what counts as a page: the docs, any README, the entry files, a skill
const DOCS = [/^docs\/.+\.md$/, /(^|\/)README\.md$/, /^(AGENTS|CLAUDE|CREDITS)\.md$/, /^\.claude\/skills\/.+\.md$/];

export const isCode = (file) => CODE.some((r) => r.test(file)) && !NOT_CODE.some((r) => r.test(file));
export const isDoc = (file) => DOCS.some((r) => r.test(file));

// the waiver’s reason, or null. A comment is not a waiver (the pull request
// template shows the line in one), and a reason is a few words at least.
export function waiver(text = '') {
  const shown = text.replace(/<!--[\s\S]*?-->/g, '');
  const m = shown.match(/^[ \t>*-]*Docs:[ \t]*none\b[ \t,.:;()–—-]*(.*)$/im);
  const why = m?.[1].replace(/[)\s.]+$/, '').trim() ?? '';
  return why.length >= 10 ? why : null;
}

// { ok, why, code, docs, left }: `files` the paths the change touches,
// `text` the commit messages and the pull request’s body. Battlefront’s
// code is left out (./docs-scope.mjs): it needs no page.
export function verdict({ files = [], text = '' }) {
  const left = files.filter((f) => isCode(f) && isBattlefront(f));
  const code = files.filter((f) => isCode(f) && !isBattlefront(f));
  const docs = files.filter(isDoc);
  const also = left.length ? `; ${left.length} file${left.length === 1 ? '' : 's'} of Battlefront’s left out` : '';
  if (!code.length) return { ok: true, why: `no code changed that needs a page${also}`, code, docs, left };
  if (docs.length) return { ok: true, why: `${docs.length} page${docs.length === 1 ? '' : 's'} changed with the code${also}`, code, docs, left };
  const reason = waiver(text);
  if (reason) return { ok: true, why: `waived: ${reason}${also}`, code, docs, left };
  return { ok: false, why: 'code changed, no page did, and no line says why', code, docs, left };
}

// git’s pre-push stdin: `<local ref> <local sha> <remote ref> <remote sha>`
// a line; the shas to check (a delete pushes nothing, so it is none)
export const pushedShas = (stdin = '') => stdin.split('\n').map((l) => l.trim().split(/\s+/)).filter((p) => p.length >= 4 && !/^0+$/.test(p[1])).map((p) => p[1]);

export const advice = (v) => [
  `docs-check: ${v.why}.`,
  '',
  `${v.code.length} file${v.code.length === 1 ? '' : 's'} of code changed, the first of them:`,
  ...v.code.slice(0, 8).map((f) => `  ${f}`),
  '',
  'Write the change down in the page docs/DOCUMENTING.md names for it (most',
  'often the part’s entry under docs/architecture/, or its hand-off), and',
  'commit it with the code. When no page describes what changed, say so in',
  'one line of a commit message (or, for CI, the pull request’s body):',
  '',
  '  Docs: none, <why no page changes>',
].join('\n');

const git = (...args) => execFileSync('git', args, { cwd: ROOT, maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore'] }).toString();
const lines = (s) => s.split('\n').map((l) => l.trim()).filter(Boolean);
const flag = (name) => process.argv.includes(name);
const valueOf = (name) => {
  const i = process.argv.indexOf(name);
  return i > 0 ? process.argv[i + 1] : null;
};
const mergeBase = (sha) => { try { return git('merge-base', 'origin/main', sha).trim(); } catch { return null; } };
const messages = (range) => { try { return git('log', '--format=%B', range); } catch { return ''; } };

// the change to judge, by the mode the flags name; null when there is
// nothing to compare with (no origin/main, as in a fresh clone not fetched).
// `ranges` are the [base, head] pairs it spans (head null: the working
// tree), for the lines it adds; the deploy’s list of files has none
function change() {
  const fromFile = process.env.DOCS_TEXT_FILE ? readFileSync(process.env.DOCS_TEXT_FILE, 'utf8') : '';
  const extra = `${fromFile}\n${process.env.DOCS_TEXT ?? ''}\n${process.env.PR_BODY ?? ''}`;
  const list = valueOf('--files');
  if (list) return { files: lines(readFileSync(list, 'utf8')), text: extra, ranges: [] };
  if (flag('--pre-push')) {
    let stdin = '';
    try { stdin = readFileSync(0, 'utf8'); } catch { /* no refs: nothing pushed */ }
    const files = new Set();
    const ranges = [];
    let text = extra;
    for (const sha of pushedShas(stdin)) {
      const base = mergeBase(sha);
      if (!base) return null;
      ranges.push([base, sha]);
      for (const f of lines(git('diff', '--name-only', base, sha))) files.add(f);
      text += `\n${messages(`${base}..${sha}`)}`;
    }
    return { files: [...files], text, ranges };
  }
  const base = valueOf('--base') ?? mergeBase('HEAD');
  if (!base) return null;
  if (flag('--committed')) return { files: lines(git('diff', '--name-only', base, 'HEAD')), text: `${extra}\n${messages(`${base}..HEAD`)}`, ranges: [[base, 'HEAD']] };
  // against the working tree, so a change not yet committed is counted; and
  // the files git does not know yet
  const files = [...new Set([...lines(git('diff', '--name-only', base)), ...lines(git('ls-files', '--others', '--exclude-standard'))])];
  return { files, text: `${extra}\n${messages(`${base}..HEAD`)}`, ranges: [[base, null]] };
}

async function main() {
  let failed = false;
  if (!flag('--tree')) {
    const c = change();
    if (!c) console.log('docs-check: no origin/main to compare with (git fetch origin main); the change not checked');
    else {
      const v = verdict(c);
      if (v.ok) console.log(`docs-check: the change is ok (${v.why})`);
      else { console.error(advice(v)); failed = true; }
      // the lines it adds to a page that takes no more (./docs-entries.mjs)
      const added = {};
      for (const [base, head] of c.ranges) for (const [f, l] of Object.entries(addedToFrozen(base, head))) (added[f] ??= []).push(...l);
      const old = oldFormVerdict(oldForm(added), process.env.DOCS_TODAY ?? new Date().toISOString().slice(0, 10));
      if (old.text) console[old.ok ? 'warn' : 'error'](old.text);
      if (!old.ok) failed = true;
    }
  }
  if (flag('--change')) { if (failed) process.exit(1); return; }
  // the tree: a failure everywhere but where the change alone is the gate
  // (a push), since a page out of shape on main is not the pusher’s to fix
  // before they may push
  const tree = await problems(ROOT);
  const warnOnly = flag('--committed') || flag('--pre-push');
  if (!tree.length) console.log('docs-check: the tree is ok (every page in its shape and its order)');
  else if (warnOnly) console.warn(`docs-check: ${tree.length} page${tree.length === 1 ? '' : 's'} out of shape (CI will fail on these; docs/DOCUMENTING.md):\n${describeProblems(tree)}`);
  else { console.error(`\ndocs-check: ${tree.length} page${tree.length === 1 ? '' : 's'} out of shape (docs/DOCUMENTING.md):\n${describeProblems(tree)}`); failed = true; }
  if (failed) process.exit(1);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main().catch((e) => { console.error(`docs-check: ${e.message}`); process.exit(1); });
