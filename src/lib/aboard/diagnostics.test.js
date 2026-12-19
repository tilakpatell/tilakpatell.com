import { describe, expect, it } from 'vitest';
import { DIAG, STEPS, inBand, lights, lock, needle, newDiagnostic, tick, turn } from './diagnostics';

// the needle turned into its band, a frame at a time, as a player holds the key
const align = (st) => {
  let s = st;
  for (let i = 0; i < 600 && !inBand(s); i++) s = turn(s, Math.sign(s.targets[s.step] - needle(s)), 1 / 60);
  return s;
};

describe('the engineering station', () => {
  it('has three alignments, the needles starting where the ship is', () => {
    expect(STEPS.map((s) => s.id)).toEqual(['coolant', 'power', 'motivator']);
    const hurt = newDiagnostic({ shield: 20, wear: 0.6, seed: 4 });
    expect(hurt.starts[0]).toBeCloseTo(0.2, 6);
    expect(hurt.starts[1]).toBeCloseTo(0.4, 6);
    expect(hurt.dial).toBe(hurt.starts[0]);
    // (every target a turn away from its start)
    hurt.targets.forEach((t, i) => expect(Math.abs(t - hurt.starts[i])).toBeGreaterThan(DIAG.band));
    expect(inBand(hurt)).toBe(false);
  });

  it('is the same station for the same seed', () => {
    expect(newDiagnostic({ shield: 50, seed: 9 }).targets).toEqual(newDiagnostic({ shield: 50, seed: 9 }).targets);
  });

  it('turns the needle with the key and holds it on the dial', () => {
    const s = newDiagnostic({ shield: 100, seed: 2 });
    expect(turn(s, 1, 0.5).dial).toBeCloseTo(Math.min(1, s.dial + DIAG.rate * 0.5), 6);
    expect(turn(s, 1, 10).dial).toBe(1);
    expect(turn(s, -1, 10).dial).toBe(0);
    expect(tick(s, 1).t).toBe(1);
    expect(Math.abs(needle(tick(s, 0.7)) - s.dial)).toBeLessThanOrEqual(DIAG.drift + 1e-9);
  });

  it('faults a lock out of its band, moving the band, and flashes red', () => {
    const s = newDiagnostic({ shield: 40, wear: 0.3, seed: 5 });
    const r = lock(s);
    expect(r.event).toBe('fault');
    expect(r.state.faults).toBe(1);
    expect(r.state.step).toBe(0);
    expect(lights(r.state)[0]).toBe('fault');
    expect(lights(tick(r.state, DIAG.flash + 0.01))[0]).toBe('hunt');
  });

  it('locks three in turn, then sends the shields to full and mends some wear', () => {
    let s = newDiagnostic({ shield: 35, wear: 0.4, seed: 7 });
    const seen = [];
    for (let i = 0; i < 3; i++) {
      s = align(s);
      expect(lights(s)[i]).toBe('near');
      const r = lock(s);
      seen.push(r.event);
      s = r.state;
      if (r.event === 'done') expect(r.repair).toEqual({ shield: 65, wear: DIAG.patch });
    }
    expect(seen).toEqual(['locked', 'locked', 'done']);
    expect(s.done).toBe(true);
    expect(lights(s)).toEqual(['set', 'set', 'set']);
    expect(lock(s).event).toBeNull();
  });

  it('mends no more wear than there is, and nothing on a whole ship', () => {
    let s = newDiagnostic({ shield: 100, wear: 0.05, seed: 1 });
    let last = null;
    for (let i = 0; i < 3; i++) {
      last = lock(align(s));
      s = last.state;
    }
    expect(last.repair).toEqual({ shield: 0, wear: 0.05 });
  });
});
