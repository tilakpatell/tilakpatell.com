import { describe, it, expect } from 'vitest';
import { createSteps } from './hullSteps';

describe('a home hull built a step a frame', () => {
  it('paints each surface on a frame of its own, then builds, then compiles, then shows, in order', async () => {
    const done = [];
    const steps = createSteps(['plating', 'foil'], {
      paint: (n) => done.push(`paint ${n}`),
      build: () => done.push('build'),
      compile: () => (done.push('compile'), Promise.resolve()),
      show: () => done.push('show'),
    });
    const frames = [];
    for (let i = 0; i < 8 && !steps.shown(); i++) {
      steps.step();
      await Promise.resolve();
      frames.push([...done]);
      done.length = 0;
    }
    expect(frames.filter((f) => f.length)).toEqual([['paint plating'], ['paint foil'], ['build'], ['compile'], ['show']]);
    expect(steps.shown()).toBe(true);
  });

  it('sends each surface to the chip on a frame of its own, the frame after it is painted, before the pieces are built', async () => {
    const done = [];
    const steps = createSteps(['plating', 'foil'], {
      paint: (n) => done.push(`paint ${n}`),
      upload: (n) => done.push(`upload ${n}`),
      build: () => done.push('build'),
      compile: () => (done.push('compile'), Promise.resolve()),
      show: () => done.push('show'),
    });
    const frames = [];
    for (let i = 0; i < 12 && !steps.shown(); i++) {
      steps.step();
      await Promise.resolve();
      frames.push([...done]);
      done.length = 0;
    }
    expect(frames.filter((f) => f.length)).toEqual([['paint plating'], ['upload plating'], ['paint foil'], ['upload foil'], ['build'], ['compile'], ['show']]);
  });

  it('shows without waiting where there is nothing to compile with, and does nothing once shown', async () => {
    const done = [];
    const steps = createSteps([], { paint: () => {}, build: () => done.push('build'), compile: null, show: () => done.push('show') });
    steps.step();
    steps.step();
    steps.step();
    steps.step();
    expect(done).toEqual(['build', 'show']);
  });

  it('shows even when the compile fails (a picture late is better than none)', async () => {
    const done = [];
    const steps = createSteps([], { paint: () => {}, build: () => {}, compile: () => Promise.reject(new Error('lost')), show: () => done.push('show') });
    steps.step();
    steps.step();
    await new Promise((r) => setTimeout(r, 0));
    steps.step();
    expect(done).toEqual(['show']);
  });
});
