import { describe, expect, it } from 'vitest';
import { LEVELS, waitFor } from '../../../lib/npc/pressure';
import { FOOT, createFootPressure, createTrack, shotFor } from './footPressure';

describe('on-foot pressure: the cast’s hit budget on the ground', () => {
  it('the ground’s base is the level’s, scaled: a person is a smaller, slower thing to hit than a ship', () => {
    expect(FOOT.scale).toBeGreaterThan(1);
    const p = createFootPressure('normal');
    expect(p.base).toBeCloseTo(LEVELS.normal.base * FOOT.scale);
    expect(createFootPressure('nonsense').base).toBeCloseTo(LEVELS.normal.base * FOOT.scale);
  });

  it('standing still or keeping one way is straight; a turn back is a jink; a sprint is a boost', () => {
    const tr = createTrack();
    let t = 0;
    for (; t < 2; t += 0.1) tr.step({ vx: 0, vz: 0 }, t);
    expect(tr.step({ vx: 0, vz: 0 }, t)).toMatchObject({ jinking: false, boosting: false });
    expect(tr.step({ vx: 0, vz: 0 }, t).straightFor).toBeGreaterThanOrEqual(1.9);
    for (let k = 0; k < 10; k++, t += 0.1) tr.step({ vx: 3, vz: 0 }, t);
    expect(tr.step({ vx: 3, vz: 0 }, t).straightFor).toBeGreaterThan(0.8);
    const back = tr.step({ vx: -3, vz: 0 }, (t += 0.1));
    expect(back.jinking).toBe(true);
    expect(back.straightFor).toBe(0);
    expect(tr.step({ vx: -3, vz: 0, sprinting: true }, (t += 0.1)).boosting).toBe(true);
    // (a jink fades a second after the last turn)
    for (let k = 0; k < 15; k++, t += 0.1) tr.step({ vx: -3, vz: 0 }, t);
    expect(tr.step({ vx: -3, vz: 0 }, t).jinking).toBe(false);
  });

  it('a shot: with no token, or before aim settles, or before the wait is up, it goes by; else it is true', () => {
    const p = createFootPressure('normal', { tokens: 1 });
    const you = { straightFor: 3, jinking: false, boosting: false, distance: 15 };
    expect(shotFor(p, 'a', 0, you)).toBe('miss'); // (aim settling)
    expect(shotFor(p, 'b', 0.1, you)).toBe('miss'); // (no token: a holds it)
    expect(shotFor(p, 'a', LEVELS.normal.settle + 0.01, you)).toBe('hit');
    expect(shotFor(p, 'b', LEVELS.normal.settle + 0.02, you)).toBe('miss'); // (the wait)
    const wait = waitFor(p.base, you);
    expect(shotFor(p, 'b', LEVELS.normal.settle + 0.02 + wait, you)).toBe('hit'); // (the token passed on)
  });

  it('jinking waits four times as long as standing still, close in', () => {
    const still = waitFor(LEVELS.normal.base * FOOT.scale, { straightFor: 3, distance: 15 });
    const jink = waitFor(LEVELS.normal.base * FOOT.scale, { jinking: true, distance: 15 });
    expect(jink / still).toBeCloseTo(4);
  });
});
