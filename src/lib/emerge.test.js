import { afterEach, describe, expect, it, vi } from 'vitest';
import { EMERGE_MOST, emerge, emergeWhere, expectEmerge, takeEmerge } from './emerge';

describe('emerge', () => {
  let undo = () => {};
  afterEach(() => {
    undo();
    vi.useRealTimers();
  });

  it('gives a page nothing when no crossing is coming', () => {
    expect(takeEmerge(['gatehome', 'rifthome'])).toBeNull();
  });

  it('hands the crossing to the page that can be come into by it, once', () => {
    undo = expectEmerge('gatehome');
    expect(takeEmerge('rift')).toBeNull();
    const got = takeEmerge(['gatehome', 'rifthome']);
    expect(got?.name).toBe('gatehome');
    expect(takeEmerge('gatehome')).toBeNull();
  });

  it('calls the page as the way out begins, and at once if it already has', () => {
    undo = expectEmerge('rift');
    const got = takeEmerge('rift');
    const fn = vi.fn();
    got.onOut(fn);
    expect(fn).not.toHaveBeenCalled();
    emerge();
    expect(fn).toHaveBeenCalledTimes(1);
    emerge();
    expect(fn).toHaveBeenCalledTimes(1);
    const late = vi.fn();
    got.onOut(late);
    expect(late).toHaveBeenCalledTimes(1);
  });

  it('lets a page stop listening', () => {
    undo = expectEmerge('gate');
    const fn = vi.fn();
    const unhear = takeEmerge('gate').onOut(fn);
    unhear();
    emerge();
    expect(fn).not.toHaveBeenCalled();
  });

  it('lets the page go when the overlay goes without saying', () => {
    undo = expectEmerge('rifthome');
    const fn = vi.fn();
    takeEmerge('rifthome').onOut(fn);
    undo();
    expect(fn).toHaveBeenCalledTimes(1);
    expect(takeEmerge('rifthome')).toBeNull();
  });

  it('gives the word anyway once the most it waits has gone', () => {
    vi.useFakeTimers();
    undo = expectEmerge('gate');
    const fn = vi.fn();
    takeEmerge('gate').onOut(fn);
    vi.advanceTimersByTime(EMERGE_MOST - 1);
    expect(fn).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('lets an earlier crossing’s page go as a new one starts', () => {
    const first = expectEmerge('gate');
    const fn = vi.fn();
    takeEmerge('gate').onOut(fn);
    undo = expectEmerge('gatehome');
    expect(fn).toHaveBeenCalledTimes(1);
    first(); // (an old undo leaves the new crossing be)
    expect(takeEmerge('gatehome')?.name).toBe('gatehome');
  });
  it('carries where the page says its ship comes out to the overlay, for that crossing only', () => {
    undo = expectEmerge('gate');
    expect(emergeWhere('gate')).toBeNull();
    const take = takeEmerge('gate');
    take.tell('hoth');
    expect(emergeWhere('gate')).toBe('hoth');
    expect(emergeWhere('rift')).toBeNull();
    undo();
    expect(emergeWhere('gate')).toBeNull();
  });
});
