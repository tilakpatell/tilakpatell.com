import { describe, expect, it, vi } from 'vitest';
import { REST, arrivalLater } from './arrivalLater';

const store = (data) => ({ register: vi.fn(), get: vi.fn(() => data) });
const ride = () => {
  const r = { active: false, save: { house: 'ravenclaw', arrived: 2 }, start: vi.fn(() => (r.active = true)), skip: vi.fn(() => true), answer: vi.fn(), step: vi.fn(), info: vi.fn(() => ({ part: 'boats' })), jump: vi.fn(), dispose: vi.fn() };
  return r;
};

describe('the arrival, built when it is first played', () => {
  it('builds nothing for a visitor who has arrived, and reads their save from the store', () => {
    const make = vi.fn(ride);
    const a = arrivalLater(make, store({ house: 'hufflepuff', arrived: 1, wand: 'holly' }));
    expect(a.built).toBe(false);
    expect(a.active).toBe(false);
    expect(a.save).toMatchObject({ house: 'hufflepuff', arrived: 1, wand: 'holly' });
    // (a frame’s step, a skip, an answer and the end of the world ask nothing of sets that were never built)
    a.step(0.016, () => false);
    expect(a.skip()).toBe(false);
    a.answer(1);
    expect(a.info()).toMatchObject({ part: null, skippable: false });
    a.dispose();
    expect(make).not.toHaveBeenCalled();
  });
  it('gives what the first shot waits on once built, and nothing before', () => {
    const r = ride();
    const a = arrivalLater(() => r, store({ arrived: 0 }));
    expect(a.opening).toBe(null);
    const p = Promise.resolve();
    r.opening = p;
    a.start(null);
    expect(a.opening).toBe(p);
    r.opening = null;
    expect(a.opening).toBe(null);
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
  it('lets its sets go a few seconds after a ride ends, keeps the save, and builds again when asked', () => {
    const made = [];
    const make = vi.fn(() => {
      const r = ride();
      made.push(r);
      return r;
    });
    const a = arrivalLater(make, store({ arrived: 0 }));
    a.start(null);
    a.step(1, () => false);
    // (the ride ends: not yet, then gone)
    a.idle(REST * 2);
    expect(a.built).toBe(true);
    made[0].active = false;
    a.idle(REST / 2);
    expect(made[0].dispose).not.toHaveBeenCalled();
    expect(a.built).toBe(true);
    a.idle(REST / 2);
    expect(made[0].dispose).toHaveBeenCalledTimes(1);
    expect(a.built).toBe(false);
    expect(a.save).toBe(made[0].save);
    // (nothing more is asked of the sets that have gone, at the world’s end either)
    a.step(1, () => false);
    a.idle(REST);
    a.dispose();
    expect(made[0].step).toHaveBeenCalledTimes(1);
    expect(made[0].dispose).toHaveBeenCalledTimes(1);
    // (the Menu’s “The arrival”: built again)
    a.start('station');
    expect(make).toHaveBeenCalledTimes(2);
    expect(made[1].start).toHaveBeenCalledWith('station');
  });
  it('holds sets that were built for a jump and never ridden', () => {
    const r = ride();
    const a = arrivalLater(() => r, store({ arrived: 1 }));
    a.jump('hall');
    a.idle(REST * 3);
    expect(r.dispose).not.toHaveBeenCalled();
  });
});

describe('the arrival held for an entry cutscene, through its lazy face', () => {
  it('passes the cue on to the ride it builds, and lets it go', () => {
    const r = { ...ride(), held: false };
    r.start = vi.fn((at, o) => (r.held = Boolean(o?.held)));
    r.release = vi.fn(() => !(r.held = false));
    const a = arrivalLater(() => r, store({ arrived: 0 }));
    expect(a.release()).toBe(false); // (nothing built: nothing held)
    a.start(null, { held: true });
    expect(r.start).toHaveBeenCalledWith(null, { held: true });
    expect(a.held).toBe(true);
    expect(a.release()).toBe(true);
    expect(a.held).toBe(false);
  });
});
