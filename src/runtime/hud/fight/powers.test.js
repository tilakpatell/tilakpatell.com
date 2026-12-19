// The powers as plain strokes (the design, §4.4; ruled 17 December): a glyph each in a ring that grows as it charges,
// the caps that show, a refusal's nudge. No browser.
import { describe, expect, it } from 'vitest';
import { POWERS, powersOf } from './powers.js';

const p = (state, charge = 1, more = {}) => ({ id: 'salvo', glyph: 'p-salvo', key: 'G', state, charge, ...more });
const ringOf = (one) => one.strokes.filter((s) => s.tag === 'ring');
const glyphOf = (one) => one.strokes.find((s) => s.glyph);

describe('the powers', () => {
  it('spaces each glyph in its ring along a row about the middle', () => {
    expect(POWERS).toEqual({ ring: 15, glyph: 20, pitch: 46 });
    const row = powersOf([p('ready'), { ...p('ready'), id: 'b' }, { ...p('ready'), id: 'c' }], { uses: {}, now: 0 });
    expect(row.map((o) => o.x)).toEqual([-46, 0, 46]);
  });

  it('draws a whole ring in ink when ready, in the accent while on', () => {
    const [ready] = powersOf([p('ready')], { uses: {}, now: 0 });
    expect(ringOf(ready)).toEqual([{ role: 'ink', w: 1.5, arc: [0, 0, 15, 0, 360], tag: 'ring' }]);
    expect(glyphOf(ready).role).toBe('ink');
    const [on] = powersOf([p('on')], { uses: {}, now: 0 });
    expect(ringOf(on)[0].role).toBe('accent');
    expect(glyphOf(on).role).toBe('accent');
  });

  it('grows its ring as it cools, the glyph dim', () => {
    const [cool] = powersOf([p('cool', 0.25)], { uses: {}, now: 0 });
    expect(ringOf(cool)).toEqual([
      { role: 'ink', w: 1.5, arc: [0, 0, 15, 0, 90], tag: 'ring' },
      { role: 'faint', w: 1.5, arc: [0, 0, 15, 90, 360], tag: 'ring' },
    ]);
    expect(glyphOf(cool).role).toBe('faint');
  });

  it('nudges a refused glyph three units once and shows its share in amber for 1.5 s', () => {
    const [now] = powersOf([p('cool', 0.4, { refusedAt: 10 })], { uses: {}, now: 10.05 });
    expect(glyphOf(now).at).toEqual([3, 0]);
    expect(ringOf(now)[0].role).toBe('amber');
    const [later] = powersOf([p('cool', 0.4, { refusedAt: 10 })], { uses: {}, now: 10.5 });
    expect(glyphOf(later).at).toEqual([0, 0]);
    expect(ringOf(later)[0].role).toBe('amber');
    const [gone] = powersOf([p('cool', 0.4, { refusedAt: 10 })], { uses: {}, now: 11.6 });
    expect(ringOf(gone)[0].role).toBe('ink');
  });

  it('shows a power’s cap until it has been used three times, and for 5 s after the hand changes', () => {
    expect(powersOf([p('ready')], { uses: { salvo: 2 }, now: 0 })[0].cap).toBe('G');
    expect(powersOf([p('ready')], { uses: { salvo: 3 }, now: 0 })[0].cap).toBe(null);
    expect(powersOf([p('ready')], { uses: { salvo: 9 }, now: 4, handChangedAt: 0 })[0].cap).toBe('G');
    expect(powersOf([p('ready')], { uses: { salvo: 9 }, now: 5, handChangedAt: 0 })[0].cap).toBe(null);
  });

  it('shows no cap by touch: the button is the prompt', () => {
    expect(powersOf([p('ready')], { uses: {}, now: 0, hand: 'touch' })[0].cap).toBe(null);
  });
});
