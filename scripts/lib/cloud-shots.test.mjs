import { describe, expect, it } from 'vitest';
import { LOW_VIEWS, SETS, VIEWS, headingOf, pages, pick, plan } from './cloud-shots.mjs';

describe('the cloud lane’s proof shots', () => {
  it('takes the angles a proof is owed: orbit, flight height, the ground at eye level, inside a cloud, toward and away from the sun', () => {
    const by = (test) => VIEWS.filter(test).length;
    expect(by((v) => v.h === 'orbit')).toBeGreaterThan(0);
    expect(by((v) => v.h >= 5 && v.h <= 15)).toBeGreaterThan(0);
    expect(by((v) => v.h < 0.003)).toBeGreaterThan(0);
    expect(by((v) => v.name.startsWith('inside-the-cloud'))).toBeGreaterThan(0);
    expect(by((v) => v.face === 'toward')).toBeGreaterThan(0);
    expect(by((v) => v.face === 'away')).toBeGreaterThan(0);
    expect(VIEWS.length).toBeGreaterThanOrEqual(5);
  });

  it('names every picture for what it shows, once, in a name any file system keeps', () => {
    const rows = plan();
    const files = rows.map((r) => r.file);
    expect(new Set(files).size).toBe(files.length);
    for (const f of files) expect(f).toMatch(/^(old|new)\.[a-z0-9-]+\.(ultra|low)\.png$/);
    for (const v of VIEWS) expect(v.shows.length).toBeGreaterThan(20);
    // the sun is an hour angle or a height over the horizon, never both
    for (const v of VIEWS) expect((v.sun !== undefined) !== (v.sunUp !== undefined)).toBe(true);
  });

  it('shoots old then new from the same angles on Ultra, and Low once for the new picture', () => {
    const rows = plan();
    const ultra = (set) => rows.filter((r) => r.set === set && r.level === 'ultra').map((r) => r.view.name);
    expect(ultra('old')).toEqual(ultra('new'));
    expect(rows.findIndex((r) => r.set === 'new')).toBe(ultra('old').length);
    expect(rows.filter((r) => r.level === 'low').map((r) => `${r.set}.${r.view.name}`)).toEqual(LOW_VIEWS.map((n) => `new.${n}`).sort((a, b) => VIEWS.findIndex((v) => `new.${v.name}` === a) - VIEWS.findIndex((v) => `new.${v.name}` === b)));
    expect(SETS.old).toEqual([]);
    expect(SETS.new).toEqual(['air', 'clouds']);
  });

  it('keeps to the views and sets asked for, and refuses a name it does not know', () => {
    expect(plan({ sets: ['new'], views: ['orbit-noon'], low: false }).map((r) => r.file)).toEqual(['new.orbit-noon.ultra.png']);
    expect(pick('', ['a', 'b'], 'VIEWS')).toEqual(['a', 'b']);
    expect(pick('b', ['a', 'b'], 'VIEWS')).toEqual(['b']);
    expect(() => pick('c', ['a', 'b'], 'VIEWS')).toThrow(/no such c/);
  });

  it('loads a world and a site once a set', () => {
    const ps = pages(plan());
    expect(new Set(ps.map((p) => p.key)).size).toBe(ps.length);
    expect(ps.reduce((n, p) => n + p.rows.length, 0)).toBe(plan().length);
    for (const p of ps) for (const r of p.rows) expect([r.set, r.view.at, r.view.site]).toEqual([p.set, p.at, p.site]);
  });

  it('faces the sun, away from it or across it by the sun’s own azimuth', () => {
    expect(headingOf(1.2, 0.4)).toBe(1.2);
    expect(headingOf('toward', 0.4)).toBe(0.4);
    expect(headingOf('away', 0.4)).toBeCloseTo(0.4 + Math.PI);
    expect(headingOf('across', 0.4)).toBeCloseTo(0.4 + Math.PI / 2);
  });
});
