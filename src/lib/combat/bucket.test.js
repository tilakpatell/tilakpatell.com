import { describe, it, expect } from 'vitest';
import { BUCKET, createBucket } from './bucket.js';

describe('a pack’s fire, bucketed', () => {
  it('counts the first hit in full, and the others in its window not at all', () => {
    const b = createBucket();
    expect(b.take(8, 10)).toBe(8);
    expect(b.take(8, 10.05)).toBe(0);
    expect(b.take(8, 10 + BUCKET.window - 0.01)).toBe(0);
  });
  it('adds only what a bigger hit is bigger by: a missile on a laser costs a missile', () => {
    const b = createBucket();
    expect(b.take(8, 1)).toBe(8);
    expect(b.take(20, 1.1)).toBe(12);
    expect(b.take(14, 1.2)).toBe(0);
  });
  it('opens a new window once the last has shut, measured from its first hit', () => {
    const b = createBucket({ window: 0.5 });
    expect(b.take(5, 0)).toBe(5);
    expect(b.take(5, 0.4)).toBe(0);
    expect(b.take(5, 0.5)).toBe(5); // (not held open by the hit at 0.4)
    expect(b.take(5, 0.7)).toBe(0);
  });
  it('counts nothing for no damage, and starts afresh on reset or a clock put back', () => {
    const b = createBucket();
    expect(b.take(0, 3)).toBe(0);
    expect(b.take(6, 3)).toBe(6);
    b.reset();
    expect(b.take(6, 3.01)).toBe(6);
    expect(b.take(6, 1)).toBe(6);
  });
});
