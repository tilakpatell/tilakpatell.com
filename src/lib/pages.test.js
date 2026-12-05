import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { PAGES, isPagesPath, markPages } from './pages';
import { viewOf } from './view';

describe('the pages that are pages', () => {
  it('are the classic site, /worlds and /changes', () => {
    for (const p of ['/home', '/experience', '/experience/aws', '/projects', '/projects/devspace', '/resume', '/contact', '/travel', '/terminal', '/worlds', '/changes']) expect(isPagesPath(p), p).toBe(true);
  });

  it('are not the map, a world or the front door', () => {
    for (const p of ['/', '/universe', '/universe/home', '/scranton', '/cybertron', '/albuquerque', '/hogwarts', '/galaxy/hoth/surface', '/middle-earth', '/dot-matrix', '/avengers', '/invincible', '/deathstar', '/music', '/homeward', '/worlds-apart']) expect(isPagesPath(p), p).toBe(false);
  });

  it('holds every page of the classic view', () => {
    for (const name of PAGES.split('|')) if (!['worlds', 'changes'].includes(name)) expect(viewOf(`/${name}`), name).toBe('classic');
    for (const p of ['/home', '/experience', '/projects', '/resume', '/contact', '/travel', '/terminal']) expect(isPagesPath(p)).toBe(viewOf(p) === 'classic');
  });

  it('marks the root, and clears the mark on the way into a world', () => {
    const root = { dataset: {} };
    markPages('/home', root);
    expect(root.dataset.pages).toBe('');
    markPages('/scranton', root);
    expect('pages' in root.dataset).toBe(false);
  });

  it('is the list index.html’s first script marks before paint', () => {
    const html = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
    expect(html).toContain(`/^#\\/(${PAGES})(\\/|\\?|$)/.test(location.hash)`);
    expect(html).toContain('dataset.pages');
  });
});
