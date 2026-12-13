import { describe, expect, it } from 'vitest';
import { QUIZ, grade, rank } from './quiz';

describe('the quiz', () => {
  it('asks each question once, with three or four answers and the right one among them', () => {
    expect(QUIZ.length).toBeGreaterThanOrEqual(6);
    expect(new Set(QUIZ.map((q) => q.id)).size).toBe(QUIZ.length);
    for (const q of QUIZ) {
      expect(q.options.length, q.id).toBeGreaterThanOrEqual(3);
      expect(q.options.length, q.id).toBeLessThanOrEqual(4);
      expect(new Set(q.options).size, q.id).toBe(q.options.length);
      expect(q.options, q.id).toContain(q.answer);
      expect(q.why.length, q.id).toBeGreaterThan(20);
    }
  });

  it('counts the right answers, and none for a question left alone', () => {
    const right = Object.fromEntries(QUIZ.map((q) => [q.id, q.answer]));
    expect(grade(right)).toBe(QUIZ.length);
    expect(grade({})).toBe(0);
    const wrong = { ...right, [QUIZ[0].id]: QUIZ[0].options.find((o) => o !== QUIZ[0].answer) };
    expect(grade(wrong)).toBe(QUIZ.length - 1);
  });

  it('says how it went, from none right to every one', () => {
    const n = QUIZ.length;
    expect(rank(n, n)).toMatch(/every one/i);
    expect(rank(0, n)).not.toBe(rank(n, n));
    expect(rank(Math.ceil(n / 2), n)).not.toBe(rank(0, n));
    for (let k = 0; k <= n; k++) expect(rank(k, n).length).toBeGreaterThan(10);
  });
});
