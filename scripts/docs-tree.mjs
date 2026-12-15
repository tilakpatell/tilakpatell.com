// The docs in their shapes and their order, checked over the tree as it is
// (docs/DOCUMENTING.md, “What holds this”). Where docs-check.mjs asks of a
// change “did a page change with the code?”, this asks of the whole tree
// “is every page where and how it should be?”: the entry files point at the
// rule pages and say the same, the map of the docs names everything under
// docs/, every decision has its title and its four sections (its index is the
// folder: the rows of the old index are history, and only held to be true),
// every entry that is a file of its own is in its shape (./docs-entries.mjs),
// the architecture map’s index links each of its parts and each part is
// grouped and in path order, and the measure’s three docs numbers (doc-map,
// doc-paths, doc-size) are within their budgets.
//
// Battlefront is left out (./docs-scope.mjs): its decisions are held to no
// shape and need no row, and its group in the architecture map keeps the
// order it was written in.
//
// Node alone, no install and no network, so CI’s Docs check, the deploy and
// the git hook run it before anything is built. docs/docs.test.js runs it in
// `npm test` and tests each rule.
//
//   problems(root, { asTheyAre }) → Promise<[{ check, file, problem }]>
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { makeContext } from './health/context.mjs';
import docMap from './health/doc-map.mjs';
import docPaths from './health/doc-paths.mjs';
import docSize from './health/doc-size.mjs';
import { entryProblems } from './docs-entries.mjs';
import { BATTLEFRONT_GROUP, isBattlefront } from './docs-scope.mjs';

export const ROOT = fileURLToPath(new URL('..', import.meta.url));

// what every session must be pointed at, whichever tool reads which file
export const POINTS = ['docs/README.md', 'docs/SESSION.md', 'docs/DOCUMENTING.md', 'docs/health/RULES.md'];
export const COMMANDS = ['npm run lint', 'npm test', 'npm run build', 'node scripts/health.mjs --check --skip build', 'node scripts/docs-check.mjs'];
export const ENTRY_FILES = ['AGENTS.md', 'CLAUDE.md'];
// the one line in which the entry files differ: the reader each is for
const READER = /^This file is read by .*$/m;

export const DECISION_SECTIONS = ['## Context', '## Decision', '## Consequences', '## Revisit when'];
// decisions written before the shape was checked, on other headings. The
// list only shrinks: an entry leaves it when it is brought to the shape, and
// none is added (a check below fails one that is back in shape or gone).
export const AS_THEY_ARE = [
  '2026-10-12-hoth-at-the-records-clamp.md',
  '2026-10-12-no-frame-waits-for-a-shader-on-webgpu.md',
  '2026-12-05-planets-a-whole-reach-apart.md',
];
export const HANDOFF_SECTIONS = ['## The designs', '## Landed', '## Left', '## Checks', '## The owner’s rules'];

// the architecture map: an index, and its parts in a folder beside it, each
// with its list of entries under PARTS_HEADING
export const MAP_INDEX = 'docs/architecture.md';
export const MAP_PARTS = 'docs/architecture';
export const PARTS_HEADING = '## Where things live';

const headings = (markdown) => markdown.split('\n').filter((l) => l.startsWith('## ')).map((l) => l.trim());

// the wanted ## headings appear in the page in that order (others may stand
// between them); the first one missing or out of place, or null
export function inOrder(markdown, wanted) {
  const page = headings(markdown);
  let at = 0;
  for (const h of wanted) {
    const i = page.indexOf(h, at);
    if (i < 0) return h;
    at = i + 1;
  }
  return null;
}

// the decisions index’s rows, in the order they stand: [{ date, file }]
export const decisionRows = (index) => [...index.matchAll(/^\| (\d{4}-\d{2}-\d{2}) \| \[[^\]]*\]\((\d{4}-\d{2}-\d{2}-[^)]+\.md)\)/gm)].map((m) => ({ date: m[1], file: m[2] }));

// the first pair of neighbours out of order by `key`, or null
export function outOfOrder(rows, key) {
  for (let i = 1; i < rows.length; i++) if (key(rows[i]).localeCompare(key(rows[i - 1])) < 0) return [rows[i - 1], rows[i]];
  return null;
}

// the architecture map’s parts: every list item between PARTS_HEADING and
// the next ## heading, with the ### group it stands in (null when it stands
// in none) and its key, the first backticked path, lower-cased
export function partsOf(markdown) {
  const lines = markdown.split('\n');
  const start = lines.findIndex((l) => l.trim() === PARTS_HEADING);
  if (start < 0) return [];
  const out = [];
  let group = null;
  for (const line of lines.slice(start + 1)) {
    if (line.startsWith('## ')) break;
    if (line.startsWith('### ')) group = line.slice(4).trim();
    else if (line.startsWith('- ')) {
      const m = line.match(/^- `([^`]+)`/);
      out.push({ group, key: m ? m[1].toLowerCase() : null, line: line.slice(0, 80) });
    }
  }
  return out;
}

function architectureProblems(markdown, file) {
  const parts = partsOf(markdown);
  const out = [];
  if (!parts.length) return [{ check: 'architecture-order', file, problem: `no list of parts under “${PARTS_HEADING}”` }];
  for (const p of parts) {
    if (p.group === BATTLEFRONT_GROUP) continue;
    if (!p.group) out.push({ check: 'architecture-order', file, problem: `an entry under no ### group: ${p.line}` });
    if (!p.key) out.push({ check: 'architecture-order', file, problem: `an entry that does not open with its backticked path: ${p.line}` });
  }
  const groups = [...new Set(parts.map((p) => p.group).filter((g) => g && g !== BATTLEFRONT_GROUP))];
  for (const g of groups) {
    const pair = outOfOrder(parts.filter((p) => p.group === g && p.key), (p) => p.key);
    if (pair) out.push({ check: 'architecture-order', file, problem: `in “${g}”, \`${pair[1].key}\` stands after \`${pair[0].key}\`: the entries go in path order` });
  }
  return out;
}

const budgetOf = (root, id) => {
  try { return JSON.parse(readFileSync(join(root, 'docs/health/budgets.json'), 'utf8'))[id]; } catch { return undefined; }
};

// `asTheyAre`: the older decisions kept off their shape (a test’s own tree
// passes its own list)
export async function problems(root = ROOT, { asTheyAre = AS_THEY_ARE } = {}) {
  const out = [];
  const add = (check, file, problem) => out.push({ check, file, problem });
  const read = (p) => (existsSync(join(root, p)) ? readFileSync(join(root, p), 'utf8') : null);

  // the entry files, and the session page’s checks
  for (const file of ENTRY_FILES) {
    const md = read(file);
    if (md == null) { add('entry-files', file, 'missing'); continue; }
    for (const p of [...POINTS, ...COMMANDS]) if (!md.includes(p)) add('entry-files', file, `does not name ${p}`);
  }
  const bodies = ENTRY_FILES.map((f) => read(f)?.replace(READER, ''));
  if (bodies.every((b) => b != null) && new Set(bodies).size > 1) add('entry-files', ENTRY_FILES.join(' and '), 'say different things: but for the line that names its reader, each is the other’s copy');
  const session = read('docs/SESSION.md');
  for (const c of COMMANDS) if (!session?.includes(c)) add('entry-files', 'docs/SESSION.md', `does not list ${c}`);

  // the map of the docs: a folder by a row of its own or of something in it
  // (`superpowers/specs/`), a file by its own name
  const map = read('docs/README.md') ?? '';
  for (const e of readdirSync(join(root, 'docs'), { withFileTypes: true })) {
    if (e.name === 'README.md' || e.name.endsWith('.test.js')) continue;
    const name = e.isDirectory() ? `${e.name}/` : e.name;
    if (!map.includes(e.isDirectory() ? `\`${name}` : `\`${name}\``)) add('docs-map', 'docs/README.md', `does not name \`${name}\``);
  }

  // the decisions: their shape, their index, its order
  const dir = join(root, 'docs/decisions');
  const entries = existsSync(dir) ? readdirSync(dir).filter((f) => /^\d{4}-\d{2}-\d{2}-.+\.md$/.test(f) && !isBattlefront(f)).sort() : [];
  for (const f of entries) {
    const text = readFileSync(join(dir, f), 'utf8');
    const missing = inOrder(text, DECISION_SECTIONS);
    if (!/^# \S/.test(text)) add('decision-shape', `docs/decisions/${f}`, 'does not open with the decision as a # title: the index is made from it');
    if (missing && !asTheyAre.includes(f)) add('decision-shape', `docs/decisions/${f}`, `has no “${missing}” where the four sections go (docs/decisions/_template.md)`);
    if (!missing && asTheyAre.includes(f)) add('decision-shape', 'scripts/docs-tree.mjs', `${f} is in shape now: take it off AS_THEY_ARE`);
  }
  for (const f of asTheyAre) if (!entries.includes(f)) add('decision-shape', 'scripts/docs-tree.mjs', `${f} is gone: take it off AS_THEY_ARE`);
  const index = read('docs/decisions/README.md') ?? '';
  const rows = decisionRows(index);
  // a decision needs no row: the index is the folder, listed by each file’s
  // title (node scripts/docs-entries.mjs decisions). The rows that stand, from
  // before, are held to name what is there, by its date, in order.
  for (const r of rows) if (!entries.includes(r.file) && !(isBattlefront(r.file) && existsSync(join(dir, r.file)))) add('decision-index', 'docs/decisions/README.md', `names ${r.file}, which is not there`);
  for (const r of rows) if (!r.file.startsWith(r.date)) add('decision-index', 'docs/decisions/README.md', `dates ${r.file} ${r.date}`);
  const pair = outOfOrder(rows.filter((r) => !isBattlefront(r.file)), (r) => r.date);
  if (pair) add('decision-index', 'docs/decisions/README.md', `${pair[1].file} stands after ${pair[0].file}: the rows go oldest first`);

  // the entries that are files of their own: what landed, what is left, a proof’s note
  for (const p of entryProblems(root)) add('entries', p.file, p.problem);

  // the hand-off’s template
  const template = read('docs/superpowers/HANDOFF-_template.md');
  const missing = template == null ? 'the file' : inOrder(template, HANDOFF_SECTIONS);
  if (missing) add('handoff-template', 'docs/superpowers/HANDOFF-_template.md', `has no “${missing}”`);

  // the architecture map: an index that links every part and holds no
  // entries itself; each part grouped, each group in path order
  const mapIndex = read(MAP_INDEX);
  const partFiles = existsSync(join(root, MAP_PARTS)) ? readdirSync(join(root, MAP_PARTS)).filter((f) => f.endsWith('.md')).sort() : [];
  if (mapIndex != null) {
    for (const f of partFiles) if (!mapIndex.includes(`](architecture/${f})`)) add('architecture-index', MAP_INDEX, `does not link its part architecture/${f}`);
    if (mapIndex.includes(PARTS_HEADING) || /^- `/m.test(mapIndex)) add('architecture-index', MAP_INDEX, `holds entries: an entry goes in its part, under ${MAP_PARTS}/`);
  }
  for (const f of partFiles) {
    const md = read(`${MAP_PARTS}/${f}`);
    if (md.includes(PARTS_HEADING)) out.push(...architectureProblems(md, `${MAP_PARTS}/${f}`));
  }

  // the measure’s three docs numbers, against their budgets
  const ctx = await makeContext(root, { dirs: [] });
  for (const run of [docMap, docPaths, docSize]) {
    const m = await run(ctx);
    const b = budgetOf(root, m.id);
    if (typeof b === 'number' && m.value > b) add(m.id, m.detail[0]?.file ?? 'docs/', `${m.value} ${m.unit} over a budget of ${b} (${m.label}): ${m.detail.slice(0, 4).map((d) => d.note ?? d.file).join('; ')}`);
  }
  return out;
}

export const describeProblems = (list) => list.map((p) => `  [${p.check}] ${p.file}: ${p.problem}`).join('\n');
