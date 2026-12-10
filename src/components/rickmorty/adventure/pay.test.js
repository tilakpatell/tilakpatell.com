import { beforeEach, describe, expect, it } from 'vitest';
import { createSaves } from '../../../runtime/saves';
import { PAID_KEY, PAY, createPay, payFeed, repeatPay, visitCap } from './pay';

const memoryStore = () => {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
};

let saves;
beforeEach(() => {
  saves = createSaves({ local: memoryStore(), session: memoryStore() });
});

describe('the rates', () => {
  it('pays a tenth of a first win for a repeat, in whole Schmeckles', () => {
    expect(repeatPay()).toBe(Math.floor(PAY.win * PAY.share));
    expect(repeatPay(105, 0.1)).toBe(10);
    expect(Number.isInteger(repeatPay())).toBe(true);
  });
  it('keeps a visit’s repeats under one first win', () => {
    expect(visitCap()).toBe(PAY.repeats * repeatPay());
    expect(visitCap()).toBeLessThan(PAY.win);
  });
  it('pays an episode more than a first win', () => {
    expect(PAY.episode).toBeGreaterThan(PAY.win);
  });
});

describe('createPay', () => {
  it('pays an episode once, ever', () => {
    const pay = createPay({ saves });
    expect(pay.episode(3)).toBe(PAY.episode);
    expect(pay.episode(3)).toBe(0);
    expect(createPay({ saves }).episode(3)).toBe(0);
    expect(saves.get(PAID_KEY, null).episodes).toEqual([3]);
  });
  it('turns away an episode that is not one', () => {
    const pay = createPay({ saves });
    for (const n of [0, 14, 2.5, '3', null]) expect(pay.episode(n)).toBe(0);
  });
  it('pays a first win, then a tenth, three a visit at most', () => {
    const pay = createPay({ saves });
    expect(pay.win('vat')).toBe(PAY.win);
    expect([pay.win('vat'), pay.win('vat'), pay.win('dome'), pay.win('vat')]).toEqual([repeatPay(), repeatPay(), PAY.win, repeatPay()]);
    expect(pay.repeatsLeft).toBe(0);
    expect(pay.win('vat')).toBe(0);
    expect(pay.win('dome')).toBe(0);
  });
  it('still pays a first win once the visit’s repeats are spent', () => {
    const pay = createPay({ saves, won: ['a'] });
    pay.win('a');
    pay.win('a');
    pay.win('a');
    expect(pay.win('b')).toBe(PAY.win);
  });
  it('remembers first wins across visits, and starts each visit’s repeats afresh', () => {
    const one = createPay({ saves });
    one.win('vat');
    for (let i = 0; i < 4; i++) one.win('vat');
    const two = createPay({ saves });
    expect(two.repeatsLeft).toBe(PAY.repeats);
    expect(two.win('vat')).toBe(repeatPay());
  });
  it('takes what was won before the ledger as won (no first pay for it)', () => {
    const pay = createPay({ saves, won: ['vat'], episodes: [1, 2] });
    expect(pay.win('vat')).toBe(repeatPay());
    expect(pay.episode(2)).toBe(0);
    expect(pay.episode(1)).toBe(0);
  });
  it('turns away a place that is not a name', () => {
    const pay = createPay({ saves });
    for (const p of ['', null, 4, {}]) expect(pay.win(p)).toBe(0);
  });
  it('starts afresh from a broken save', () => {
    saves.register({ key: PAID_KEY, version: 1 });
    saves.set(PAID_KEY, { episodes: 'no', won: 7 });
    const pay = createPay({ saves });
    expect(pay.episode(1)).toBe(PAY.episode);
    expect(pay.win('vat')).toBe(PAY.win);
  });
  it('works with no saves at all (a visit’s memory only)', () => {
    const pay = createPay();
    expect(pay.win('vat')).toBe(PAY.win);
    expect(pay.win('vat')).toBe(repeatPay());
  });
});

describe('payFeed', () => {
  const placeOf = (id) => ({ vat: 'vatplace' })[id] ?? null;
  it('pays an episode the feed says has ended, once', () => {
    const pay = createPay({ saves });
    expect(payFeed(pay, { type: 'task', id: 'x' }, [{ type: 'step' }, { type: 'done', episode: 4 }, { type: 'episode', episode: 5 }], placeOf)).toBe(PAY.episode);
    expect(payFeed(pay, { type: 'task', id: 'x' }, [{ type: 'done', episode: 4 }], placeOf)).toBe(0);
  });
  it('marks a task’s place won without paying it (its task pays elsewhere)', () => {
    const pay = createPay({ saves });
    expect(payFeed(pay, { type: 'task', id: 'vat' }, [], placeOf)).toBe(0);
    expect(pay.win('vatplace')).toBe(repeatPay());
  });
  it('pays nothing for nothing', () => {
    const pay = createPay({ saves });
    expect(payFeed(pay, null, null)).toBe(0);
    expect(payFeed(pay, { type: 'none' }, [{ type: 'end' }])).toBe(0);
  });
});
