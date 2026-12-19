import { describe, expect, it } from 'vitest';
import * as T from 'three';
import { RIPPLE, createForceRipples, forceLook } from './duelForce';

describe('the Force, felt', () => {
  it('reads the fight’s push and force events, a miss a weaker breath of it', () => {
    expect(forceLook({ type: 'hit' })).toBeNull();
    expect(forceLook(null)).toBeNull();
    const push = forceLook({ type: 'push', result: 'shoved' });
    expect(push).toMatchObject({ move: 'push', k: 1, ripple: RIPPLE.push });
    expect(push.dolly).toBeGreaterThan(0); // (the camera pushed back with it)
    const pull = forceLook({ type: 'force', move: 'pull', result: 'pulled' });
    expect(pull.dolly).toBeLessThan(0); // (and drawn in with a pull)
    expect(forceLook({ type: 'force', move: 'slow', result: 'miss' }).k).toBeLessThan(0.5);
    expect(forceLook({ type: 'force', move: 'hold', result: 'held' }).ripple).toBe(RIPPLE.hold);
    expect(forceLook({ type: 'force', move: 'lift' })).toBeNull();
  });

  it('ripples outward for a push and inward for a pull, faint, and gone at the end of its life', () => {
    expect(RIPPLE.push.to).toBeGreaterThan(RIPPLE.push.from);
    expect(RIPPLE.pull.to).toBeLessThan(RIPPLE.pull.from);
    for (const r of Object.values(RIPPLE)) expect(r.peak).toBeLessThanOrEqual(0.25);
    const scene = new T.Scene();
    const ripples = createForceRipples(scene, { count: 2 });
    ripples.play(forceLook({ type: 'push', result: 'shoved' }), [0, 0], [0, 3]);
    expect(ripples.live()).toBe(1);
    let brightest = 0;
    for (let t = 0; t < RIPPLE.push.secs + 0.1; t += 1 / 60) {
      ripples.update(1 / 60);
      for (const m of scene.children) brightest = Math.max(brightest, m.material.opacity);
    }
    expect(brightest).toBeGreaterThan(0.05);
    expect(brightest).toBeLessThanOrEqual(RIPPLE.push.peak);
    expect(ripples.live()).toBe(0);
    ripples.dispose();
    expect(scene.children).toHaveLength(0);
  });
});
