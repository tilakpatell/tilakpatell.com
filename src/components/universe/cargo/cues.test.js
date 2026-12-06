import { describe, expect, it } from 'vitest';
import { CUES, createCueGate } from './cues';

describe('the sounds of gathering, when they play', () => {
  it('plays a cue once for one event', () => {
    const g = createCueGate();
    expect(g.fire('loose', 1)).toBe(true);
    expect(g.counts()).toEqual({ loose: 1 });
  });

  it('spaces a clump out: twenty pieces aboard in a moment tick a few times, not twenty', () => {
    const g = createCueGate();
    let n = 0;
    for (let i = 0; i < 20; i++) if (g.fire('aboard', 5 + i * 0.016)) n++;
    expect(n).toBeGreaterThan(1);
    expect(n).toBeLessThanOrEqual(Math.ceil((20 * 0.016) / CUES.aboard) + 1);
  });

  it('keeps each cue to its own gap, not the others’', () => {
    const g = createCueGate();
    expect(g.fire('aboard', 1)).toBe(true);
    expect(g.fire('loose', 1)).toBe(true);
    expect(g.fire('aboard', 1 + CUES.aboard / 2)).toBe(false);
    expect(g.fire('aboard', 1 + CUES.aboard)).toBe(true);
  });

  it('says a full hold once in a while, not every piece it refuses', () => {
    const g = createCueGate();
    const said = [0, 0.5, 1, 2, 2.6, 3].map((t) => g.fire('full', t));
    expect(said).toEqual([true, false, false, false, true, false]);
  });

  it('plays nothing with the sound off, and knows no cue it wasn’t given', () => {
    let on = false;
    const g = createCueGate({ on: () => on });
    expect(g.fire('loose', 1)).toBe(false);
    on = true;
    expect(g.fire('loose', 2)).toBe(true);
    expect(g.fire('clang', 3)).toBe(false);
    expect(g.counts()).toEqual({ loose: 1 });
  });
});
