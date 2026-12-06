import { describe, expect, it } from 'vitest';
import postcss from 'postcss';
import reducedMotion, { underSiteSetting } from './reduced-motion.mjs';

const run = (css) => postcss([reducedMotion()]).process(css, { from: undefined }).css;
const squash = (s) => s.replace(/\s+/g, ' ').trim();

describe('underSiteSetting', () => {
  it('puts a selector under the setting', () => {
    expect(underSiteSetting('.hud-toast')).toBe("html[data-motion='reduced'] .hud-toast");
    expect(underSiteSetting(':where(.hud-toast):not(hud-none)')).toBe("html[data-motion='reduced'] :where(.hud-toast):not(hud-none)");
    expect(underSiteSetting('*::before')).toBe("html[data-motion='reduced'] *::before");
  });
  it('joins a selector that starts at the root onto it', () => {
    expect(underSiteSetting("html[data-mode='dark'] .x")).toBe("html[data-motion='reduced'][data-mode='dark'] .x");
    expect(underSiteSetting('html:not([data-touring]) .site-nav')).toBe("html[data-motion='reduced']:not([data-touring]) .site-nav");
    expect(underSiteSetting(':root .x')).toBe(":root[data-motion='reduced'] .x");
    expect(underSiteSetting('html')).toBe("html[data-motion='reduced']");
  });
  it('leaves an element whose name only starts like the root alone', () => {
    expect(underSiteSetting('htmlish .x')).toBe("html[data-motion='reduced'] htmlish .x");
  });
  it('leaves a selector that already names the setting', () => {
    expect(underSiteSetting("html[data-motion='reduced'] .x")).toBeNull();
  });
});

describe('the step', () => {
  it('copies a reduced-motion block’s rules under the site’s setting, after it', () => {
    const out = run('.a { animation: x 1s; } @media (prefers-reduced-motion: reduce) { .a, .b { animation: none; } } .c { color: red; }');
    expect(squash(out)).toBe(
      squash(".a { animation: x 1s; } @media (prefers-reduced-motion: reduce) { .a, .b { animation: none; } } html[data-motion='reduced'] .a, html[data-motion='reduced'] .b { animation: none; } .c { color: red; }"),
    );
  });
  it('keeps a block inside another at-rule inside it', () => {
    const out = run('@media (min-width: 40rem) { @media (prefers-reduced-motion: reduce) { .a { transition: none; } } }');
    expect(squash(out)).toBe(squash("@media (min-width: 40rem) { @media (prefers-reduced-motion: reduce) { .a { transition: none; } } html[data-motion='reduced'] .a { transition: none; } }"));
  });
  it('carries an at-rule nested in the block', () => {
    const out = run('@media (prefers-reduced-motion: reduce) { @media (pointer: coarse) { .a { animation: none; } } }');
    expect(squash(out)).toContain("@media (pointer: coarse) { html[data-motion='reduced'] .a { animation: none; } }");
  });
  it('does nothing to the other queries', () => {
    const css = '@media (prefers-reduced-motion: no-preference) { .a { animation: x 1s; } } @media (max-width: 640px) { .b { top: 0; } }';
    expect(run(css)).toBe(css);
  });
  it('drops a rule already under the setting rather than doubling it', () => {
    const out = run("@media (prefers-reduced-motion: reduce) { html[data-motion='reduced'] .a { animation: none; } .b { animation: none; } }");
    expect(squash(out)).toContain("html[data-motion='reduced'] .b { animation: none; }");
    expect(out.match(/data-motion/g)).toHaveLength(2);
  });
  it('leaves keyframes where they are', () => {
    const out = run('@media (prefers-reduced-motion: reduce) { @keyframes k { to { opacity: 1; } } .a { animation: k 1s; } }');
    expect(out.match(/@keyframes/g)).toHaveLength(1);
    expect(squash(out)).toContain("html[data-motion='reduced'] .a { animation: k 1s; }");
  });
});
