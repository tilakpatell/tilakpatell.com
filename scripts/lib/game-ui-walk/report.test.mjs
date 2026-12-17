import { describe, expect, it } from 'vitest';
import { JOBS, markdown, plan, tally } from './report.mjs';

describe('the plan', () => {
  it('walks each surface by keys and both pads at the desk, and by touch at a tablet both ways up, never a phone', () => {
    const p = plan({ surfaces: ['esc-map'] });
    expect(p.map((j) => `${j.hand}@${j.size}`)).toEqual(['keys@desk', 'xbox@desk', 'dualsense@desk', 'touch@tabletWide', 'touch@tabletTall']);
    for (const j of JOBS) expect(['desk', 'tabletWide', 'tabletTall']).toContain(j.size);
  });
  it('takes some of it by name, and refuses a name it does not know', () => {
    expect(plan({ surfaces: ['esc-map'], hands: ['touch'] }).length).toBe(2);
    expect(() => plan({ surfaces: ['nowhere'] })).toThrow(/nowhere/);
    expect(plan().length).toBe(23);
    expect(plan({ surfaces: ['esc-lock-ground'] }).map((j) => `${j.hand}@${j.size}`)).toEqual(['keys@desk']);
  });
});

describe('the report', () => {
  const rows = [
    { surface: 'esc-map', hand: 'keys', size: 'desk', rule: 'open', verdict: 'ok', value: 'Esc; 1 press' },
    { surface: 'esc-map', hand: 'keys', size: 'desk', rule: 'reach', verdict: 'finding', value: 'Ship: Tab reaches 3 of 4', note: 'never: Crew' },
    { surface: 'esc-map', hand: 'touch', size: 'tabletWide', rule: 'touch', verdict: 'finding', value: 'Ship: 2 under 44 px' },
  ];
  it('counts findings by surface and hand', () => {
    expect(tally(rows)).toEqual({ 'esc-map': { keys: { ok: 1, finding: 1, absent: 0 }, touch: { ok: 0, finding: 1, absent: 0 } } });
  });
  it('writes a table a surface, a row a hand and rule, with a pipe kept out of a cell', () => {
    const md = markdown([...rows, { surface: 'esc-map', hand: 'keys', size: 'desk', rule: 'caps', verdict: 'ok', value: 'a | b' }]);
    expect(md).toMatch(/^### esc-map/m);
    expect(md).toMatch(/\| keys · desk \| reach \| finding \| Ship: Tab reaches 3 of 4 \| never: Crew \|/);
    expect(md).toContain('a \\| b');
  });
});
