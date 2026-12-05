// The docs keep their shapes (docs/DOCUMENTING.md): the entry files point at
// the rule pages, the map of the docs names everything under docs/, every
// decision has its four sections and its row in the index, and the templates
// pass their own checks. What needs the whole tree (a folder of src/ with no
// architecture entry, a path that is gone) is the measure’s: scripts/health/
// doc-map.mjs and doc-paths.mjs. The helpers live in this file because a
// docs test has no module of its own to import from.
import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const DIR = fileURLToPath(new URL('.', import.meta.url));
const ROOT = join(DIR, '..');
const read = (p) => readFileSync(join(ROOT, p), 'utf8');

const headings = (markdown) => markdown.split('\n').filter((l) => l.startsWith('## ')).map((l) => l.trim());

// the wanted ## headings appear in the page in that order (others may stand
// between them); the first one missing or out of place is named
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

describe('the entry files', () => {
  // what a session must be pointed at, whichever tool reads which file
  const POINTS = ['docs/README.md', 'docs/SESSION.md', 'docs/DOCUMENTING.md', 'docs/health/RULES.md', '.claude/skills/autopilot/SKILL.md'];
  const COMMANDS = ['npm run lint', 'npm test', 'npm run build', 'node scripts/health.mjs --check --skip build', 'node scripts/docs-check.mjs'];
  for (const file of ['AGENTS.md', 'CLAUDE.md']) {
    it(`${file} points at every rule page and lists the checks`, () => {
      const md = read(file);
      expect([...POINTS, ...COMMANDS].filter((p) => !md.includes(p))).toEqual([]);
    });
  }
  it('the session page lists the same checks', () => {
    const md = read('docs/SESSION.md');
    expect(COMMANDS.filter((c) => !md.includes(c))).toEqual([]);
  });
});

describe('the map of the docs', () => {
  it('names every folder and file straight under docs/', () => {
    const map = read('docs/README.md');
    const unnamed = readdirSync(DIR, { withFileTypes: true })
      .filter((e) => e.name !== 'README.md' && !e.name.endsWith('.test.js'))
      .map((e) => (e.isDirectory() ? `${e.name}/` : e.name))
      // a folder by a row of its own or of something in it (`superpowers/specs/`)
      .filter((name) => !map.includes(name.endsWith('/') ? `\`${name}` : `\`${name}\``));
    expect(unnamed).toEqual([]);
  });
});

describe('the decisions', () => {
  const SECTIONS = ['## Context', '## Decision', '## Consequences', '## Revisit when'];
  // written before this test, on other headings. The list only shrinks: an
  // entry leaves it when it is brought to the shape, and none is added.
  const AS_THEY_ARE = [
    '2026-10-12-hoth-at-the-records-clamp.md',
    '2026-10-12-no-frame-waits-for-a-shader-on-webgpu.md',
    '2026-10-28-bf2web-pipeline.md',
    '2026-10-29-bf2-active-cache.md',
    '2026-10-29-bf2-cache-failure.md',
    '2026-10-29-bf2-cache-quota.md',
    '2026-10-29-bf2-deploy-continuity.md',
    '2026-10-29-bf2-edge-cache.md',
    '2026-10-29-bf2-entry-return.md',
    '2026-10-29-bf2-quit-preload-return.md',
    '2026-12-05-planets-a-whole-reach-apart.md',
  ];
  const dir = join(DIR, 'decisions');
  const entries = readdirSync(dir).filter((f) => /^\d{4}-\d{2}-\d{2}-.+\.md$/.test(f));
  const index = read('docs/decisions/README.md');

  it('the template has the four sections', () => {
    expect(inOrder(read('docs/decisions/_template.md'), SECTIONS)).toBe(null);
  });
  it('every entry has the four sections, in order', () => {
    const off = entries.filter((f) => !AS_THEY_ARE.includes(f)).map((f) => [f, inOrder(readFileSync(join(dir, f), 'utf8'), SECTIONS)]).filter(([, missing]) => missing);
    expect(off).toEqual([]);
  });
  it('the list of older entries names only files that are there and still off the shape', () => {
    expect(AS_THEY_ARE.filter((f) => !entries.includes(f) || !inOrder(readFileSync(join(dir, f), 'utf8'), SECTIONS))).toEqual([]);
  });
  it('every entry has its row in the index', () => {
    expect(entries.filter((f) => !index.includes(`](${f})`))).toEqual([]);
  });
  it('the index names no entry that is gone', () => {
    const rows = [...index.matchAll(/\]\((\d{4}-\d{2}-\d{2}-[^)]+\.md)\)/g)].map((m) => m[1]);
    expect(rows.filter((f) => !entries.includes(f))).toEqual([]);
  });
});

describe('the hand-off’s template', () => {
  it('has the five sections DOCUMENTING.md gives a hand-off', () => {
    expect(inOrder(read('docs/superpowers/HANDOFF-_template.md'), ['## The designs', '## Landed', '## Left', '## Checks', '## The owner’s rules'])).toBe(null);
  });
});
