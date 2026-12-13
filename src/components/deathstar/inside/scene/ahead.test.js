import { describe, expect, it } from 'vitest';
import { AHEAD, buildAhead } from './ahead';

const frame = () => Promise.resolve();

describe('the rooms built before the first frame', () => {
  it('steps a frame at a time until a step builds nothing more', async () => {
    let built = 0;
    const left = [1, 1, 1, 0, 1];
    const steps = await buildAhead({ step: () => (built += left.shift() ?? 0), count: () => built, frame });
    expect(steps).toBe(4);
    expect(built).toBe(3);
  });

  it('stops at its most, however much is left to build', async () => {
    let built = 0;
    expect(await buildAhead({ step: () => (built += 1), count: () => built, frame, most: 5 })).toBe(5);
    expect(await buildAhead({ step: () => (built += 1), count: () => built, frame })).toBe(AHEAD);
  });

  it('stops as soon as the world is let go, and waits a frame between steps', async () => {
    let built = 0;
    let waited = 0;
    const steps = await buildAhead({ step: () => (built += 1), count: () => built, frame: async () => void (waited += 1), alive: () => built < 3 });
    expect(steps).toBe(3);
    expect(waited).toBe(3);
  });

  it('lets a step that fails go: what was built is warmed as it is', async () => {
    const steps = await buildAhead({
      step: () => {
        throw new Error('no context');
      },
      count: () => 0,
      frame,
    });
    expect(steps).toBe(1);
  });
});
