import { describe, expect, it } from 'vitest';
import { ARRIVE, BEATS, beatOf, jumpBeat, onJumpBeat, setJumpBeat } from './beats';
import { T } from './timeline';

describe('the jump’s five beats', () => {
  it('run open, in, inside, out, arrive, in that order, each from 0 to 1', () => {
    expect(BEATS).toEqual(['open', 'in', 'inside', 'out', 'arrive']);
    let last = -1;
    let progress = -1;
    for (let t = 0; t <= T.end + ARRIVE; t += 10) {
      const b = beatOf(t);
      const i = BEATS.indexOf(b.beat);
      expect(i).toBeGreaterThanOrEqual(last);
      expect(b.progress).toBeGreaterThanOrEqual(progress);
      for (const x of [b.into, b.progress]) {
        expect(x).toBeGreaterThanOrEqual(0);
        expect(x).toBeLessThanOrEqual(1);
      }
      last = i;
      progress = b.progress;
    }
    expect(last).toBe(BEATS.length - 1);
  });
  it('goes in at the jump, is inside from the flash, out as the far end opens, arrives as the tunnel ends', () => {
    expect(beatOf(T.jump - 1).beat).toBe('open');
    expect(beatOf(T.jump).beat).toBe('in');
    expect(beatOf(T.flash).beat).toBe('inside');
    expect(beatOf(T.tunnel).beat).toBe('out');
    expect(beatOf(T.end).beat).toBe('arrive');
    expect(beatOf((T.flash + T.tunnel) / 2).into).toBeCloseTo(0.5, 6);
    expect(beatOf(T.end + ARRIVE + 500)).toEqual({ beat: 'arrive', into: 1, progress: 1 });
    expect(beatOf(-5)).toEqual({ beat: 'open', into: 0, progress: 0 });
  });
  it('tells whoever listens of each new beat, and null as the jump ends', () => {
    const heard = [];
    const off = onJumpBeat((b) => heard.push(b?.beat ?? null));
    setJumpBeat(beatOf(0));
    setJumpBeat(beatOf(10));
    setJumpBeat(beatOf(T.jump));
    expect(jumpBeat()).toEqual(beatOf(T.jump));
    setJumpBeat(null);
    off();
    setJumpBeat(beatOf(T.flash));
    expect(heard).toEqual(['open', 'in', null]);
    setJumpBeat(null);
    expect(jumpBeat()).toBe(null);
  });
});
