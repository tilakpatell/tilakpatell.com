import { describe, expect, it } from 'vitest';
import { PACE, createPace, paced, shows } from './pace';

describe('what the overlay draws', () => {
  it('draws a pass only while it shows something', () => {
    expect(shows({})).toEqual({ flash: false, glow: false, streaks: false, tunnel: false });
    expect(shows({ flash: 0.2, glow: 1, streaks: 0.5, amount: 1 })).toEqual({ flash: true, glow: true, streaks: true, tunnel: true });
  });

  it('lets the tunnel go once its far end has opened past every corner', () => {
    const corner = Math.hypot(16 / 9, 1);
    expect(shows({ amount: 1, hole: corner - 0.1 }).tunnel).toBe(true);
    expect(shows({ amount: 1, hole: corner + 0.03 }).tunnel).toBe(false);
    // (a wider screen has its corners further out)
    expect(shows({ amount: 1, hole: corner + 0.03, aspect: 3 }).tunnel).toBe(true);
  });
});

describe('the overlay’s sharpness', () => {
  const run = (ms, n = PACE.frames) => Array.from({ length: n }, () => ms);

  it('keeps its sharpness while its frames come in time, or too few have been seen', () => {
    expect(paced(run(16.7), 1.5)).toBeNull();
    expect(paced(run(40, PACE.frames - 1), 1.5)).toBeNull();
  });

  it('steps down a quarter at a time while they run slow, never under 1 on a screen it began over 1 on', () => {
    expect(paced(run(40), 1.5)).toBe(1.25);
    expect(paced(run(40), 1.25, 1.5)).toBe(1);
    expect(paced(run(40), 1, 1.5)).toBeNull();
    expect(paced(run(40), 1, 1)).toBe(0.75);
    expect(paced(run(40), 0.75, 1)).toBeNull();
  });

  it('reads the middle frame, so a few stops of the page under it are not its own cost', () => {
    const gaps = run(16.7);
    gaps[2] = 400;
    gaps[9] = 300;
    gaps[12] = 250;
    expect(paced(gaps, 1.5)).toBeNull();
  });

  it('paces a crossing alone, past its first frames, a fresh run after each step', () => {
    const off = createPace(1.5, { on: false });
    const on = createPace(1.5);
    let at = 0;
    const steps = [];
    for (let i = 0; i < 80; i++) {
      at += 40;
      expect(off.frame(at)).toBeNull();
      const r = on.frame(at);
      if (r !== null) steps.push([i, r]);
    }
    expect(steps.map(([, r]) => r)).toEqual([1.25, 1]);
    expect(steps[0][0]).toBe(2 + PACE.frames); // (three frames let go, then a run)
    expect(steps[1][0] - steps[0][0]).toBe(PACE.frames);
    expect(on.ratio).toBe(1);
  });
});
