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
  it('has its expanded sizes: the radar to 54, the shields at 14, the hull 19 across', () => {
    expect(PLOT).toEqual({ radar: 54, shields: 14, hull: 19 });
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
    expect(tagged(list, 'shields')).toEqual([{ role: 'ink', w: 1.5, arc: [0, 0, 14, 0, 360], tag: 'shields' }]);
    expect(tagged(list, 'radar').length).toBeGreaterThan(0);
  });

  it('draws a worn part at half its length in amber, an out part crossed in red, a lost part not at all', () => {
    const hurt = { engines: 0.1, wings: 0.4, guns: 1, shields: 1 };
    const list = plotOf({ hull: 'xwing', damage: hurt, lost: ['guns'], shields: 1, contacts: [], state: 'critical' });
    const hull = tagged(list, 'hull');
    expect(hull.filter((s) => s.part === 'guns')).toEqual([]);
    const wings = hull.filter((s) => s.part === 'wingL' || s.part === 'wingR');
    expect(wings.every((s) => s.role === 'amber')).toBe(true);
    // (the X-wing's wing is a line of length √(7.5² + 2²) in the box, scaled to 19 across: half of it)
    const len = (r) => Math.hypot(r.at(-1)[0] - r[0][0], r.at(-1)[1] - r[0][1]);
    expect(len(wings[0].run)).toBeCloseTo((Math.hypot(7.5, 2) * 19) / 24 / 2, 4);
    const engines = hull.filter((s) => s.part === 'engines');
    expect(engines.every((s) => s.role === 'warn')).toBe(true);
    expect(tagged(list, 'cross').length).toBe(1);
  });

  it('draws the shields’ share, in the warning’s colour under 0.35, and in dashes at nought', () => {
    const at = (share) =>
      tagged(plotOf({ hull: 'rv', damage: whole, shields: share, contacts: [], state: 'fight' }), 'shields');
    expect(at(0.5)).toEqual([
      { role: 'ink', w: 1.5, arc: [0, 0, 14, 0, 180], tag: 'shields' },
      { role: 'faint', w: 1.5, arc: [0, 0, 14, 180, 360], tag: 'shields' },
    ]);
    expect(at(0.2)[0].role).toBe('warn');
    expect(at(0)).toEqual([{ role: 'warn', w: 1.5, arc: [0, 0, 14, 0, 360], dash: [3, 3], tag: 'shields' }]);
  });

  it('draws crimson hostiles, outer threat accents, amber locks, amber goal diamonds, green friends and faint neutrals', () => {
    const list = plotOf({
      hull: 'xwing',
      damage: whole,
      shields: 1,
      contacts: [
        { b: 0, r: 1, side: 'foe', rim: true },
        { b: 180, r: 0, side: 'friend' },
        { b: 90, r: 0.5, side: 'neutral' },
        { b: 270, r: 0.6, side: 'foe', threat: true, lock: true },
        { b: 45, r: 0.8, side: 'goal' },
      ],
      state: 'fight',
    });
    const c = tagged(list, 'contact');
    expect(c.filter((s) => s.role === 'friend')).toHaveLength(1);
    expect(c.filter((s) => s.role === 'faint')).toHaveLength(1);
    expect(c.filter((s) => s.role === 'amber')).toHaveLength(1);
    expect(c.filter((s) => s.role === 'warn').length).toBeGreaterThanOrEqual(5);
    expect(tagged(list, 'contact-lock').every((s) => s.role === 'amber')).toBe(true);
    // the foe dead ahead at the radar's rim (r=1 -> 52 u), the friend astern near the shields (r=0 -> 16 u)
    expect(Math.min(...c[0].runs.flat().map((p) => p[1]))).toBeLessThan(-50);
    expect(c.find((s) => s.role === 'friend').arc[1]).toBeGreaterThan(15);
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
