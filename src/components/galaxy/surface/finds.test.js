import { KINDS, NAMES } from './wayside';
import { describe, expect, it } from 'vitest';
import { FINDS_KEY, FOUND, POOL, SIGHT, UNSEEN, aboutOf, bearingOf, createFinds, farText, keptFinds, nameOf, readFinds, shortOf } from './finds';
import { waysideAt, regionsAround } from './wayside';
import { siteOf } from './sites/index';

const site = siteOf('lothal');
// (the places within 6 km of the landing, as wayside.js has them)
const all = regionsAround(0, 0, 6000)
  .map(([rx, rz]) => waysideAt(site, rx, rz))
  .filter(Boolean);
const make = (o = {}) => {
  const heard = [];
  return { heard, finds: createFinds({ site, emit: (e) => heard.push(e), ...o }) };
};

describe('what you find out in the free roam', () => {
  it('keeps its record under one key, a list of regions a world, and reads anything else as none', () => {
    expect(FINDS_KEY).toBe('tp-galaxy-finds');
    expect(readFinds(null, 'lothal')).toEqual([]);
    expect(readFinds({ lothal: 'x' }, 'lothal')).toEqual([]);
    expect(readFinds({ lothal: ['1,2', '1,2', 'nope', 4, '-3,0'] }, 'lothal')).toEqual(['1,2', '-3,0']);
    const one = keptFinds({ endor: ['0,1'] }, 'lothal', '2,-1');
    expect(one).toEqual({ endor: ['0,1'], lothal: ['2,-1'] });
    expect(keptFinds(one, 'lothal', '2,-1')).toBe(one);
    expect(keptFinds(one, 'lothal', 'bad')).toBe(one);
    expect(keptFinds('junk', 'lothal', '0,0')).toEqual({ lothal: ['0,0'] });
  });

  it('names every kind the ground holds, and whatever it holds next', () => {
    for (const w of all) {
      expect(nameOf(w.kind), w.kind).not.toBe('Something out there');
      expect(shortOf(w.kind).length, w.kind).toBeLessThanOrEqual(8);
      expect(aboutOf(w.kind), w.kind).toMatch(/\.$/);
    }
    expect(nameOf('moonbase')).toBe('Something out there');
    expect(shortOf('moonbase')).toBe('Place');
    expect(aboutOf('moonbase')).toMatch(/\.$/);
  });

  it('has a name, a short name and a line for every kind the far land may hold (wayside.js’s KINDS)', () => {
    for (const kind of KINDS) {
      expect(nameOf(kind), kind).toBe(NAMES[kind]);
      expect(shortOf(kind), kind).not.toBe('Place');
      expect(shortOf(kind).length, kind).toBeLessThanOrEqual(8);
      expect(aboutOf(kind), kind).not.toBe('Not on any map.');
    }
  });

  it('says a bearing as the compass has it, and how far in metres then kilometres', () => {
    expect(bearingOf([0, 0], [0, 100])).toBe('north');
    expect(bearingOf([0, 0], [-100, 0])).toBe('east');
    expect(bearingOf([0, 0], [100, 0])).toBe('west');
    expect(bearingOf([0, 0], [0, -100])).toBe('south');
    expect(bearingOf([10, 10], [-90, 110])).toBe('north-east');
    expect(bearingOf([0, 0], [70, -70])).toBe('south-west');
    expect(farText(4)).toBe('0 m');
    expect(farText(318)).toBe('320 m');
    expect(farText(994)).toBe('990 m');
    expect(farText(1240)).toBe('1.2 km');
  });

  it('knows of nothing at the landing’s core, and of the nearest few once you are out', () => {
    expect(all.length).toBeGreaterThan(10);
    const { finds } = make();
    const first = all[0];
    finds.update(first.at[0] + 300, first.at[1]);
    const marked = finds.marks.filter(Boolean);
    expect(marked.length).toBeGreaterThan(0);
    expect(marked.length).toBeLessThanOrEqual(POOL);
    // (not a row of question marks: the nearest few not yet found, and what's found beside them)
    expect(marked.filter((m) => !m.found).length).toBeLessThanOrEqual(UNSEEN);
    const known = make({ found: regionsAround(first.at[0], first.at[1], 9000).map(([rx, rz]) => `${rx},${rz}`) });
    known.finds.update(first.at[0] + 300, first.at[1]);
    expect(known.finds.marks.filter(Boolean).length).toBeGreaterThanOrEqual(marked.length);
    expect(known.finds.marks.filter(Boolean).every((m) => m.found)).toBe(true);
    expect(marked.some((m) => m.at[0] === first.at[0] && m.at[1] === first.at[1])).toBe(true);
    for (const m of marked) expect(Math.hypot(m.at[0] - first.at[0] - 300, m.at[1] - first.at[1])).toBeLessThanOrEqual(SIGHT);
  });

  it('finds a place as you walk up to it, once, and keeps a place found before as found', () => {
    const { finds, heard } = make();
    const w = all[0];
    finds.update(w.at[0] + FOUND + 30, w.at[1]);
    expect(heard).toEqual([]);
    finds.update(w.at[0] + FOUND - 2, w.at[1]);
    expect(heard).toEqual([{ type: 'wayside', key: w.id.replace('wayside:', ''), kind: w.kind, at: w.at }]);
    finds.update(w.at[0], w.at[1]);
    expect(heard.length).toBe(1);
    expect(finds.found.has(heard[0].key)).toBe(true);
    // (another visit, with what was kept)
    const again = make({ found: [heard[0].key] });
    again.finds.update(w.at[0], w.at[1]);
    expect(again.heard).toEqual([]);
    expect(again.finds.marks.find((m) => m?.at === w.at || (m && m.at[0] === w.at[0]))?.found).toBe(true);
  });

  it('keeps a mark in its slot while its place is near, so a label is not rewritten as you walk', () => {
    const { finds } = make();
    const w = all[3];
    finds.update(w.at[0] + 400, w.at[1]);
    const slot = finds.marks.findIndex((m) => m && m.at[0] === w.at[0] && m.at[1] === w.at[1]);
    expect(slot).toBeGreaterThanOrEqual(0);
    for (let d = 340; d >= 0; d -= 60) {
      finds.update(w.at[0] + d, w.at[1]);
      expect(finds.marks[slot].at).toEqual(w.at);
    }
  });

  it('lists what is round you nearest first, each with how far', () => {
    const { finds } = make();
    const list = finds.around(1500, 1500, 2500);
    expect(list.length).toBeGreaterThan(0);
    for (let i = 1; i < list.length; i++) expect(list[i].far).toBeGreaterThanOrEqual(list[i - 1].far);
    for (const w of list) expect(w.far).toBeLessThanOrEqual(2500);
  });

  it('puts a place where the scene does, on the land’s own height', () => {
    const height = (x, z) => Math.sin(x / 40) * 6 + Math.cos(z / 55) * 5;
    const { finds } = make({ height });
    const [rx, rz] = regionsAround(2500, 0, 3000).find(([a, b]) => waysideAt(site, a, b, height));
    const w = waysideAt(site, rx, rz, height);
    expect(finds.around(w.at[0], w.at[1], 10)[0].at).toEqual(w.at);
  });
});
