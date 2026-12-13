import { describe, expect, it } from 'vitest';
import { MOTION, createMotion } from './fightMotion';

const DT = 1 / 60;
const fly = (vel, seconds, fast = false) => {
  const m = createMotion();
  let jinkFrames = 0;
  let frames = 0;
  for (let t = 0; t < seconds; t += DT) {
    const s = m.observe(DT, vel(t), fast);
    frames += 1;
    if (s.jinking) jinkFrames += 1;
  }
  return { m, share: jinkFrames / frames };
};

describe('what the target is doing (createMotion)', () => {
  it('counts how long it has flown straight', () => {
    const { m } = fly(() => [0, 0, -10], 3);
    expect(m.state.straightFor).toBeGreaterThan(2.9);
    expect(m.state.jinking).toBe(false);
  });

  it('calls a steady turn neither straight nor a jink: a lead allows for it', () => {
    const { m, share } = fly((t) => [Math.sin(t * 0.8) * 10, 0, -Math.cos(t * 0.8) * 10], 6);
    expect(m.state.straightFor).toBe(0);
    expect(share).toBeLessThan(0.05);
  });

  it('calls a turn broken or reversed a jink, and counts it a moment after', () => {
    const { share } = fly((t) => [Math.sin(t * 6) * 10, 0, -10], 6);
    expect(share).toBeGreaterThan(0.7);
    const m = createMotion();
    for (let t = 0; t < 1; t += DT) m.observe(DT, [0, 0, -10]);
    m.observe(DT, [10, 0, 0]); // (a hard break)
    expect(m.state.jinking).toBe(true);
    for (let t = 0; t < MOTION.jinkFor - 0.1; t += DT) m.observe(DT, [10, 0, 0]);
    expect(m.state.jinking).toBe(true);
    for (let t = 0; t < 0.3; t += DT) m.observe(DT, [10, 0, 0]);
    expect(m.state.jinking).toBe(false);
  });

  it('knows the boost, and survives junk', () => {
    expect(fly(() => [0, 0, -10], 1, true).m.state).toMatchObject({ boosting: true, straightFor: 0 });
    const m = createMotion();
    for (const dt of [0, -1, NaN, Infinity]) m.observe(dt, [0, 0, 0]);
    expect(m.state).toEqual({ straightFor: 0, jinking: false, boosting: false });
  });
});
