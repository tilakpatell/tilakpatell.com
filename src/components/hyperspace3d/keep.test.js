import { describe, expect, it } from 'vitest';
import { createKeep } from './keep';

// a stand-in for a stage: `lost` as the browser would say it, and what was done with it
const stage = (name) => ({ name, lost: false, parked: 0, dropped: 0 });
const keepOf = () =>
  createKeep({
    lost: (s) => s.lost,
    park: (s) => (s.parked += 1),
    drop: (s) => (s.dropped += 1),
  });

describe('the jump’s stage, kept between jumps', () => {
  it('has nothing to lend before one is given', () => {
    const keep = keepOf();
    expect(keep.take()).toBe(null);
    expect(keep.has()).toBe(false);
  });

  it('keeps the first one given back, parked, and lends it to the next jump', () => {
    const keep = keepOf();
    const a = stage('a');
    keep.give(a);
    expect(a).toMatchObject({ parked: 1, dropped: 0 });
    expect(keep.has()).toBe(true);
    expect(keep.take()).toBe(a);
    keep.give(a);
    expect(a).toMatchObject({ parked: 2, dropped: 0 });
    expect(keep.take()).toBe(a);
  });

  it('lends it to one jump at a time: a second jump meanwhile makes its own, dropped at its end', () => {
    const keep = keepOf();
    const a = stage('a');
    keep.give(a);
    expect(keep.take()).toBe(a);
    expect(keep.take()).toBe(null);
    const b = stage('b');
    keep.give(b);
    expect(b).toMatchObject({ parked: 0, dropped: 1 });
    keep.give(a);
    expect(a).toMatchObject({ parked: 2, dropped: 0 });
    expect(keep.take()).toBe(a);
  });

  it('drops it for good after a jump that failed', () => {
    const keep = keepOf();
    const a = stage('a');
    keep.give(a);
    keep.take();
    keep.give(a, false);
    expect(a).toMatchObject({ parked: 1, dropped: 1 });
    expect(keep.has()).toBe(false);
    expect(keep.take()).toBe(null);
    // (and the next jump's own takes its place)
    const b = stage('b');
    keep.give(b);
    expect(keep.take()).toBe(b);
  });

  it('drops one whose context the browser took, at the give or at the next take', () => {
    const keep = keepOf();
    const a = stage('a');
    a.lost = true;
    keep.give(a);
    expect(a).toMatchObject({ parked: 0, dropped: 1 });
    expect(keep.has()).toBe(false);

    const b = stage('b');
    keep.give(b);
    b.lost = true; // (while it waited, off the page)
    expect(keep.take()).toBe(null);
    expect(b.dropped).toBe(1);
    expect(keep.has()).toBe(false);
  });

  it('never drops one twice, nor parks what it dropped', () => {
    const keep = keepOf();
    const a = stage('a');
    keep.give(a);
    keep.take();
    keep.give(a, false);
    keep.give(a, false);
    keep.give(a);
    expect(a).toMatchObject({ parked: 1, dropped: 1 });
    expect(keep.has()).toBe(false);
  });

  it('takes nothing for a give of nothing', () => {
    const keep = keepOf();
    expect(() => keep.give(null)).not.toThrow();
    expect(keep.has()).toBe(false);
  });
});
