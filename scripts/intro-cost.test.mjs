import { describe, expect, it } from 'vitest';
import { summarise } from './intro-cost.mjs';

describe('the intro’s cost, summed by phase', () => {
  it('counts the frames dropped against the run’s own beat, and the long tasks, in the tunnel and the five seconds after', () => {
    const frames = [];
    let t = 0;
    for (let i = 0; i < 100; i++) {
      const ms = i === 20 || i === 70 ? 120 : 16.7;
      t += ms;
      frames.push({ t, ms });
    }
    const marks = { launch: 0, gone: 1000 };
    const longs = [{ t: 300, ms: 120 }, { t: 1200, ms: 80 }, { t: 9000, ms: 400 }];
    const r = summarise(frames, longs, marks);
    expect(r.beat).toBeCloseTo(16.7, 1);
    expect(r.tunnel.dropped).toBe(1);
    expect(r.tunnel.long).toBe(1);
    expect(r.tunnel.longest).toBe(120);
    expect(r.after.long).toBe(1);
    expect(r.after.dropped).toBe(1);
    // (past the five seconds after: not counted)
    expect(r.after.longest).toBe(80);
  });
});
