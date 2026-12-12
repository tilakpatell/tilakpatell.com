import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SCENE } from '../../lib/cutscene/clock';
import { LANDING_DISSOLVE, holdLanding } from './landingHold';

describe('the hold over a world that brings the ship down live', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());
  const start = () => {
    const events = { setView: vi.fn(), onDissolve: vi.fn(), onDone: vi.fn(), onFallback: vi.fn() };
    return { run: holdLanding(events), ...events };
  };

  it('holds the cloud’s sheet till the world is ready, then dissolves off it and lets the world go', () => {
    const { run, setView, onDissolve, onDone } = start();
    expect(setView).toHaveBeenLastCalledWith(expect.objectContaining({ shown: true, card: true, dissolving: false }));
    vi.advanceTimersByTime(5000);
    expect(onDissolve).not.toHaveBeenCalled();
    run.ready();
    expect(onDissolve).toHaveBeenCalledTimes(1);
    expect(setView).toHaveBeenLastCalledWith(expect.objectContaining({ card: false, dissolving: true }));
    run.ready();
    expect(onDissolve).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(LANDING_DISSOLVE - 1);
    expect(onDone).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('dissolves at the longest hold however the world is getting on', () => {
    const { onDissolve } = start();
    vi.advanceTimersByTime(SCENE.most);
    expect(onDissolve).toHaveBeenCalledTimes(1);
  });

  it('hands over to the way cover if the world fails, but not once it is going', () => {
    const a = start();
    a.run.failed();
    expect(a.onFallback).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(SCENE.most);
    expect(a.onDissolve).not.toHaveBeenCalled();
    const b = start();
    b.run.ready();
    b.run.failed();
    expect(b.onFallback).not.toHaveBeenCalled();
  });
});
