// The plot as plain strokes (the design, §4.3; ruled 17 December): the hull by the rules' systems, the shields' ring,
// the radar. No browser.
import { describe, expect, it } from 'vitest';
import { plotOf, strokeState, PLOT } from './plot.js';

const whole = { engines: 1, wings: 1, guns: 1, shields: 1 };
const roles = (list) => list.map((s) => s.role);
const tagged = (list, tag) => list.filter((s) => s.tag === tag);

describe('a stroke’s state', () => {
  it('is sound at 0.6 and over, worn under it, out under 0.25, gone when lost', () => {
    expect(strokeState(1)).toBe('sound');
    expect(strokeState(0.6)).toBe('sound');
    expect(strokeState(0.59)).toBe('worn');
    expect(strokeState(0.25)).toBe('worn');
    expect(strokeState(0.24)).toBe('out');
    expect(strokeState(0.9, true)).toBe('lost');
  });
});

describe('the plot', () => {
  it('has its sizes as ruled: the radar to 44, the shields at 20, the hull 26 across', () => {
    expect(PLOT).toEqual({ radar: 44, shields: 20, hull: 26 });
  });

  it('is the radar’s ghost alone in calm and whole', () => {
    const list = plotOf({ hull: 'xwing', damage: whole, shields: 1, contacts: [], state: 'calm' });
    expect(new Set(roles(list))).toEqual(new Set(['faint']));
    expect(tagged(list, 'hull')).toEqual([]);
  });

  it('draws the hull, the shields and the radar in a fight', () => {
    const list = plotOf({ hull: 'xwing', damage: whole, shields: 1, contacts: [], state: 'fight' });
    expect(tagged(list, 'hull').length).toBeGreaterThanOrEqual(5);
    expect(tagged(list, 'hull').every((s) => s.role === 'ink')).toBe(true);
    expect(tagged(list, 'shields')).toEqual([{ role: 'ink', w: 1.5, arc: [0, 0, 20, 0, 360], tag: 'shields' }]);
    expect(tagged(list, 'radar').length).toBeGreaterThan(0);
  });

  it('draws a worn part at half its length in amber, an out part crossed in red, a lost part not at all', () => {
    const hurt = { engines: 0.1, wings: 0.4, guns: 1, shields: 1 };
    const list = plotOf({ hull: 'xwing', damage: hurt, lost: ['guns'], shields: 1, contacts: [], state: 'critical' });
    const hull = tagged(list, 'hull');
    expect(hull.filter((s) => s.part === 'guns')).toEqual([]);
    const wings = hull.filter((s) => s.part === 'wingL' || s.part === 'wingR');
    expect(wings.every((s) => s.role === 'amber')).toBe(true);
    // (the X-wing's wing is a line of length √(7.5² + 4.5²) in the box, scaled to 26 across: half of it)
    const len = (r) => Math.hypot(r.at(-1)[0] - r[0][0], r.at(-1)[1] - r[0][1]);
    expect(len(wings[0].run)).toBeCloseTo((Math.hypot(7.5, 4.5) * 26) / 24 / 2, 4);
    const engines = hull.filter((s) => s.part === 'engines');
    expect(engines.every((s) => s.role === 'warn')).toBe(true);
    expect(tagged(list, 'cross').length).toBe(1);
  });

  it('draws the shields’ share, in the warning’s colour under 0.35, and in dashes at nought', () => {
    const at = (share) =>
      tagged(plotOf({ hull: 'rv', damage: whole, shields: share, contacts: [], state: 'fight' }), 'shields');
    expect(at(0.5)).toEqual([
      { role: 'ink', w: 1.5, arc: [0, 0, 20, 0, 180], tag: 'shields' },
      { role: 'faint', w: 1.5, arc: [0, 0, 20, 180, 360], tag: 'shields' },
    ]);
    expect(at(0.2)[0].role).toBe('warn');
    expect(at(0)).toEqual([{ role: 'warn', w: 1.5, arc: [0, 0, 20, 0, 360], dash: [3, 3], tag: 'shields' }]);
  });

  it('puts contacts on the radar by the sight’s side shapes, no word and no number', () => {
    const list = plotOf({
      hull: 'xwing',
      damage: whole,
      shields: 1,
      contacts: [
        { b: 0, r: 1, side: 'foe' },
        { b: 180, r: 0, side: 'friend' },
        { b: 90, r: 0.5, side: 'neutral' },
      ],
      state: 'fight',
    });
    const c = tagged(list, 'contact');
    expect(c.filter((s) => s.role === 'friend').length).toBe(1);
    expect(c.filter((s) => s.role === 'ink').length).toBe(2);
    // the foe dead ahead at the radar's rim, the friend astern near the shields
    expect(Math.min(...c[0].runs.flat().map((p) => p[1]))).toBeLessThan(-35);
    expect(c[1].arc[1]).toBeGreaterThan(20);
    for (const s of list) expect(Object.keys(s)).not.toContain('text');
  });

  it('draws the hull and its shields alone from the seat, and nothing when down', () => {
    const seat = plotOf({
      hull: 'xwing',
      damage: whole,
      shields: 1,
      contacts: [{ b: 0, r: 1, side: 'foe' }],
      state: 'fight',
      seat: true,
    });
    expect(tagged(seat, 'radar')).toEqual([]);
    expect(tagged(seat, 'contact')).toEqual([]);
    expect(tagged(seat, 'hull').length).toBeGreaterThan(0);
    expect(plotOf({ hull: 'xwing', damage: whole, shields: 1, contacts: [], state: 'down' })).toEqual([]);
  });

  it('takes an unknown hull as the X-wing’s rather than drawing nothing', () => {
    expect(
      tagged(plotOf({ hull: 'nothing', damage: whole, shields: 1, contacts: [], state: 'fight' }), 'hull').length,
    ).toBeGreaterThan(0);
  });
});
