import { describe, expect, it } from 'vitest';
import { createChord } from './chord';

const pad = (over = {}) => ({ lb: false, b: false, x: false, y: false, rb: false, lx: 0, ...over });

describe('the LB chord', () => {
  it('passes a reading through untouched with LB up, but for LB itself', () => {
    const c = createChord();
    const r = c.step(pad({ b: true, x: true }));
    expect(r.says).toEqual([]);
    expect(r.reading).toMatchObject({ b: true, x: true, lb: false });
  });

  it('is the last target on LB’s release, when nothing was pressed with it', () => {
    const c = createChord();
    expect(c.step(pad({ lb: true })).says).toEqual([]);
    expect(c.step(pad({ lb: true })).says).toEqual([]);
    expect(c.step(pad()).says).toEqual(['prevTarget']);
    expect(c.step(pad()).says).toEqual([]);
  });

  it('is the big power on B and the planet’s on X with LB held, each on its press, and no last target after', () => {
    const c = createChord();
    c.step(pad({ lb: true }));
    const big = c.step(pad({ lb: true, b: true }));
    expect(big.says).toEqual(['ultimate']);
    // (B and X held under LB are the chord’s: the reading hides them, so the crew’s power and the act do not go too)
    expect(big.reading).toMatchObject({ b: false, lb: false });
    expect(c.step(pad({ lb: true, b: true })).says).toEqual([]);
    expect(c.step(pad({ lb: true, x: true })).says).toEqual(['planetPower']);
    expect(c.step(pad()).says).toEqual([]);
  });

  it('keeps a B held from before LB the crew’s, not the big one', () => {
    const c = createChord();
    c.step(pad({ b: true }));
    const r = c.step(pad({ b: true, lb: true }));
    expect(r.says).toEqual([]);
    expect(r.reading.b).toBe(false);
  });

  it('gives nothing for no pad, and forgets a chord when the pad goes', () => {
    const c = createChord();
    c.step(pad({ lb: true }));
    expect(c.step(null)).toEqual({ says: [], reading: null });
    expect(c.step(pad()).says).toEqual([]);
  });

  it('triggers countermeasure, subtarget and wingOrder under LB while masking those buttons from plain presses', () => {
    const c = createChord();
    c.step(pad({ lb: true }));
    const cm = c.step(pad({ lb: true, y: true }));
    expect(cm.says).toEqual(['countermeasure']);
    expect(cm.reading.y).toBe(false);
    const sub = c.step(pad({ lb: true, y: false, rb: true }));
    expect(sub.says).toEqual(['subtarget']);
    expect(sub.reading.rb).toBe(false);
    const wing = c.step(pad({ lb: true, rb: false, right: true }));
    expect(wing.says).toEqual(['wingOrder']);
    expect(wing.reading.right).toBe(false);
    expect(c.step(pad()).says).toEqual([]);
  });
});
