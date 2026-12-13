import { describe, expect, it } from 'vitest';
import { bursts, busiest, stray, summary, under, within, wobble } from './smooth.mjs';

// a profile: idle (1), the program (2), and ours, build (3) under step (4)
const frame = (id, functionName, url = '', lineNumber = 0, children = []) => ({ id, callFrame: { functionName, url, lineNumber }, children });
const PROFILE = {
  nodes: [frame(1, '(idle)'), frame(2, '(program)'), frame(4, 'step', 'http://x/src/components/dickansh/scene.js', 9, [3]), frame(3, 'build', 'http://x/src/components/dickansh/heroset.js?v=1', 19)],
  // 1 ms a sample: idle, 4 of build, idle ×5, 2 of program, idle
  samples: [1, 3, 3, 3, 3, 1, 1, 1, 1, 1, 2, 2, 1],
  timeDeltas: Array(13).fill(1000),
};

describe('the stalls in a profile', () => {
  it('finds the runs of work, split where it stops for longer than the gap', () => {
    const b = bursts(PROFILE, { gap: 3 });
    expect(b.map((r) => [r.start, r.ms, r.samples])).toEqual([[2, 4, 4], [11, 2, 2]]);
    expect(bursts(PROFILE, { gap: 10 }).length).toBe(1);
  });
  it('names what took the time, and ours it ran under', () => {
    const [first] = bursts(PROFILE);
    const { self, ours } = busiest(PROFILE, first);
    expect(self).toEqual([['build heroset.js:20', 4]]);
    expect(ours).toEqual([['build heroset.js:20', 4], ['step scene.js:10', 4]]);
  });
});

describe('a long task’s window', () => {
  it('picks the samples inside it, and names what ran there', () => {
    const w = within(PROFILE, 10.5, 2);
    expect(w).toEqual({ first: 10, last: 11 });
    expect(busiest(PROFILE, w).self).toEqual([['(program)', 2]]);
    expect(busiest(PROFILE, within(PROFILE, 100, 5)).self).toEqual([]);
  });
});

describe('a function’s longest task', () => {
  it('is the longest window that ran it, and the time under it in all', () => {
    expect(under(PROFILE, [[1.5, 4], [10, 3]], 'step')).toEqual({ longest: 4, ms: 4, run: 4 });
    expect(under(PROFILE, [[0, 20], [1.5, 4]], 'build')).toEqual({ longest: 20, ms: 4, run: 4 });
    expect(under(PROFILE, [[1.5, 4]], 'nothing')).toEqual({ longest: 0, ms: 0, run: 0 });
  });
});

describe('paths and wobble', () => {
  it('measures the largest stray between two paths', () => {
    expect(stray([[0, 0, 0], [1, 0, 0]], [[0, 0, 0], [1, 3, 4]])).toBe(5);
  });
  it('finds no wobble on a steady line, however uneven the frames', () => {
    const track = [0, 0.012, 0.034, 0.046, 0.068, 0.08].map((t) => ({ t, x: 100 + 50 * t, y: 20 }));
    expect(wobble(track).max).toBeCloseTo(0, 9);
  });
  it('finds a figure a frame behind', () => {
    const track = [0, 1, 2, 3, 4].map((t) => ({ t, x: t === 2 ? 1 : t, y: 0 }));
    expect(wobble(track).max).toBeCloseTo(1, 9);
  });
});

describe('summary', () => {
  it('gives the median, the 95th, the most and the mean', () => {
    const s = summary([5, 1, 3, 2, 4]);
    expect(s).toEqual({ median: 3, p95: 5, max: 5, mean: 3 });
    expect(summary([]).max).toBe(0);
  });
});
