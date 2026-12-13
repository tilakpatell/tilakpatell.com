import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// The plumbus factory's steps (PlumbusFactory.jsx's .rm-pf-step) are pressed
// on a tablet: each is at least 44 px to the touch, as every target is
// (docs/health/RULES.md). They were 37.
describe('the plumbus factory’s steps, to the touch', () => {
  it('are each at least 44 px tall', () => {
    const css = readFileSync(new URL('./rickmorty.css', import.meta.url), 'utf8');
    const rule = css.match(/^\.rm-pf-step \{([^}]*)\}/m)?.[1] ?? '';
    const px = Number(rule.match(/min-height:\s*(\d+)px/)?.[1] ?? 0);
    expect(px).toBeGreaterThanOrEqual(44);
  });
});
