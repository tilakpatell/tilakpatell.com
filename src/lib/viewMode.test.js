import { describe, expect, it } from 'vitest';
import { HIDE, VIEWS, VIEW_CODE, VIEW_KEPT, VIEW_KEY, VIEW_ROW, VIEW_WORDS, SEAT_WORDS, easeView, eyesPose, forwardOf, hidden, isFirst, keepView, keptView, mixPose, otherView, pressWords, viewOf } from './viewMode';

describe('the view', () => {
  it('opens behind them and goes to the eyes and back', () => {
    expect(VIEWS[0]).toBe('third');
    expect(otherView('third')).toBe('first');
    expect(otherView('first')).toBe('third');
    expect(otherView(undefined)).toBe('first');
    expect(isFirst('first')).toBe(true);
    expect(isFirst('third')).toBe(false);
  });

  it('reads anything it does not know as third person', () => {
    expect(viewOf('first')).toBe('first');
    for (const v of ['third', 'cockpit', '', null, undefined, 1]) expect(viewOf(v)).toBe('third');
  });

  it('has a word for each view, on foot and in a seat, and one key', () => {
    for (const v of VIEWS) {
      expect(VIEW_WORDS[v]).toBeTruthy();
      expect(SEAT_WORDS[v]).toBeTruthy();
    }
    expect(VIEW_CODE).toBe('KeyV');
    expect(VIEW_ROW[0]).toBe('V');
  });
});

describe('the eyes', () => {
  it('looks along +z at yaw 0, +x a quarter turn on, up with a positive pitch', () => {
    expect(forwardOf(0, 0)).toEqual([0, 0, 1]);
    const [x, y, z] = forwardOf(Math.PI / 2, 0);
    expect(x).toBeCloseTo(1);
    expect(y).toBeCloseTo(0);
    expect(z).toBeCloseTo(0);
    expect(forwardOf(0, 0.5)[1]).toBeGreaterThan(0);
    expect(Math.hypot(...forwardOf(1.1, -0.4))).toBeCloseTo(1);
  });

  it('puts the camera at the head, a little ahead on the level, looking on', () => {
    const { pos, look } = eyesPose([1, 2, 3], 0, 0.3, { ahead: 0.2, reach: 10 });
    expect(pos).toEqual([1, 2, 3.2]);
    expect(Math.hypot(look[0] - pos[0], look[1] - pos[1], look[2] - pos[2])).toBeCloseTo(10);
    expect(look[1]).toBeGreaterThan(pos[1]);
  });

  it('stays at the head with nothing asked ahead', () => {
    expect(eyesPose([4, 5, 6], 2).pos).toEqual([4, 5, 6]);
  });
});

describe('the blend', () => {
  it('eases to the eyes and back, and arrives', () => {
    let k = 0;
    const first = easeView(k, true, 1 / 60);
    expect(first).toBeGreaterThan(0);
    expect(first).toBeLessThan(1);
    for (let i = 0; i < 120; i++) k = easeView(k, true, 1 / 60);
    expect(k).toBe(1);
    for (let i = 0; i < 120; i++) k = easeView(k, false, 1 / 60);
    expect(k).toBe(0);
  });

  it('holds on a frame of no time, and starts where it is going when it has no blend yet', () => {
    expect(easeView(0.3, true, 0)).toBe(0.3);
    expect(easeView(undefined, true, 0.016)).toBe(1);
    expect(easeView(NaN, false, 0.016)).toBe(0);
  });

  it('is the same after a second at 30 frames a second as at 120', () => {
    let a = 0;
    let b = 0;
    for (let i = 0; i < 6; i++) a = easeView(a, true, 1 / 30);
    for (let i = 0; i < 24; i++) b = easeView(b, true, 1 / 120);
    expect(a).toBeCloseTo(b, 5);
  });

  it('mixes the two poses, each whole at its end', () => {
    const third = { pos: [0, 4, -6], look: [0, 1, 0] };
    const first = { pos: [0, 1.7, 0], look: [0, 1.7, 10] };
    expect(mixPose(third, first, 0)).toBe(third);
    expect(mixPose(third, first, 1)).toBe(first);
    const half = mixPose(third, first, 0.5);
    expect(half.pos[1]).toBeCloseTo((4 + 1.7) / 2);
    expect(half.look[2]).toBeCloseTo(5);
  });

  it('hides the one you play before the camera reaches them', () => {
    expect(hidden(0)).toBe(false);
    expect(hidden(HIDE)).toBe(false);
    expect(hidden(HIDE + 0.01)).toBe(true);
    expect(hidden(1)).toBe(true);
  });
});

describe('the view kept for the visit', () => {
  const store = () => {
    const m = new Map();
    return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)) };
  };
  it('opens behind them, or on the fallback, until a view is kept', () => {
    expect(keptView(store())).toBe('third');
    expect(keptView(store(), 'first')).toBe('first');
    expect(keptView(null)).toBe('third');
  });
  it('keeps the walker’s choice for every room after, one of the two', () => {
    const s = store();
    expect(keepView(s, 'first')).toBe('first');
    expect(keptView(s)).toBe('first');
    expect(s.getItem(VIEW_KEPT)).toBe('first');
    expect(s.getItem(VIEW_KEY)).toBe('first');
    expect(keepView(s, 'nonsense')).toBe('third');
    expect(keptView(s, 'first')).toBe('third');
  });
  it('survives a storage that refuses', () => {
    const refusing = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); } };
    expect(keptView(refusing, 'first')).toBe('first');
    expect(keepView(refusing, 'first')).toBe('first');
  });
  it('says what P does from each view', () => {
    expect(pressWords('third')).toBe('first person');
    expect(pressWords('first')).toBe('third person');
  });
});
