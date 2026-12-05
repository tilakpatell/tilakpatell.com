import { afterEach, describe, expect, it, vi } from 'vitest';
import { CROWD, HEIGHTS, STAND_IN, STUDENTS, cutFor, cutOf, forgetFigures, heightOf, loadFigure, moveFor, studentFor } from './figures';
import CAST from '../../../../public/models/hogwarts/cast/cast.json';
import { NAMES } from '../rules/lines';

describe('the cast’s figures', () => {
  it('resolves every speaking role to an authored Hogwarts figure', () => {
    for (const who of Object.keys(NAMES).filter((name) => name !== 'hat'))
      expect(CAST.figures[STAND_IN[who] ?? who], who).toBeDefined();
    for (const body of Object.values(STAND_IN)) expect(CAST.figures[body]).toBeDefined();
  });

  it('sizes Hagrid half again a man, Flitwick and the elves under a metre, the students as children', () => {
    expect(heightOf('hagrid')).toBe(2.6);
    expect(heightOf('flitwick')).toBeLessThan(1);
    expect(heightOf('elf')).toBeLessThan(1);
    expect(heightOf('firstyear')).toBeLessThan(1.5);
    expect(heightOf('mcgonagall')).toBeGreaterThan(1.6);
    for (const h of Object.values(HEIGHTS)) expect(h).toBeGreaterThan(0.5);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    forgetFigures();
  });

  it('loads the playable first-year and all three matching clips with no manifest fetch', async () => {
    const gltf = vi.fn();
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);
    await loadFigure('firstyear', { assets: { gltf }, quality: { tier: 'low' } });
    const b = STAND_IN.firstyear;
    expect(gltf.mock.calls.flat()).toEqual([`${b}.lo.glb`, `${b}-idle.glb`, `${b}-walk.glb`, `${b}-run.glb`].map((f) => `/models/hogwarts/cast/${f}`));
    expect(fetch).not.toHaveBeenCalled();
    expect(cutFor({ quality: { tier: 'low' } })).toBe('lo');
    expect(cutFor({ quality: { tier: 'ultra' } })).toBe('hq');
    expect(cutFor({ quality: { tier: 'high' } })).toBe('mid');
    expect(cutFor(null)).toBe('mid');
  });

  it('draws the crowd, the players and the unnamed students from the school’s six, never the three leads', () => {
    const made = STUDENTS.filter((n) => CAST.figures[n]);
    expect(made.length).toBeGreaterThan(0);
    expect(CROWD).toEqual(made);
    for (const role of ['firstyear', 'student', 'student2', 'student3', 'student4', 'neville', 'malfoy', 'prefect']) expect(STUDENTS, role).toContain(STAND_IN[role]);
    // (a seed is the same body every time; seeds side by side are not all one body)
    const seen = new Set();
    for (let i = 0; i < 64; i++) {
      expect(studentFor(i)).toBe(studentFor(i));
      expect(CROWD).toContain(studentFor(i));
      seen.add(studentFor(i));
    }
    expect(seen.size).toBe(CROWD.length);
    // (each as tall as made, between a small eleven-year-old and a tall twelve-year-old)
    for (const n of made) {
      expect(heightOf(n)).toBe(CAST.figures[n].height);
      expect(heightOf(n)).toBeGreaterThanOrEqual(1.4);
      expect(heightOf(n)).toBeLessThanOrEqual(1.55);
    }
  });

  it('loads a crowd’s body bare, and from the small cut when asked: one file, none of its clips', async () => {
    const gltf = vi.fn();
    const b = CROWD[0];
    await loadFigure(b, { assets: { gltf }, quality: { tier: 'high' } }, { bare: true, cut: 'lo' });
    expect(gltf.mock.calls.flat()).toEqual([`/models/hogwarts/cast/${b}.lo.glb`]);
    gltf.mockClear();
    await loadFigure(b, { assets: { gltf }, quality: { tier: 'high' } }, { bare: true });
    expect(gltf.mock.calls.flat()).toEqual([`/models/hogwarts/cast/${b}.glb`]);
  });

  it('paces the feet as locomotion reads them: still, walking, running', () => {
    expect(moveFor(0, 1, 3)).toBe(0);
    expect(moveFor(1, 1, 3)).toBeGreaterThan(0.3);
    expect(moveFor(1, 1, 3)).toBeLessThan(0.55);
    expect(moveFor(10, 1, 3)).toBe(1);
  });

  it('takes Lane B’s cut for the tier: hq on ultra, the plain one on high and mid, lo on low', () => {
    const entry = CAST.figures.snape;
    expect(cutOf(entry, 'high')).toBe('snape.glb');
    expect(cutOf(entry, 'ultra')).toBe('snape.hq.glb');
    expect(cutOf(entry, 'mid')).toBe('snape.glb');
    expect(cutOf(entry, 'low')).toBe('snape.lo.glb');
    expect(cutOf({ cuts: { mid: 'x.glb' } }, 'high')).toBe('x.glb');
    expect(cutOf(null, 'high')).toBeNull();
    // (every figure Lane B lists has its cuts and its own walk)
    for (const [name, e] of Object.entries(CAST.figures)) {
      expect(cutOf(e, 'mid'), name).toBeTruthy();
      expect(e.clips?.walk, name).toBeTruthy();
    }
  });
});
