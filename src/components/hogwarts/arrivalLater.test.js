import { describe, expect, it, vi } from 'vitest';
import { arrivalLater } from './arrivalLater';

const store = (data) => ({ register: vi.fn(), get: vi.fn(() => data) });
const ride = () => {
  const r = { active: false, save: { house: 'ravenclaw', arrived: 2 }, start: vi.fn(() => (r.active = true)), skip: vi.fn(() => true), answer: vi.fn(), step: vi.fn(), info: vi.fn(() => ({ part: 'boats' })), jump: vi.fn(), dispose: vi.fn() };
  return r;
};

describe('the arrival, built when it is first played', () => {
  it('builds nothing for a visitor who has arrived, and reads their save from the store', () => {
    const make = vi.fn(ride);
    const a = arrivalLater(make, store({ house: 'hufflepuff', arrived: 1, password: 'fortuna' }));
    expect(a.built).toBe(false);
    expect(a.active).toBe(false);
    expect(a.save).toMatchObject({ house: 'hufflepuff', arrived: 1, password: 'fortuna' });
    // (a frame’s step, a skip, an answer and the end of the world ask nothing of sets that were never built)
    a.step(0.016, () => false);
    expect(a.skip()).toBe(false);
    a.answer(1);
    expect(a.info()).toMatchObject({ part: null, skippable: false });
    a.dispose();
    expect(make).not.toHaveBeenCalled();
  });
  it('reads a blank save where the store has none', () => {
    expect(arrivalLater(ride, store(null)).save).toMatchObject({ house: null, arrived: 0 });
    expect(arrivalLater(ride).save).toMatchObject({ arrived: 0 });
  });
  it('builds once, at the first start, and is the arrival from then on', () => {
    const made = [];
    const make = vi.fn(() => (made.push(ride()), made[0]));
    const a = arrivalLater(make, store({ arrived: 0 }));
    a.start('boats');
    a.start(null);
    expect(make).toHaveBeenCalledTimes(1);
    expect(made[0].start).toHaveBeenNthCalledWith(1, 'boats');
    expect(a.built).toBe(true);
    expect(a.active).toBe(true);
    expect(a.save).toBe(made[0].save);
    a.step(0.1, 'p');
    expect(made[0].step).toHaveBeenCalledWith(0.1, 'p');
    expect(a.skip()).toBe(true);
    expect(a.info()).toEqual({ part: 'boats' });
    a.dispose();
    expect(made[0].dispose).toHaveBeenCalled();
  });
});
