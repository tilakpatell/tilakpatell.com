import { describe, expect, it } from 'vitest';
import { ACTS, act, start, verdict } from './auto';

const say = (s, ...ids) => ids.reduce((a, id) => act(a, id), s);

describe('auto bargaining', () => {
  it('opens well over the meter, the same for the same seed', () => {
    for (let seed = 1; seed < 40; seed++) {
      const s = start(seed);
      expect(s).toEqual(start(seed));
      expect(s.ask).toBeGreaterThanOrEqual(s.metre * 2);
      expect(s.ask % 10).toBe(0);
      expect(s.line).toContain(`₹${s.ask}`);
    }
  });

  it('pays what he asks if you just get in: the tourist rate', () => {
    const s = act(start(2), 'pay');
    expect(s).toMatchObject({ over: 'deal', paid: start(2).ask });
    expect(verdict(s)).toEqual({ stars: 0, name: 'Tourist rate' });
  });

  it('never goes by the meter for the asking, and drives off when his patience is spent', () => {
    let s = start(4);
    for (let i = 0; i < 3; i++) {
      s = act(s, 'meter');
      expect(s.over).toBeNull();
      expect(s.ask).toBe(start(4).ask);
    }
    s = act(s, 'meter');
    expect(s.over).toBe('gone');
    expect(verdict(s).stars).toBe(0);
  });

  it('comes down for a local, for a lower offer and for a back turned, never under the meter', () => {
    for (let seed = 1; seed < 40; seed++) {
      let s = start(seed);
      for (const id of ['local', 'less', 'walk', 'less']) {
        const next = act(s, id);
        expect(next.ask).toBeLessThanOrEqual(s.ask);
        expect(next.ask).toBeGreaterThan(next.metre);
        s = next;
      }
      expect(s.over).toBeNull();
    }
  });

  it('calls you back once; walk again and he lets you', () => {
    const s = act(start(5), 'walk');
    expect(s.called).toBe(true);
    expect(s.over).toBeNull();
    expect(act(s, 'walk').over).toBe('gone');
  });

  it('goes by the meter once he’s heard you’re local and has called you back', () => {
    const s = say(start(6), 'local', 'walk', 'meter');
    expect(s).toMatchObject({ over: 'deal', paid: start(6).metre });
    expect(verdict(s)).toEqual({ stars: 3, name: 'By the meter' });
  });

  it('rates a bargain by how far over the meter it ended, and says nothing once over', () => {
    const s = say(start(7), 'local', 'less', 'walk', 'less', 'pay');
    expect(verdict(s).stars).toBeGreaterThanOrEqual(1);
    expect(act(s, 'less')).toBe(s);
    expect(verdict(start(7))).toBeNull();
    expect(ACTS.map((a) => a.id)).toEqual(['meter', 'less', 'local', 'walk', 'pay']);
  });
});
