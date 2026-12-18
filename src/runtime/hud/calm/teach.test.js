import { describe, expect, it } from 'vitest';
import { LESSON_MS, lessonOf, stepTeach, teaching, used, wayOutTaught } from './teach.js';

const L = [
  { id: 'throttle', caps: ['W', 'S'], verb: 'Throttle' },
  { id: 'look', caps: ['Mouse'], verb: 'Look about' },
];

describe('teaching', () => {
  it('teaches one at a time, only when calm and nothing else is offered', () => {
    let t = teaching(L);
    expect(lessonOf(stepTeach(t, 0, { calm: false }))).toBe(null);
    expect(lessonOf(stepTeach(t, 0, { offered: true }))).toBe(null);
    t = stepTeach(t, 0);
    expect(lessonOf(t).id).toBe('throttle');
    expect(stepTeach(t, 100)).toBe(t);
  });

  it('wears one or two caps, never more', () => {
    expect(lessonOf(stepTeach(teaching(L), 0)).caps).toEqual(['W', 'S']);
    expect(() => teaching([{ id: 'x', caps: ['A', 'B', 'C'], verb: 'X' }])).toThrow(/one or two caps/);
    expect(() => teaching([{ id: 'x', caps: [], verb: 'X' }])).toThrow(/one or two caps/);
  });

  it('goes when used three times, is kept as learnt, and the next comes', () => {
    let t = stepTeach(teaching(L), 0);
    t = used(used(t, 'throttle'), 'throttle');
    expect(lessonOf(t).id).toBe('throttle');
    t = used(t, 'throttle');
    expect(lessonOf(t)).toBe(null);
    expect(t.learnt).toEqual(['throttle']);
    expect(lessonOf(stepTeach(t, 10)).id).toBe('look');
  });

  it('goes after 12 s, to the back of the line, and comes again', () => {
    let t = stepTeach(teaching(L), 0);
    t = stepTeach(t, LESSON_MS);
    expect(lessonOf(t).id).toBe('look');
    t = stepTeach(t, 2 * LESSON_MS);
    expect(lessonOf(t).id).toBe('throttle');
  });

  it('never teaches what is learnt, nor what was used three times before its lesson', () => {
    expect(lessonOf(stepTeach(teaching(L, ['throttle']), 0)).id).toBe('look');
    let t = teaching(L);
    for (let i = 0; i < 3; i++) t = used(t, 'throttle');
    expect(lessonOf(stepTeach(t, 0)).id).toBe('look');
  });

  it('takes the way out’s taught cap away while a lesson stands (A25), and a setting turns it off', () => {
    const t = stepTeach(teaching(L), 0);
    expect(wayOutTaught(teaching(L))).toBe(true);
    expect(wayOutTaught(t)).toBe(false);
    expect(lessonOf(stepTeach(t, 10, { off: true }))).toBe(null);
  });
});
