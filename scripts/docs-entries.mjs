// An entry is a file (docs/decisions/2026-12-14-an-entry-is-a-file.md). What
// every pull request used to add as a line to a page shared with every other
// pull request (a record of what landed, the decisions’ index, the proofs’
// import list, the proofs’ notes) is a small file of its own, in a folder
// read as one, so two pull requests never write the same line:
//
//   what landed in an area     docs/superpowers/landed/<area>/<date>-<slug>.md
//   a new line of “Left”       docs/superpowers/left/<area>/<slug>.md
//   a proof’s note             docs/stack/lean/<Module>.md
//   a decision’s row           nothing: the index is the folder (decisions, below)
//   a proof’s import           nothing: lake builds every file under proofs/Proofs/
//
// The pages that were added to (FROZEN) stay as history and take no more
// lines. Until WINDOW_ENDS the docs gate only says so when a change still
// adds to one; from that day it refuses the change.
//
//   node scripts/docs-entries.mjs new landed <area> "<the entry’s name>"   # start an entry, print its path
//   node scripts/docs-entries.mjs new left <area> "<what is left>"
//   node scripts/docs-entries.mjs unshare [--base origin/main]             # move this branch’s added lines into files, and put the frozen pages back as main has them
//   node scripts/docs-entries.mjs decisions                                # the decisions’ index, oldest first, from the folder
//
// Node alone: no install, no network.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));

// the last day a change may still add to a frozen page
export const WINDOW_ENDS = '2026-12-21';

export const LANDED = 'docs/superpowers/landed';
export const LEFT = 'docs/superpowers/left';
export const PROOF_NOTES = 'docs/stack/lean';
export const PROOFS = 'proofs/Proofs';
const RECORD = /^docs\/superpowers\/landed\/([a-z0-9-]+)\.md$/;
const PROOF_ROW = /^- `proofs\/Proofs\/(\w+)\.lean`[:\s]*/;
const ENTRY_START = /^(?:- )?\*\*([^*]+)\*\*/;

// the pages that take no more lines: which lines of a change count as added
// to one (`counts`), and what is done instead (`now`)
export const FROZEN = [
  { id: 'record', test: (f) => RECORD.test(f), counts: (l) => l.trim() !== '', now: `a file of its own: ${LANDED}/<area>/<date>-<slug>.md` },
  { id: 'decisions-index', test: (f) => f === 'docs/decisions/README.md', counts: (l) => /^\| \d{4}-\d{2}-\d{2} \|/.test(l), now: 'no row: the index is the folder (node scripts/docs-entries.mjs decisions)' },
  { id: 'proof-imports', test: (f) => f === 'proofs/Proofs.lean', counts: (l) => /import/.test(l), now: `no import: lake builds every file under ${PROOFS}/` },
  { id: 'proof-notes', test: (f) => f === 'docs/stack/lean.md', counts: (l) => PROOF_ROW.test(l), now: `a note of its own: ${PROOF_NOTES}/<Module>.md` },
];
export const frozen = (file) => FROZEN.find((p) => p.test(file)) ?? null;

// of the lines a change adds, by file ({ file: [line] }), those added to a
// frozen page: [{ file, id, now, lines }]
export function oldForm(added = {}) {
  const out = [];
  for (const [file, lines] of Object.entries(added)) {
    const page = frozen(file);
    const counted = page ? lines.filter(page.counts) : [];
    if (counted.length) out.push({ file, id: page.id, now: page.now, lines: counted });
  }
  return out;
}

// what the gate says of them: a notice inside the window, a refusal after
export function oldFormVerdict(found, today) {
  if (!found.length) return { ok: true, text: '' };
  const late = today > WINDOW_ENDS;
  const text = [
    `docs-check: ${found.length} frozen page${found.length === 1 ? '' : 's'} added to (docs/DOCUMENTING.md, “An entry is a file”)${late ? '' : `; allowed until ${WINDOW_ENDS}, refused after`}:`,
    ...found.map((f) => `  ${f.file}: ${f.lines.length} line${f.lines.length === 1 ? '' : 's'}; instead, ${f.now}`),
    '  node scripts/docs-entries.mjs unshare    # moves them, and puts the pages back as main has them',
  ].join('\n');
  return { ok: !late, text };
}

export const slug = (name = '') => name.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[’'`]/g, '')
  .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').split('-').slice(0, 12).join('-');

// a link beside the old page, as it reads from one folder deeper
const deeper = (text) => text.replace(/\]\((?![a-z][a-z0-9+.-]*:|#|\/)([^)\s]+)\)/gi, '](../$1)');

// the entries among a record’s added lines: each opens with its bold name
// (as a list item or a paragraph) and holds the lines under it. → { writes:
// [{ path, text }], dropped: [line] } (`dropped`: text under no bold name)
export function recordEntries(area, lines, today) {
  const entries = [];
  const dropped = [];
  for (const line of lines) {
    const m = line.match(ENTRY_START);
    if (m) entries.push({ name: m[1].trim(), item: line.startsWith('- '), lines: [line.replace(/^- /, '')] });
    else if (entries.length) entries.at(-1).lines.push(entries.at(-1).item ? line.replace(/^ {2}/, '') : line);
    else if (line.trim()) dropped.push(line);
  }
  const taken = new Set();
  const writes = entries.map((e) => {
    const date = e.lines[0].match(/\d{4}-\d{2}-\d{2}/)?.[0] ?? today;
    let path = `${LANDED}/${area}/${date}-${slug(e.name)}.md`;
    for (let n = 2; taken.has(path); n++) path = `${LANDED}/${area}/${date}-${slug(e.name)}-${n}.md`;
    taken.add(path);
    return { path, text: `# ${e.name}\n\n${deeper(e.lines.join('\n').trim())}\n` };
  });
  return { writes, dropped };
}

// a proof’s rows among the lines added to the Lean page, each a note
export function proofNotes(lines) {
  const writes = [];
  const dropped = [];
  for (const line of lines) {
    const m = line.match(PROOF_ROW);
    if (m) writes.push({ path: `${PROOF_NOTES}/${m[1]}.md`, text: `# \`${PROOFS}/${m[1]}.lean\`\n\n${deeper(line.replace(PROOF_ROW, '').trim())}\n` });
    else if (line.trim()) dropped.push(line);
  }
  return { writes, dropped };
}

// what `unshare` does with one frozen page’s added lines
export function unshared(file, lines, today) {
  const page = frozen(file);
  if (page?.id === 'record') return recordEntries(file.match(RECORD)[1], lines, today);
  if (page?.id === 'proof-notes') return proofNotes(lines);
  // an index row or an import: derived from the folder, so only the line goes
  return { writes: [], dropped: lines.filter((l) => l.trim() && !page?.counts(l)) };
}

// the decisions, oldest first, each by its title: [{ date, file, title }]
export function decisions(root = ROOT) {
  const dir = join(root, 'docs/decisions');
  return readdirSync(dir).filter((f) => /^\d{4}-\d{2}-\d{2}-.+\.md$/.test(f)).sort().map((file) => ({
    date: file.slice(0, 10),
    file,
    title: readFileSync(join(dir, file), 'utf8').match(/^# (.+)$/m)?.[1].trim() ?? file,
  }));
}

// the entry folders out of their shape, for the tree check (docs-tree.mjs):
// [{ file, problem }]
export function entryProblems(root = ROOT) {
  const out = [];
  const dirs = (p) => (existsSync(join(root, p)) ? readdirSync(join(root, p), { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name) : []);
  const files = (p) => (existsSync(join(root, p)) ? readdirSync(join(root, p), { withFileTypes: true }).filter((e) => e.isFile()).map((e) => e.name) : []);
  const titled = (p) => /^# \S/.test(readFileSync(join(root, p), 'utf8'));
  for (const area of dirs(LANDED)) {
    for (const f of files(`${LANDED}/${area}`)) {
      const p = `${LANDED}/${area}/${f}`;
      if (!/^\d{4}-\d{2}-\d{2}-[a-z0-9-]+\.md$/.test(f)) out.push({ file: p, problem: 'an entry of what landed is named <date>-<slug>.md' });
      else if (!titled(p)) out.push({ file: p, problem: 'an entry opens with its name, as a # title' });
    }
  }
  for (const area of dirs(LEFT)) {
    if (!existsSync(join(root, `docs/superpowers/HANDOFF-${area}.md`))) out.push({ file: `${LEFT}/${area}/`, problem: `no hand-off is named ${area} (docs/superpowers/HANDOFF-${area}.md)` });
    for (const f of files(`${LEFT}/${area}`)) {
      const p = `${LEFT}/${area}/${f}`;
      if (!/^[a-z0-9-]+\.md$/.test(f)) out.push({ file: p, problem: 'a line of “Left” is named <slug>.md' });
      else if (!titled(p)) out.push({ file: p, problem: 'a line of “Left” opens with what is left, as a # title' });
    }
  }
  // a proof’s note is of a proof that is there
  for (const f of files(PROOF_NOTES)) {
    if (f.endsWith('.md') && !existsSync(join(root, `${PROOFS}/${f.slice(0, -3)}.lean`))) out.push({ file: `${PROOF_NOTES}/${f}`, problem: `is the note of ${PROOFS}/${f.slice(0, -3)}.lean, which is not there` });
  }
  return out;
}

// the lines a diff adds, by file, from `git diff -U0`
export function addedBy(diff = '') {
  const out = {};
  let file = null;
  for (const line of diff.split('\n')) {
    if (line.startsWith('+++ ')) file = line.startsWith('+++ b/') ? line.slice(6) : null;
    else if (file && line.startsWith('+') && !line.startsWith('+++')) (out[file] ??= []).push(line.slice(1));
  }
  return out;
}

const git = (...args) => execFileSync('git', args, { cwd: ROOT, maxBuffer: 256 * 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore'] }).toString();
const FROZEN_PATHS = ['docs/superpowers/landed', 'docs/decisions/README.md', 'proofs/Proofs.lean', 'docs/stack/lean.md'];

// the lines added to the frozen pages between `base` and `head` (the working
// tree when `head` is null)
export function addedToFrozen(base, head = null) {
  try { return addedBy(git('diff', '-U0', '--no-color', base, ...(head ? [head] : []), '--', ...FROZEN_PATHS)); } catch { return {}; }
}

function main() {
  const [cmd, ...rest] = process.argv.slice(2);
  const today = new Date().toISOString().slice(0, 10);
  if (cmd === 'decisions') {
    console.log(['| date | the decision |', '| --- | --- |', ...decisions().map((d) => `| ${d.date} | [${d.title}](${d.file}) |`)].join('\n'));
    return;
  }
  if (cmd === 'new') {
    const [kind, area, ...words] = rest;
    const name = words.join(' ').trim();
    if (!['landed', 'left'].includes(kind) || !/^[a-z0-9-]+$/.test(area ?? '') || !name) throw new Error('usage: new landed|left <area> "<the entry’s name>"');
    const path = kind === 'landed' ? `${LANDED}/${area}/${today}-${slug(name)}.md` : `${LEFT}/${area}/${slug(name)}.md`;
    if (existsSync(join(ROOT, path))) throw new Error(`${path} is there already`);
    mkdirSync(dirname(join(ROOT, path)), { recursive: true });
    writeFileSync(join(ROOT, path), kind === 'landed' ? `# ${name}\n\n**${name}** (${today}, \`<the branch>\`). <The files, what changed, the numbers measured.>\n` : `# ${name}\n\n<Enough said for a session to start on it.>\n`);
    console.log(path);
    return;
  }
  if (cmd === 'unshare') {
    const at = rest.indexOf('--base');
    const main_ = at >= 0 ? rest[at + 1] : 'origin/main';
    const base = git('merge-base', main_, 'HEAD').trim();
    const found = oldForm(addedToFrozen(base));
    const all = addedToFrozen(base);
    if (!found.length) { console.log('docs-entries: this branch adds to no frozen page'); return; }
    for (const { file } of found) {
      const { writes, dropped } = unshared(file, all[file], today);
      for (const w of writes) {
        if (existsSync(join(ROOT, w.path))) { console.log(`  kept    ${w.path} (there already)`); continue; }
        mkdirSync(dirname(join(ROOT, w.path)), { recursive: true });
        writeFileSync(join(ROOT, w.path), w.text);
        console.log(`  wrote   ${w.path}`);
      }
      git('checkout', main_, '--', file);
      console.log(`  put back ${file} as ${main_} has it`);
      for (const l of dropped) console.log(`  NOT CARRIED, a line that is no entry: ${l.slice(0, 120)}`);
    }
    console.log('docs-entries: read the files written, then commit them with the pages put back');
    return;
  }
  throw new Error('usage: docs-entries.mjs new landed|left <area> "<name>" | unshare [--base <ref>] | decisions');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  try { main(); } catch (e) { console.error(`docs-entries: ${e.message}`); process.exit(1); }
}
