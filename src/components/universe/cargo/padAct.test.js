import { describe, expect, it } from 'vitest';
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
  it('is Back/View, on the press, and none of the flight’s or E’s', async () => {
    const { PAD_DUMP, createPadAct: make } = await import('./padAct');
    expect(PAD_DUMP).toEqual({ button: 'back', cap: 'View' });
    const a = make(PAD_DUMP.button);
    expect([a.pressed({ back: true }), a.pressed({ back: true }), a.pressed({ back: false }), a.pressed({ back: true, x: true })]).toEqual([true, false, false, true]);
    expect(['a', 'b', 'x', 'y', 'lb', 'rb', 'lt', 'rt', 'start', 'up', 'down', 'left', 'right']).not.toContain(PAD_DUMP.button);
  });
});
