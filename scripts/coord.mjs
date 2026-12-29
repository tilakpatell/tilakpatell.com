// Bounded reader for the coordination issue (#3001) and open pull requests.
// Issue #3001 holds thousands of comments (4+ MB); running `gh issue view 3001 --comments`
// dumps megabytes into an AI session's context. This script fetches only the
// newest page(s) via the GitHub API and prints a compact summary (~2-3 KB).
//
//   node scripts/coord.mjs                    last 10 comments (12 lines each)
//   node scripts/coord.mjs --area <word>      newest comments matching <word> (plus latest INDEX)
//   node scripts/coord.mjs --index            newest INDEX comment from the tail
//   node scripts/coord.mjs --prs              open pull requests, one line each
//   node scripts/coord.mjs --last 15 --lines 20 --pages 4 --body
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const REPO = 'tilakpatell/tilakpatell.com';
export const ISSUE = 3001;
const PER_PAGE = 25;

export function parseArgs(argv = []) {
  const out = { last: 10, lines: 12, pages: 3, area: '', indexOnly: false, prs: false, body: false };
  const num = (i, fallback) => {
    const n = Number(argv[i]);
    return Number.isFinite(n) && n > 0 ? Math.floor(n) : fallback;
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--last') out.last = num(++i, out.last);
    else if (a === '--lines') out.lines = num(++i, out.lines);
    else if (a === '--pages') out.pages = Math.min(10, num(++i, out.pages));
    else if (a === '--area') out.area = String(argv[++i] ?? '').trim();
    else if (a === '--index') out.indexOnly = true;
    else if (a === '--prs') out.prs = true;
    else if (a === '--body') out.body = true;
  }
  return out;
}

// Page numbers (oldest-to-newest) covering the tail of an issue's comments
// without ever paginating from page 1.
export function lastPages(total, perPage = PER_PAGE, maxPages = 1) {
  if (!total || total <= 0) return [];
  const last = Math.ceil(total / perPage);
  const first = Math.max(1, last - Math.max(1, maxPages) + 1);
  const pages = [];
  for (let p = first; p <= last; p++) pages.push(p);
  return pages;
}

export function truncateLines(text = '', maxLines = 12) {
  const all = String(text).replace(/\r\n/g, '\n').trimEnd().split('\n');
  if (all.length <= maxLines) return { text: all.join('\n'), hidden: 0 };
  return { text: all.slice(0, maxLines).join('\n'), hidden: all.length - maxLines };
}

const isIndex = (c) => /^INDEX\b/i.test(String(c.body ?? '').trim());

export function filterComments(comments = [], { area = '', indexOnly = false, last = 10 } = {}) {
  if (indexOnly) {
    const idx = [...comments].reverse().find(isIndex);
    return idx ? [idx] : [];
  }
  if (area) {
    const needle = area.toLowerCase();
    const matched = comments.filter((c) => String(c.body ?? '').toLowerCase().includes(needle));
    const idx = [...comments].reverse().find(isIndex);
    const tail = matched.slice(-last);
    if (idx && !tail.some((c) => c.id === idx.id)) return [idx, ...tail];
    return tail;
  }
  return comments.slice(-last);
}

export function formatComments(comments = [], { maxLines = 12 } = {}) {
  if (!comments.length) return 'No matching comments in the fetched tail.';
  return comments.map((c) => {
    const date = String(c.updated_at || c.created_at || '').slice(0, 16).replace('T', ' ');
    const { text, hidden } = truncateLines(c.body || '', maxLines);
    const more = hidden > 0 ? `\n… (+${hidden} lines; inspect with: gh api repos/${REPO}/issues/comments/${c.id} --jq .body)` : '';
    return `--- #${c.id} · ${date} ---\n${text}${more}`;
  }).join('\n\n');
}

export function formatPrs(prs = []) {
  if (!prs.length) return 'No open pull requests.';
  return prs.map((p) => {
    const files = Array.isArray(p.files) ? p.files.length : (p.changedFiles ?? '?');
    return `#${p.number} [${p.headRefName}] (${files} files) ${p.title}`;
  }).join('\n');
}

function ghJson(args) {
  const out = execFileSync('gh', args, { encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 });
  return JSON.parse(out);
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.prs) {
    const prs = ghJson(['pr', 'list', '--state', 'open', '--limit', '40', '--json', 'number,title,headRefName,changedFiles']);
    console.log(`Open PRs (${prs.length}):\n${formatPrs(prs)}`);
    return;
  }
  const issue = ghJson(['api', `repos/${REPO}/issues/${ISSUE}`]);
  const pagesToFetch = opts.area || opts.indexOnly ? opts.pages : Math.ceil(opts.last / PER_PAGE) + 1;
  const pages = lastPages(issue.comments, PER_PAGE, pagesToFetch);
  const comments = [];
  for (const p of pages) {
    comments.push(...ghJson(['api', `repos/${REPO}/issues/${ISSUE}/comments?per_page=${PER_PAGE}&page=${p}`]));
  }
  const picked = filterComments(comments, opts);
  const header = `#${ISSUE}: ${issue.title} (${issue.comments} total comments; scanned newest ${comments.length})`;
  console.log(header);
  if (opts.body) console.log(`\n${issue.body}\n`);
  console.log(`\n${formatComments(picked, { maxLines: opts.lines })}`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  try {
    main();
  } catch (e) {
    console.error(`coord: ${e.message}`);
    process.exit(1);
  }
}
