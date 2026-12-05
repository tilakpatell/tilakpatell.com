import { describe, expect, it } from 'vitest';
import { RINGS, blow, heightAt, newRings, ringOf, through, widthAt } from './smokeRules';

describe('smoke rings', () => {
  it('makes a long puff a big slow ring and a quick one small and quick', () => {
    const tap = ringOf(1, 0, 0.05);
    const long = ringOf(2, 0, 5);
    expect(tap.size).toBe(0);
    expect(long.size).toBe(1);
    expect(long.speed).toBeLessThan(tap.speed);
    expect(long.w0).toBeGreaterThan(tap.w0);
    // (each fades before it would leave the top of the box)
    for (const r of [tap, long]) expect(heightAt(r, r.at + r.life)).toBeLessThanOrEqual(1);
  });

  it('rises and widens as it goes, and is nowhere before it is blown', () => {
    const r = ringOf(1, 2, 0.6);
    expect(heightAt(r, 2)).toBe(0);
    expect(heightAt(r, 1)).toBe(0);
    expect(heightAt(r, 3)).toBeCloseTo(r.speed);
    expect(widthAt(r, 4)).toBeGreaterThan(widthAt(r, 3));
  });

  it('sends a small quick ring through a big slow one blown before it', () => {
    const big = ringOf(1, 0, 2);
    const small = ringOf(2, 1, 0);
    const t = through(big, small);
    expect(t).not.toBeNull();
    // (they meet: the same height at that moment, the small one inside the big)
    expect(heightAt(small, t)).toBeCloseTo(heightAt(big, t));
    expect(widthAt(small, t)).toBeLessThan(widthAt(big, t) * RINGS.hole);
  });

  it('sends nothing through a ring it never catches, or one gone before it does, or one it is too big for', () => {
    const big = ringOf(1, 0, 2);
    // (a big one after a big one is as slow: it never catches it)
    expect(through(big, ringOf(2, 0.5, 2))).toBeNull();
    // (a ring blown before is never the one through)
    expect(through(ringOf(2, 1, 0), big)).toBeNull();
    // (too late: the big one has faded before the small one reaches it)
    expect(through(big, ringOf(3, big.life - 0.1, 0))).toBeNull();
    // (a middling ring catches a big one but is as wide as its hole by then)
    const mid = ringOf(4, 0.2, 0.75);
    const t = through(big, mid);
    if (t !== null) expect(widthAt(mid, t)).toBeLessThan(widthAt(big, t) * RINGS.hole);
  });

  it('counts each ring through another once, the moment it goes through, and lets the faded go', () => {
    let s = newRings();
    s = blow(s, ringOf(1, 0, 2));
    expect(s.threads).toEqual([]);
    s = blow(s, ringOf(2, 1, 0));
    expect(s.threads).toHaveLength(1);
    expect(s.threads[0]).toMatchObject({ a: 1, b: 2 });
    expect(s.threads[0].t).toBeGreaterThan(1);
    expect(s.threads[0].y).toBeGreaterThan(0);
    expect(s.through).toBe(1);
    // (long after, the first two have faded: a third goes through neither)
    s = blow(s, ringOf(3, 30, 0));
    expect(s.rings.map((r) => r.id)).toEqual([3]);
    expect(s.threads).toEqual([]);
    expect(s.through).toBe(1);
    expect(s.blown).toBe(3);
  });

  it('keeps no more rings up than the box can show', () => {
    let s = newRings();
    for (let i = 0; i < 40; i++) s = blow(s, ringOf(i, i * 0.01, 2));
    expect(s.rings.length).toBeLessThanOrEqual(RINGS.most);
  });
});
