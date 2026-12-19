import { describe, expect, it } from 'vitest';
import { FAN, firstSheetScript, splitThemes, themesOf } from './theme-sheets.mjs';

const IDS = ['jedi', 'sith', 'shire'];

describe('the fan themes’ sheets', () => {
  it('are the fan themes of themes.js', () => {
    expect(FAN).toContain('jedi');
    expect(FAN).toContain('tortuga');
    expect(FAN).not.toContain('aws');
  });

  it('read which fan themes a selector names, none inside a :not()', () => {
    expect(themesOf('[data-theme=jedi] .card', IDS)).toEqual(['jedi']);
    expect(themesOf(':root[data-theme="sith"][data-mode=dark] a', IDS)).toEqual(['sith']);
    expect(themesOf(':is([data-theme=jedi],[data-theme=sith]) h1', IDS)).toEqual(['jedi', 'sith']);
    expect(themesOf('[data-theme=aws] .card', IDS)).toEqual([]);
    expect(themesOf('html:not([data-theme=shire]) .x', IDS)).toBe(null);
    expect(themesOf('[data-theme=jedi] .x:not(.y)', IDS)).toEqual(['jedi']);
  });

  it('take a rule whose every selector is a fan theme’s, each theme its own selectors, its at-rules round it', () => {
    const css = [
      '.a{color:red}',
      '[data-theme=jedi] .a,[data-theme=sith] .a{color:blue}',
      '@media (min-width:600px){[data-theme=shire] .b{color:green}.c{color:gray}}',
      '@supports (display:grid){@media (hover:hover){[data-theme=sith] .d{color:black}}}',
      '[data-theme=jedi] .e,.e{color:pink}',
      'html:not([data-theme=jedi]) .f{color:white}',
      '@keyframes k{0%{opacity:0}to{opacity:1}}',
    ].join('');
    const { rest, sheets } = splitThemes(css, IDS);
    expect(rest).toBe('.a{color:red}@media (min-width:600px){.c{color:gray}}[data-theme=jedi] .e,.e{color:pink}html:not([data-theme=jedi]) .f{color:white}@keyframes k{0%{opacity:0}to{opacity:1}}');
    expect(sheets.jedi).toBe('[data-theme=jedi] .a{color:blue}');
    expect(sheets.sith).toBe('[data-theme=sith] .a{color:blue}@supports (display:grid){@media (hover:hover){[data-theme=sith] .d{color:black}}}');
    expect(sheets.shire).toBe('@media (min-width:600px){[data-theme=shire] .b{color:green}}');
  });

  it('write, before the first paint, the sheet of the theme pinned or of the address', () => {
    const run = ({ theme = null, hash = '' }) => {
      const written = [];
      const doc = { documentElement: { getAttribute: () => theme }, write: (s) => written.push(s) };
      const win = {};
      new Function('window', 'document', 'location', firstSheetScript({ jedi: 'assets/theme-jedi-1.css', shire: 'assets/theme-shire-2.css', tortuga: 'assets/theme-tortuga-3.css' }))(win, doc, { hash });
      return { written, map: win.__themeSheets };
    };
    expect(run({ theme: 'jedi', hash: '#/home' }).written).toEqual(['<link rel="stylesheet" data-theme-sheet="jedi" href="/assets/theme-jedi-1.css" onerror="this.remove()">']);
    expect(run({ theme: 'aws', hash: '#/caribbean' }).written[0]).toContain('theme-tortuga-3.css');
    expect(run({ theme: 'aws', hash: '#/middle-earth/bree?x=1' }).written[0]).toContain('theme-shire-2.css');
    expect(run({ theme: 'aws', hash: '#/home' }).written).toEqual([]);
    expect(run({}).map.jedi).toBe('assets/theme-jedi-1.css');
  });
});
