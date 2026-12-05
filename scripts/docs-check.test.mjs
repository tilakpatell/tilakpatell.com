import { describe, expect, it } from 'vitest';
import { isCode, isDoc, verdict, waiver } from './docs-check.mjs';

describe('the docs check', () => {
  it('knows code from its tests, its fixtures and its records', () => {
    expect(isCode('src/components/universe/ship.js')).toBe(true);
    expect(isCode('src/index.css')).toBe(true);
    expect(isCode('scripts/health.mjs')).toBe(true);
    expect(isCode('.github/workflows/ci.yml')).toBe(true);
    expect(isCode('cloudflare/play.js')).toBe(true);
    expect(isCode('vite.config.js')).toBe(true);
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
    expect(isDoc('.claude/skills/autopilot/SKILL.md')).toBe(true);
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
});
