import { describe, expect, it } from 'vitest';
import { createPayLedger } from '../universe/shared/wallet';
import { earnInto } from './useRmEarn';

const wallet = () => {
  const calls = [];
  return { calls, pay: (...a) => calls.push(a) };
};

describe('Rick and Morty paying into the wallet', () => {
  it('pays one of a deed, as every caller always has, when no units are said', () => {
    const w = wallet();
    const ledger = createPayLedger([]);
    expect(earnInto(w.pay, ledger, 'citadel', 'daycare')).toBe(true);
    expect(earnInto(w.pay, ledger, 'duel', 'evil')).toBe(true);
    expect(w.calls).toEqual([
      ['questDone', 1, 'rickmorty'],
      ['killAce', 1, 'rickmorty'],
    ]);
  });

  it('pays a once-deed once, whatever its units', () => {
    const w = wallet();
    const ledger = createPayLedger(['quest:gazorpazorp:race']);
    expect(earnInto(w.pay, ledger, 'quest', 'race', 'gazorpazorp', 3)).toBe(false);
    expect(earnInto(w.pay, ledger, 'found', 'gate', 'gazorpazorp')).toBe(true);
    expect(earnInto(w.pay, ledger, 'found', 'gate', 'gazorpazorp')).toBe(false);
    expect(w.calls).toEqual([['found', 1, 'rickmorty']]);
  });

  it('pays an odd job every time, in its units', () => {
    const w = wallet();
    const ledger = createPayLedger([]);
    expect(earnInto(w.pay, ledger, 'job', null, null, 2)).toBe(true);
    expect(earnInto(w.pay, ledger, 'job', null, null, 2)).toBe(true);
    expect(earnInto(w.pay, ledger, 'job')).toBe(true);
    expect(w.calls).toEqual([
      ['jobDone', 2, 'rickmorty'],
      ['jobDone', 2, 'rickmorty'],
      ['jobDone', 1, 'rickmorty'],
    ]);
  });

  it('never pays less than one, nor a part of one', () => {
    const w = wallet();
    const ledger = createPayLedger([]);
    for (const u of [0, -2, 1.5, NaN, '3']) earnInto(w.pay, ledger, 'job', null, null, u);
    expect(w.calls.every((c) => c[1] === 1)).toBe(true);
  });
});
