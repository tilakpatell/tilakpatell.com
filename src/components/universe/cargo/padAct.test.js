import { describe, expect, it } from 'vitest';
import * as padAct from './padAct';
import { PAD_ACT, createPadAct } from './padAct';

describe('a pad’s button for E', () => {
  it('acts once a press, on the frame it goes down', () => {
    const a = createPadAct();
    const down = { [PAD_ACT.button]: true };
    const up = { [PAD_ACT.button]: false };
    expect([a.pressed(up), a.pressed(down), a.pressed(down), a.pressed(up), a.pressed(down)]).toEqual([false, true, false, false, true]);
  });
  it('takes no pad as the button up', () => {
    const a = createPadAct();
    expect(a.pressed(null)).toBe(false);
    expect(a.pressed({ x: true })).toBe(true);
    expect(a.pressed(null)).toBe(false);
  });
  it('is not a button the flight already takes (A boosts, RT fires)', () => {
    expect(['a', 'lb', 'rt', 'lt']).not.toContain(PAD_ACT.button);
  });
});

describe('a pad’s button for a jettison', () => {
  it('is none: the jettison is K held, and View is the map', () => {
    expect(padAct).not.toHaveProperty('PAD_DUMP');
  });
});
