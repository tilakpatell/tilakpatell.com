import { describe, expect, it } from 'vitest';
import { BAR_MARKS, EDGES, EDGE_OF, STENCIL_BRIDGE, TICK, barOf, edgeOf, ruleOf } from './edge.js';

describe('the five edges (§3.8, A14)', () => {
  it('is a closed list, with the skins’ edges named', () => {
    expect(EDGES).toEqual(['plain', 'ticked', 'notched', 'stencilled', 'doubled']);
    expect(EDGE_OF).toEqual({ xwing: 'ticked', falcon: 'stencilled', destroyer: 'doubled', hogwarts: 'notched' });
    expect(edgeOf('falcon')).toBe('stencilled');
    expect(edgeOf(null)).toBe('plain');
    expect(edgeOf('cruiser')).toBe('plain');
  });

  it('draws the top rule: plain one line, doubled two 3 u apart, ticked every 24 u', () => {
    expect(ruleOf('plain', 100)).toEqual([{ cls: 'hair', d: 'M0 6H100' }]);
    expect(ruleOf('doubled', 100).map((p) => p.d)).toEqual(['M0 4.5H100', 'M0 7.5H100']);
    const ticks = ruleOf('ticked', 96).filter((p) => p.cls === 'tick');
    expect(TICK).toBe(24);
    expect(ticks.length).toBe(96 / 24 + 1);
    expect(ruleOf('ticked', 96).some((p) => p.cls === 'accent')).toBe(true);
  });

  it('bridges the stencilled rule every 96 u so it is not read as dashes', () => {
    expect(STENCIL_BRIDGE).toBe(96);
    const r = ruleOf('stencilled', 300);
    expect(r.length).toBe(4);
    expect(r[0]).toEqual({ cls: 'heavy', d: 'M0 6H93' });
    expect(r[1].d).toBe('M99 6H189');
  });

  it('cuts the notched rule with one V at its leading third', () => {
    expect(ruleOf('notched', 120)).toEqual([{ cls: 'hair', d: 'M0 6H32L40 14L48 6H120' }]);
  });

  it('draws the focus bar in the same edge: one mark, never a box', () => {
    for (const e of EDGES) expect(barOf(e).length).toBeGreaterThan(0);
    expect(BAR_MARKS).toEqual({ plain: 1, ticked: 1, notched: 2, stencilled: 1, doubled: 2 });
    expect(barOf('plain')).toEqual([{ cls: 'bar', d: 'M1.5 0V44' }]);
    expect(barOf('unknown')).toEqual(barOf('plain'));
  });
});
