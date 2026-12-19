import { describe, expect, it } from 'vitest';
import { answerCap, promptOf } from './prompt.js';

describe('the prompt', () => {
  it('is a cap, a verb and a thing, with a second act beside it', () => {
    const p = promptOf({ act: { legend: 'J', verb: 'Jump', thing: 'Tau Ceti' }, second: { legend: 'R', verb: 'Scan' } });
    expect(p).toMatchObject({ cap: { kind: 'text', text: 'J' }, verb: 'Jump', thing: 'Tau Ceti', refused: false, touch: false });
    expect(p.second).toEqual({ cap: { kind: 'text', text: 'R' }, verb: 'Scan' });
  });

  it('shows a refused act with its why, never held', () => {
    const p = promptOf({ act: { legend: 'E', verb: 'Dock', thing: 'Home', why: 'too large for this bay' } });
    expect(p.refused).toBe(true);
    expect(p.why).toBe('too large for this bay');
    expect(() => promptOf({ act: { legend: 'E', verb: 'Dock', why: 'no', hold: 0.5 } })).toThrow(/not held/);
  });

  it('is seven words at most, the second’s with it', () => {
    expect(() => promptOf({ act: { legend: 'E', verb: 'Dock', thing: 'the long way round', why: 'not here, not now' } })).toThrow(/over 7/);
  });

  it('wears no cap by touch: the prompt is the button', () => {
    expect(promptOf({ act: { legend: 'E', verb: 'Open', thing: 'Door' }, hand: 'touch' })).toMatchObject({ cap: null, touch: true });
    expect(promptOf({ act: { legend: 's', verb: 'Open' }, hand: 'diamond' }).cap).toEqual({ kind: 'place', place: 's' });
  });
});

describe('a talk’s answers (A20)', () => {
  it('wear their number’s cap by keys, the confirm’s on the one in focus by a controller, none by touch', () => {
    expect(answerCap({ i: 2, hand: 'keys' })).toEqual({ kind: 'text', text: '3' });
    expect(answerCap({ i: 0, focus: 0, hand: 'letters', confirm: 'A' })).toEqual({ kind: 'text', text: 'A' });
    expect(answerCap({ i: 1, focus: 0, hand: 'letters', confirm: 'A' })).toBe(null);
    expect(answerCap({ i: 0, focus: 0, hand: 'touch' })).toBe(null);
  });
});
