import { describe, expect, it } from 'vitest';
import { DIVINATION, SHAPES, choicesOf, choose, newReading, readingBot } from './divination';

describe('Divination: the tea leaves', () => {
  it('pours the same cup for the same seed, three different shapes in it', () => {
    const a = newReading(7);
    expect(newReading(7)).toEqual(a);
    expect(new Set(a.cup).size).toBe(3);
    expect(newReading(8).cup).not.toEqual(a.cup);
  });

  it('offers three shapes for each clump, the true one among them, numbered', () => {
    const r = newReading(3);
    const c = choicesOf(r);
    expect(c.map((x) => x.n)).toEqual([1, 2, 3]);
    expect(c.map((x) => x.id)).toContain(r.cup[0]);
    expect(new Set(c.map((x) => x.id)).size).toBe(3);
    for (const x of c) expect(x.text).toBe(SHAPES[x.id].name);
  });

  it('passes with two of three read right, and pays ten points only at the end', () => {
    let r = newReading(11);
    let points = 0;
    // (the first right, the second wrong, the third right)
    for (const right of [true, false, true]) {
      const good = readingBot(r);
      const n = right ? good : (good % 3) + 1;
      const out = choose(r, n);
      expect(out.right).toBe(right);
      points += out.points;
      if (!out.reading.done) expect(out.points).toBe(0);
      r = out.reading;
    }
    expect(r.done).toBe(true);
    expect(r.right).toBe(2);
    expect(points).toBe(DIVINATION.points);
    expect(choicesOf(r)).toBeNull();
  });

  it('pays nothing for one right of three, and always finds the doom in it', () => {
    let r = newReading(5);
    let last = null;
    for (let i = 0; i < 3; i++) {
      const good = readingBot(r);
      last = choose(r, i === 0 ? good : (good % 3) + 1);
      r = last.reading;
    }
    expect(r.right).toBe(1);
    expect(last.points).toBe(0);
    expect(last.says).toMatch(/Inner Eye/);
    for (const s of Object.values(SHAPES)) expect(s.doom).not.toMatch(/['"]/);
  });

  it('is won by its bot', () => {
    let r = newReading(21);
    let points = 0;
    while (!r.done) {
      const out = choose(r, readingBot(r));
      points += out.points;
      r = out.reading;
    }
    expect(r.right).toBe(3);
    expect(points).toBe(DIVINATION.points);
  });
});
