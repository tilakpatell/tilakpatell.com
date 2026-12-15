// The docs keep their shapes and their order (docs/DOCUMENTING.md). The rules
// are scripts/docs-tree.mjs’s, which CI’s Docs check, the CI job and the
// deploy run with Node alone; here they run in `npm test` over the real
// tree, and each is tried on a small tree made for it.
import { describe, expect, it } from 'vitest';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { COMMANDS, POINTS, ROOT, decisionRows, describeProblems, inOrder, outOfOrder, partsOf, problems } from '../scripts/docs-tree.mjs';
import { ONE_READ } from '../scripts/health/doc-size.mjs';

const DIR = fileURLToPath(new URL('.', import.meta.url));

// a tree that passes every rule, for a test to break one thing in
function tree(changes = {}) {
  const root = mkdtempSync(join(tmpdir(), 'docs-tree-'));
  const entry = `${POINTS.join('\n')}\n${COMMANDS.join('\n')}\n`;
  const files = {
    'AGENTS.md': entry,
    'CLAUDE.md': entry,
    'docs/README.md': '`SESSION.md` `architecture.md` `architecture/` `decisions/` `superpowers/` `health/`',
    'docs/SESSION.md': COMMANDS.join('\n'),
    'docs/architecture.md': '# A\n\n| [Pages](architecture/pages.md) | the pages |\n',
    'docs/architecture/pages.md': '# A\n\n## Where things live\n\n### Pages\n\n- `src/a/` — a.\n- `src/b/` — b.\n\n### Battlefront\n\n- Hoth on the engine.\n- `src/lib/bf2017/z/` — z.\n- `src/components/battlefront/c/` — c.\n\n## Next\n',
    'docs/decisions/README.md': '| 2026-01-01 | [One](2026-01-01-one.md): x |\n| 2026-01-02 | [Two](2026-01-02-two.md): y |\n',
    'docs/decisions/2026-01-01-one.md': '# One\n\n## Context\n\n## Decision\n\n## Consequences\n\n## Revisit when\n',
    'docs/decisions/2026-01-02-two.md': '# Two\n\n## Context\n\n## Decision\n\n## Consequences\n\n## Revisit when\n',
    'docs/superpowers/HANDOFF-_template.md': '## The designs\n## Landed\n## Left\n## Checks\n## The owner’s rules\n',
    'docs/health/budgets.json': '{ "doc-map": 0, "doc-paths": 0, "doc-size": 0 }',
    'src/a/x.js': '',
    'src/b/x.js': '',
    ...changes,
  };
  for (const [file, text] of Object.entries(files)) {
    if (text == null) continue;
    mkdirSync(dirname(join(root, file)), { recursive: true });
    writeFileSync(join(root, file), text);
  }
  return root;
}
const own = (root) => problems(root, { asTheyAre: [] });
const checks = async (changes) => (await own(tree(changes))).map((p) => p.check);

describe('the docs, as they are', () => {
  it('have every page in its shape and its order', async () => {
    const found = await problems(ROOT);
    expect(found, describeProblems(found)).toEqual([]);
  });
});

describe('the rules, each on a tree made for it', () => {
  it('a tree that keeps them all passes', async () => {
    expect(await own(tree())).toEqual([]);
  });

  it('an entry file must name every rule page and every check', async () => {
    expect(await checks({ 'AGENTS.md': POINTS.join('\n') })).toContain('entry-files');
    expect(await checks({ 'CLAUDE.md': null })).toContain('entry-files');
  });

  it('the two entry files say the same, but for the line that names the reader', async () => {
    const entry = `${POINTS.join('\n')}\n${COMMANDS.join('\n')}\n`;
    expect(await checks({ 'AGENTS.md': `This file is read by every agent.\n${entry}`, 'CLAUDE.md': `This file is read by Claude Code.\n${entry}` })).toEqual([]);
    expect(await checks({ 'CLAUDE.md': `${entry}One more row.\n` })).toEqual(['entry-files']);
  });

  it('the map of the docs must name what stands under docs/', async () => {
    expect(await checks({ 'docs/new.md': 'x' })).toEqual(['docs-map']);
  });

  it('a decision keeps its title and its four sections, and needs no row: the index is the folder', async () => {
    expect(await checks({ 'docs/decisions/2026-01-02-two.md': '# Two\n## Context\n## Decision\n' })).toEqual(['decision-shape']);
    expect(await checks({ 'docs/decisions/2026-01-02-two.md': '## Context\n\n## Decision\n\n## Consequences\n\n## Revisit when\n' })).toEqual(['decision-shape']);
    expect(await checks({ 'docs/decisions/2026-01-03-three.md': readFileSync(join(DIR, 'decisions/_template.md'), 'utf8') })).toEqual([]);
    expect(await checks({ 'docs/decisions/README.md': '| 2026-01-01 | [Gone](2026-01-01-gone.md) |\n' })).toEqual(['decision-index', 'doc-paths']);
    expect(await checks({ 'docs/decisions/README.md': '| 2026-01-02 | [Two](2026-01-02-two.md): y |\n| 2026-01-01 | [One](2026-01-01-one.md): x |\n' })).toEqual(['decision-index']);
  });

  it('each part of the architecture map is grouped, each group in path order', async () => {
    const swap = '# A\n\n## Where things live\n\n### Pages\n\n- `src/b/` — b.\n- `src/a/` — a.\n\n## Next\n';
    expect(await checks({ 'docs/architecture/pages.md': swap })).toEqual(['architecture-order']);
    const loose = '# A\n\n## Where things live\n\n- `src/a/` — a.\n- `src/b/` — b.\n\n## Next\n';
    expect(await checks({ 'docs/architecture/pages.md': loose })).toEqual(['architecture-order', 'architecture-order']);
    expect(await checks({ 'docs/architecture/prose.md': '# B\n\n## The runtime\n\nNo list.\n', 'docs/architecture.md': '[P](architecture/pages.md) [R](architecture/prose.md)' })).toEqual([]);
  });

  it('the map’s index links every part, and holds no entries of its own', async () => {
    expect(await checks({ 'docs/architecture/more.md': '# More\n' })).toEqual(['architecture-index']);
    expect(await checks({ 'docs/architecture.md': '[P](architecture/pages.md)\n\n- `src/a/` — a.\n' })).toEqual(['architecture-index']);
  });

  it('a living page fits one read, a record of what landed need not', async () => {
    const long = 'x'.repeat(ONE_READ + 1);
    expect(await checks({ 'docs/SESSION.md': `${COMMANDS.join('\n')}\n${long}` })).toEqual(['doc-size']);
    expect(await checks({ 'docs/superpowers/landed/pages.md': long, 'docs/superpowers/specs/2026-01-01-long-design.md': long })).toEqual([]);
  });

  it('an entry that is a file of its own keeps its shape', async () => {
    expect(await checks({ 'docs/superpowers/landed/pages/2026-01-01-a-thing.md': '# A thing\n' })).toEqual([]);
    expect(await checks({ 'docs/superpowers/landed/pages/a-thing.md': '# A thing\n' })).toEqual(['entries']);
    expect(await checks({ 'docs/superpowers/left/pages/x.md': `# X\n\n\`src/gone.js\`` })).toEqual(['entries', 'doc-paths']);
  });

  it('a folder of src with no entry is doc-map’s, a path that is gone doc-paths’', async () => {
    expect(await checks({ 'src/d/x.js': '' })).toEqual(['doc-map']);
    expect(await checks({ 'docs/SESSION.md': `${COMMANDS.join('\n')}\n\`src/gone.js\`` })).toEqual(['doc-paths']);
  });

  it('Battlefront is left out: its decisions, its pages, its group’s order, its folders', async () => {
    expect(await own(tree({
      'docs/decisions/2026-01-03-bf2-cache.md': '# No sections, no row',
      'docs/superpowers/HANDOFF-battlefront.md': `\`src/gone.js\` ${'x'.repeat(ONE_READ + 1)}`,
      'src/components/battlefront/engine.js': '',
      'src/lib/bf2017/x.js': '',
    }))).toEqual([]);
  });
});

describe('the helpers', () => {
  it('inOrder names the first heading missing or out of place', () => {
    expect(inOrder('## A\n## X\n## B', ['## A', '## B'])).toBe(null);
    expect(inOrder('## B\n## A', ['## A', '## B'])).toBe('## B');
  });
  it('decisionRows and outOfOrder read the index', () => {
    const rows = decisionRows('| 2026-01-02 | [b](2026-01-02-b.md): x |\n| 2026-01-01 | [a](2026-01-01-a.md): y |');
    expect(rows).toEqual([{ date: '2026-01-02', file: '2026-01-02-b.md' }, { date: '2026-01-01', file: '2026-01-01-a.md' }]);
    expect(outOfOrder(rows, (r) => r.date)?.[1].file).toBe('2026-01-01-a.md');
  });
  it('partsOf reads each entry’s group and key', () => {
    expect(partsOf('## Where things live\n\n### G\n\n- `src/B/` — b.\n- text\n\n## Next\n- `src/x/`').map((p) => [p.group, p.key])).toEqual([['G', 'src/b/'], ['G', null]]);
  });
});
