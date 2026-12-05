import { describe, expect, it } from 'vitest';
import { isCode, isDoc, pushedShas, verdict, waiver } from './docs-check.mjs';
import { isBattlefront } from './docs-scope.mjs';

describe('the docs check', () => {
  it('knows code from its tests, its fixtures and its records', () => {
    expect(isCode('src/components/universe/ship.js')).toBe(true);
    expect(isCode('src/index.css')).toBe(true);
    expect(isCode('scripts/health.mjs')).toBe(true);
    expect(isCode('.github/workflows/ci.yml')).toBe(true);
    expect(isCode('cloudflare/play.js')).toBe(true);
    expect(isCode('vite.config.js')).toBe(true);
    expect(isCode('.githooks/pre-push')).toBe(true);
    expect(isCode('.claude/settings.json')).toBe(true);
    expect(isCode('src/components/universe/ship.test.js')).toBe(false);
    expect(isCode('scripts/health/fixtures/tree/src/world/long.js')).toBe(false);
    expect(isCode('src/data/changes/0012.json')).toBe(false);
    expect(isCode('src/data/roles.js')).toBe(false);
    expect(isCode('public/models/x.glb')).toBe(false);
    expect(isCode('package-lock.json')).toBe(false);
  });

  it('knows a page: the docs, a README anywhere, the entry files, a skill', () => {
    expect(isDoc('docs/architecture.md')).toBe(true);
    expect(isDoc('docs/decisions/2026-12-05-x.md')).toBe(true);
    expect(isDoc('scripts/gen3d/README.md')).toBe(true);
    expect(isDoc('AGENTS.md')).toBe(true);
    expect(isDoc('.claude/skills/desktop-jobs/SKILL.md')).toBe(true);
    expect(isDoc('docs/health/budgets.json')).toBe(false);
    expect(isDoc('docs/readme/hero.webp')).toBe(false);
  });

  it('reads the waiver with its reason, and not from a comment', () => {
    expect(waiver('Fix\n\nDocs: none, a fix that changes nothing a page describes')).toBe('a fix that changes nothing a page describes');
    expect(waiver('- Docs: none (the test alone moved, no behaviour)')).toBe('the test alone moved, no behaviour');
    expect(waiver('docs: None — renamed a private helper')).toBe('renamed a private helper');
    expect(waiver('Docs: none')).toBe(null);
    expect(waiver('Docs: none, n/a')).toBe(null);
    expect(waiver('<!-- Docs: none, <why no page changes> -->')).toBe(null);
    expect(waiver('Docs: docs/architecture.md')).toBe(null);
    expect(waiver('')).toBe(null);
  });

  it('passes a change with no code, code with a page, and code with a reason', () => {
    expect(verdict({ files: ['public/a.glb', 'src/data/modelCredits.json'] }).ok).toBe(true);
    expect(verdict({ files: ['src/a.js', 'docs/architecture.md'] }).ok).toBe(true);
    expect(verdict({ files: ['src/a.js'], text: 'Docs: none, a typo in a comment' }).ok).toBe(true);
  });

  it('fails code alone, and names it', () => {
    const v = verdict({ files: ['src/a.js', 'src/a.test.js', 'docs/health/budgets.json'], text: 'Docs: none' });
    expect(v.ok).toBe(false);
    expect(v.code).toEqual(['src/a.js']);
  });

  it('leaves Battlefront out: its code needs no page, the rest still does', () => {
    expect(verdict({ files: ['src/components/battlefront/engine.js', 'scripts/bf2017-import.mjs', 'cloudflare/play.js'] })).toMatchObject({ ok: true, code: [] });
    expect(verdict({ files: ['src/components/battlefront/engine.js'] }).why).toContain('1 file of Battlefront’s left out');
    const mixed = verdict({ files: ['src/lib/bf2web/levels.js', 'src/components/universe/ship.js'] });
    expect(mixed.ok).toBe(false);
    expect(mixed.code).toEqual(['src/components/universe/ship.js']);
    expect(mixed.left).toEqual(['src/lib/bf2web/levels.js']);
  });

  it('knows what is Battlefront’s by its name, or as the Worker’s engine files', () => {
    for (const p of ['src/components/battlefront/engine.js', 'src/lib/bf2017/ai/creature.js', 'src/data/bf2017/x.json', 'scripts/bf2web-warm.mjs', '.github/workflows/bf2web.yml', 'cloudflare/engineCache.js', 'docs/decisions/2026-10-29-bf2-edge-cache.md', 'docs/superpowers/HANDOFF-battlefront.md', 'src/pages/Battlefront.jsx']) expect(isBattlefront(p), p).toBe(true);
    for (const p of ['src/components/galaxy/scene.js', 'src/lib/level/lod.js', 'cloudflare/worker.js', 'scripts/b1-import.mjs', 'docs/architecture.md']) expect(isBattlefront(p), p).toBe(false);
  });

  it('reads the refs git hands its pre-push hook, a delete sending nothing', () => {
    const z = '0'.repeat(40);
    expect(pushedShas(`refs/heads/a ${'a'.repeat(40)} refs/heads/a ${z}\nrefs/heads/gone ${z} refs/heads/gone ${'b'.repeat(40)}\n`)).toEqual(['a'.repeat(40)]);
    expect(pushedShas('')).toEqual([]);
  });
});
