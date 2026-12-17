import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// The universe map's chain's twin (../../universe/post.hit.test.js): the red wash of a hit goes (the owner,
// 2026-12-17, O3), and nothing else in the grade moves.
const src = readFileSync(new URL('./post.js', import.meta.url), 'utf8');

describe('the galaxy’s grade, with no red for a hit', () => {
  it('has no red mix for a hit', () => {
    expect(src).not.toMatch(/vec3\(1, 0\.12, 0\.08\)/);
    expect(src).not.toMatch(/uHit\.mul\(0\.4\)/);
  });

  it('keeps the rest of the grade: its vignette', () => {
    expect(src).toContain('c.mulAssign(u.uVignette.add(u.uRush.mul(0.22))');
  });

  it('lets the scene draw the vignette in, over its own 0.3', () => {
    expect(src).toMatch(/vignette\(k\) \{\s*u\.uVignette\.value = 0\.3 \+ k;/);
    expect(src).toContain('uVignette: uniform(0.3)');
  });
});
