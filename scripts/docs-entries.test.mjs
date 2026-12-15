import { describe, expect, it } from 'vitest';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { WINDOW_ENDS, addedBy, decisions, entryProblems, frozen, oldForm, oldFormVerdict, proofNotes, recordEntries, slug, unshared } from './docs-entries.mjs';

function tree(files) {
  const root = mkdtempSync(join(tmpdir(), 'docs-entries-'));
  for (const [file, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, file)), { recursive: true });
    writeFileSync(join(root, file), text);
  }
  return root;
}

describe('the pages that take no more lines', () => {
  it('are the records, the decisions’ index, the proofs’ imports and the Lean page’s rows', () => {
    expect(frozen('docs/superpowers/landed/universe.md')?.id).toBe('record');
    expect(frozen('docs/decisions/README.md')?.id).toBe('decisions-index');
    expect(frozen('proofs/Proofs.lean')?.id).toBe('proof-imports');
    expect(frozen('docs/stack/lean.md')?.id).toBe('proof-notes');
    expect(frozen('docs/superpowers/landed/universe/2026-12-14-a.md')).toBe(null);
    expect(frozen('docs/superpowers/landed/README.md')).toBe(null);
    expect(frozen('docs/superpowers/HANDOFF-universe.md')).toBe(null);
  });

  it('a change adds to one only by the lines that are entries', () => {
    const found = oldForm({
      'docs/superpowers/landed/runtime.md': ['', '**A thing** (2026-12-14). Done.'],
      'docs/decisions/README.md': ['The index is the folder.', '| 2026-12-14 | [A](2026-12-14-a.md) |'],
      'docs/stack/lean.md': ['- A gotcha about the cache.'],
      'proofs/Proofs.lean': ['public import Proofs.A'],
      'docs/architecture/shared.md': ['- `src/a/` — a.'],
    });
    expect(found.map((f) => [f.file, f.lines.length])).toEqual([['docs/superpowers/landed/runtime.md', 1], ['docs/decisions/README.md', 1], ['proofs/Proofs.lean', 1]]);
  });

  it('are said inside the window and refused after it', () => {
    const found = oldForm({ 'proofs/Proofs.lean': ['public import Proofs.A'] });
    expect(oldFormVerdict([], '2099-01-01')).toEqual({ ok: true, text: '' });
    expect(oldFormVerdict(found, WINDOW_ENDS).ok).toBe(true);
    expect(oldFormVerdict(found, WINDOW_ENDS).text).toContain('proofs/Proofs.lean');
    expect(oldFormVerdict(found, '2099-01-01').ok).toBe(false);
  });
});

describe('a branch’s added lines, moved into files', () => {
  it('a record’s lines become an entry each, named by its date and its bold name', () => {
    const lines = [
      '',
      '- **The X-wing, whole** (2026-12-13; [the audit](../../research/a.md), [a site](https://example.com/a.md)):',
      '  - 620,145 triangles.',
      '',
      '**Ultra draws Astra’s pixels** (`claude/ultra`). `src/lib/resolution.js`, see [the hand-off](../HANDOFF-runtime.md#left).',
    ];
    const { writes, dropped } = recordEntries('runtime', lines, '2026-12-14');
    expect(dropped).toEqual([]);
    expect(writes.map((w) => w.path)).toEqual(['docs/superpowers/landed/runtime/2026-12-13-the-x-wing-whole.md', 'docs/superpowers/landed/runtime/2026-12-14-ultra-draws-astras-pixels.md']);
    expect(writes[0].text).toBe('# The X-wing, whole\n\n**The X-wing, whole** (2026-12-13; [the audit](../../../research/a.md), [a site](https://example.com/a.md)):\n- 620,145 triangles.\n');
    expect(writes[1].text).toContain('[the hand-off](../../HANDOFF-runtime.md#left)');
  });

  it('two entries of one name on one day keep a file each, and text under no name is said', () => {
    const { writes, dropped } = recordEntries('a', ['loose words', '**One** (2026-01-01).', '**One** (2026-01-01).'], '2026-01-02');
    expect(writes.map((w) => w.path)).toEqual(['docs/superpowers/landed/a/2026-01-01-one.md', 'docs/superpowers/landed/a/2026-01-01-one-2.md']);
    expect(dropped).toEqual(['loose words']);
  });

  it('a proof’s row becomes its note; an index row and an import only go', () => {
    expect(proofNotes(['- `proofs/Proofs/Sky.lean`: the sky (`src/a.js`).', 'a rule reworded']))
      .toEqual({ writes: [{ path: 'docs/stack/lean/Sky.md', text: '# `proofs/Proofs/Sky.lean`\n\nthe sky (`src/a.js`).\n' }], dropped: ['a rule reworded'] });
    expect(unshared('docs/decisions/README.md', ['| 2026-12-14 | [A](2026-12-14-a.md) |'], '2026-12-14')).toEqual({ writes: [], dropped: [] });
    expect(unshared('proofs/Proofs.lean', ['public import Proofs.A'], '2026-12-14')).toEqual({ writes: [], dropped: [] });
    expect(unshared('docs/superpowers/landed/a.md', ['**One** (2026-01-01).'], '2026-01-02').writes).toHaveLength(1);
  });

  it('slug is plain, and addedBy reads a diff’s added lines by file', () => {
    expect(slug('The Curve’s globes: café, 4k & “more”')).toBe('the-curves-globes-cafe-4k-more');
    expect(addedBy('--- a/x.md\n+++ b/x.md\n@@ -1,0 +2 @@\n+one\n-gone\n+two\n--- a/y\n+++ /dev/null\n@@\n+++ b/z.md\n+three')).toEqual({ 'x.md': ['one', 'two'], 'z.md': ['three'] });
  });
});

describe('the folders, read as one', () => {
  it('the decisions’ index is the folder, oldest first, by each file’s title', () => {
    const root = tree({ 'docs/decisions/2026-01-02-two.md': '# Two\n', 'docs/decisions/2026-01-01-one.md': '# One: first\n\n## Context\n', 'docs/decisions/README.md': 'x', 'docs/decisions/_template.md': '# <t>' });
    expect(decisions(root)).toEqual([{ date: '2026-01-01', file: '2026-01-01-one.md', title: 'One: first' }, { date: '2026-01-02', file: '2026-01-02-two.md', title: 'Two' }]);
  });

  it('an entry keeps its name and its title, a line of “Left” its hand-off, a note its proof', () => {
    const ok = {
      'docs/superpowers/landed/moon/2026-01-01-a-thing.md': '# A thing\n',
      'docs/superpowers/landed/moon.md': 'the old record',
      'docs/superpowers/HANDOFF-moon.md': 'x',
      'docs/superpowers/left/moon/the-far-side.md': '# The far side\n',
      'docs/stack/lean/Sky.md': '# `proofs/Proofs/Sky.lean`\n',
      'proofs/Proofs/Sky.lean': '',
    };
    expect(entryProblems(tree(ok))).toEqual([]);
    const bad = entryProblems(tree({
      ...ok,
      'docs/superpowers/landed/moon/a-thing.md': '# No date\n',
      'docs/superpowers/landed/moon/2026-01-02-b.md': 'no title',
      'docs/superpowers/left/mars/x.md': '# No hand-off\n',
      'docs/superpowers/left/moon/y.md': 'no title',
      'docs/stack/lean/Gone.md': '# x\n',
    })).map((p) => p.file).sort();
    expect(bad).toEqual(['docs/stack/lean/Gone.md', 'docs/superpowers/landed/moon/2026-01-02-b.md', 'docs/superpowers/landed/moon/a-thing.md', 'docs/superpowers/left/mars/', 'docs/superpowers/left/moon/y.md']);
  });
});
