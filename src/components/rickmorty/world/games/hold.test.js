import { describe, expect, it } from 'vitest';
import { NO_PERKS } from '../../adventure/perks';
import { TUNING, holdNews, holdReadout, newHold, released, stepHold } from './hold';

const run = (g, inside, s, dt = 0.1) => {
  for (let i = 0; i < Math.round(s / dt); i++) g = stepHold(g, { inside }, dt);
  return g;
};

describe('the hold kind', () => {
  it('waits for its start, then fills while he stands in the ring', () => {
    let g = newHold({ s: 10 });
    expect(stepHold(g, { inside: true }, 1).fill).toBe(0); // (not started)
    g = stepHold(g, { start: true, inside: true }, 0);
    expect(g.phase).toBe('run');
    expect(g.events).toContainEqual({ type: 'start' });
    g = run(g, true, 5);
    expect(g.fill).toBeCloseTo(0.5);
    expect(holdReadout(g).line).toBe(TUNING.words.in(50));
  });

  it('drains while he’s out of it, never below empty', () => {
    let g = stepHold(newHold({ s: 10 }), { start: true }, 0);
    g = run(g, true, 4);
    g = run(g, false, 2);
    expect(g.fill).toBeCloseTo(0.4 - (2 * TUNING.drain) / 10);
    expect(holdReadout(g).line).toBe(TUNING.words.out);
    g = run(g, false, 60);
    expect(g.fill).toBe(0);
    expect(g.phase).toBe('run');
  });

  it('is won full, and says nothing done (it’s no story task), a loss being a catch, the place’s', () => {
    let g = stepHold(newHold({ s: 4 }), { start: true }, 0);
    g = run(g, true, 4.2);
    expect(g.phase).toBe('won');
    expect(g.events.some((e) => e.type === 'won') || g.fill === 1).toBe(true);
    expect(holdNews(g)).toBe(null);
    expect(holdReadout(g).on).toBe(false);
  });

  it('counts a frame for a tenth of a second at most', () => {
    const g = stepHold(stepHold(newHold({ s: 10 }), { start: true }, 0), { inside: true }, 5);
    expect(g.fill).toBeCloseTo(0.01);
  });

  it('takes `perks` and reads none of them: a clock perk would make it harder, not easier', () => {
    expect(newHold({ s: 10, perks: NO_PERKS })).toEqual(newHold({ s: 10 }));
  });

  it('sets the place’s hunters on him one by one as it fills: none at first, all by three quarters', () => {
    const [a, b] = TUNING.release;
    expect(released(0, 4)).toBe(0);
    expect(released(a - 0.01, 4)).toBe(0);
    expect(released(a, 4)).toBe(1);
    expect(released((a + b) / 2, 4)).toBe(2);
    expect(released(b, 4)).toBe(4);
    expect(released(1, 4)).toBe(4);
    expect(released(0.5, 0)).toBe(0);
    let last = 0;
    for (let f = 0; f <= 1; f += 0.01) {
      const r = released(f, 5);
      expect(r).toBeGreaterThanOrEqual(last);
      expect(r).toBeLessThanOrEqual(5);
      last = r;
    }
  });
});

