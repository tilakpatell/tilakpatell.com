import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// The owner, 2026-12-17 (#3001, 7799523034, O3): the red wash of a hit goes. A hit is told at the sight, in the hand
// and by the lens (lib/feel/film.js: the exposure's dip, the vignette while critical), and the grade is otherwise as
// it was.
const src = readFileSync(new URL('./post.js', import.meta.url), 'utf8');

describe('the map’s grade, with no red for a hit', () => {
  it('has no red mix for a hit', () => {
    expect(src).not.toMatch(/vec3\(1\.0, 0\.12, 0\.08\)/);
    expect(src).not.toMatch(/uHit \* 0\.4/);
  });

  it('keeps the rest of the grade: its vignette, the exposure before the curve, the fringe a hit adds', () => {
    expect(src).toContain('c *= 1.0 - min(uVignette + uRush *');
    expect(src).toContain('lin *= uExposure;');
    expect(src).toContain('base + 0.0054 * rush + 0.0034 * hit');
  });

  it('lets the scene draw the vignette in, over its own 0.3', () => {
    expect(src).toMatch(/vignette\(k\) \{\s*grade\.uniforms\.uVignette\.value = 0\.3 \+ k;/);
    expect(src).toContain('uVignette: { value: 0.3 }');
  });
});
