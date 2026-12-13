import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { ROUTE_CORNERS, routeCorners, routeTheme } from './themes';

describe('routeTheme', () => {
  it('gives a page its own colours, matched whole', () => {
    expect(routeTheme('/middle-earth')).toBe('shire');
    expect(routeTheme('/middle-earth/mordor')).toBe('mordor');
    expect(routeTheme('/caribbean')).toBe('tortuga');
    expect(routeTheme('/home')).toBeUndefined();
  });

  it('dresses every Middle-earth chapter in the Shire’s', () => {
    for (const p of ['/middle-earth/bree', '/middle-earth/weathertop', '/middle-earth/cirith-ungol']) expect(routeTheme(p), p).toBe('shire');
  });

  it('ends a prefix at a slash', () => {
    expect(routeTheme('/middle-earthly')).toBeUndefined();
  });

  it('wants an address', () => {
    expect(routeTheme('')).toBeUndefined();
    expect(routeTheme(undefined)).toBeUndefined();
  });

  it('leaves the other worlds’ inner pages alone', () => {
    for (const p of ['/c-137/citadel', '/dot-matrix/64', '/projects/devspace/x']) expect(routeTheme(p), p).toBeUndefined();
  });

  it('keeps Avengers HQ’s colours under every building’s address', () => {
    for (const p of ['/avengers', '/avengers/compound', '/avengers/compound/gate', '/avengers/compound/hangar', '/avengers/nowhere']) expect(routeTheme(p), p).toBe('stark');
    expect(routeTheme('/avengersx')).toBeUndefined();
  });
});

describe('routeCorners', () => {
  it('gives a game its character’s corners', () => {
    expect(routeCorners('/c-137')).toBe('round');
    expect(routeCorners('/c-137/citadel')).toBe('round');
    expect(routeCorners('/galaxy')).toBe('hairline');
    expect(routeCorners('/galaxy/hoth/surface')).toBe('hairline');
    expect(routeCorners('/universe')).toBe('tight');
    expect(routeCorners('/cybertron')).toBe('square');
    expect(routeCorners('/dot-matrix/minecraft')).toBe('square');
  });

  it('takes the longest prefix, so Mordor is forged inside the Shire’s soft', () => {
    expect(routeCorners('/middle-earth/bree')).toBe('soft');
    expect(routeCorners('/middle-earth/mordor')).toBe('hairline');
  });

  it('is round only where the place is: Rick and Morty’s', () => {
    expect(Object.entries(ROUTE_CORNERS).filter(([, look]) => look === 'round').map(([route]) => route)).toEqual(['/c-137', '/curve']);
  });

  it('dresses the Curve as C-137: the portal’s colours, round', () => {
    expect(routeTheme('/curve')).toBe('portal');
    expect(routeCorners('/curve')).toBe('round');
  });

  it('leaves the classic pages to the colour', () => {
    for (const p of ['/', '/home', '/projects', '/travel', '/universex', '/galaxyx', undefined, '']) expect(routeCorners(p), String(p)).toBeUndefined();
  });

  it('draws every look it names', () => {
    const css = readFileSync(new URL('../index.css', import.meta.url), 'utf8');
    for (const look of new Set(Object.values(ROUTE_CORNERS))) {
      const rule = css.match(new RegExp(`:root\\[data-corners='${look}'\\]\\s*{([^}]*)}`))?.[1] ?? '';
      for (const token of ['--r-card', '--r-panel', '--r-btn', '--r-chip']) expect(rule, `${look} ${token}`).toContain(`${token}:`);
    }
  });
});
