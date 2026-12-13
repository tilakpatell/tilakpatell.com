import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// The kit's rules weigh (0,0,2): over any one element (Tailwind's preflight
// `button { padding: 0 }`, the base's `h1 { color }`), whichever sheet the
// built page links first, and under any class, so a world's skin wins
// (hud.css's header). A rule that ends in :not(hud-none) alone weighs
// (0,0,1) and ties with the reset, which then wins by coming later.
const here = new URL('./', import.meta.url);
const SHEETS = readdirSync(here)
  .filter((name) => name.endsWith('.css'))
  .map((name) => [`runtime/hud/${name}`, readFileSync(new URL(name, here), 'utf8')]);
const base = readFileSync(new URL('../../index.css', import.meta.url), 'utf8');

/** The places a sheet weighs a rule with one made-up element where the kit asks for two. */
export function light(css) {
  return [...css.matchAll(/:not\(hud-none\)(?!:not\(hud-nil\))/g)].map((m) => css.slice(0, m.index).split('\n').length);
}

describe('the HUD kit outweighs the reset', () => {
  it('finds a rule at (0,0,1), and passes one at (0,0,2)', () => {
    expect(light(':where(.hud-btn):not(hud-none) { padding: 1px; }')).toEqual([1]);
    expect(light('a {}\n:where(.hud-btn):not(hud-none):hover { padding: 1px; }')).toEqual([2]);
    expect(light(':where(.hud-btn):not(hud-none):not(hud-nil)::after { padding: 1px; }')).toEqual([]);
  });

  it('reads the sheets that weigh their rules this way', () => {
    const weighted = SHEETS.filter(([, css]) => css.includes(':not(hud-none)')).map(([name]) => name);
    expect(weighted).toEqual(expect.arrayContaining(['runtime/hud/hud.css', 'runtime/hud/cluster.css', 'runtime/hud/pause.css']));
  });

  it.each(SHEETS)('%s has no rule at (0,0,1)', (_name, css) => {
    expect(light(css)).toEqual([]);
  });

  it('the house key cap in a HUD weighs the same (src/index.css)', () => {
    expect(base).toContain(':where(.hud kbd, kbd.hud-prompt-key, kbd.hud-cap):not(hud-none):not(hud-nil)');
    expect(light(base)).toEqual([]);
  });

  it('a heading in a HUD takes its ink from the HUD, not the page', () => {
    const [, hud] = SHEETS.find(([name]) => name.endsWith('/hud.css'));
    expect(hud).toMatch(/:where\(\.hud :is\(h1, h2, h3, h4\)\):not\(hud-none\):not\(hud-nil\) \{ color: inherit; \}/);
  });
});
