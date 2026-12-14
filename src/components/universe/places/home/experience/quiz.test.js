import { describe, expect, it } from 'vitest';
import { roles } from '../../../../../data/roles';
import { QUIZ_START, pickAnswer, questionsOf } from './quiz';

const oldest = [...roles].reverse();
const qs = questionsOf(roles);

describe('the hall of roles’ three questions', () => {
  it('asks three, each with four answers and one of them right, all from the roles’ data', () => {
    expect(qs).toHaveLength(3);
    for (const q of qs) {
      expect(q.options).toHaveLength(4);
      expect(new Set(q.options).size).toBe(4);
      expect(q.answer).toBeGreaterThanOrEqual(0);
      expect(q.answer).toBeLessThan(4);
      expect(q.ask.length).toBeGreaterThan(10);
      expect(q.where.length).toBeGreaterThan(5);
    }
  });

  it('asks which came first, the oldest role’s company the answer', () => {
    expect(qs[0].options[qs[0].answer]).toBe(oldest[0].company);
    for (const o of qs[0].options) expect(roles.some((r) => r.company === o)).toBe(true);
  });

  it('asks whose work a plaque’s summary is, and never names the answer in the asking', () => {
    const r = roles.find((x) => x.company === qs[1].options[qs[1].answer]);
    expect(qs[1].ask).toContain(r.summary);
    expect(qs[1].ask).not.toContain(r.short);
    expect(qs[1].ask).not.toContain(r.company);
  });

  it('asks which tool was used at a role, the answer in its stack and no other answer in it', () => {
    const r = roles.find((x) => qs[2].ask.includes(x.company));
    expect(r).toBeTruthy();
    expect(r.company).not.toBe(qs[1].options[qs[1].answer]);
    qs[2].options.forEach((o, i) => expect(r.stack.includes(o)).toBe(i === qs[2].answer));
    for (const o of qs[2].options) expect(roles.some((x) => x.stack.includes(o))).toBe(true);
  });

  it('does not always put the right answer in the same place', () => {
    expect(new Set(qs.map((q) => q.answer)).size).toBeGreaterThan(1);
  });

  it('goes on at a right answer, crosses out a wrong one, and is whole at the third', () => {
    let s = QUIZ_START;
    const wrong = (q) => (q.answer + 1) % 4;
    s = pickAnswer(s, qs, wrong(qs[0]));
    expect(s).toMatchObject({ at: 0, done: false, last: 'wrong' });
    expect(s.out).toEqual([wrong(qs[0])]);
    // (a crossed-out answer pressed again does nothing)
    expect(pickAnswer(s, qs, wrong(qs[0]))).toBe(s);
    s = pickAnswer(s, qs, qs[0].answer);
    expect(s).toMatchObject({ at: 1, out: [], last: 'right', done: false });
    s = pickAnswer(s, qs, qs[1].answer);
    s = pickAnswer(s, qs, qs[2].answer);
    expect(s).toMatchObject({ at: 3, done: true });
    expect(pickAnswer(s, qs, 0)).toBe(s);
  });

  it('copes with fewer roles than answers', () => {
    expect(questionsOf(roles.slice(0, 2))).toEqual([]);
  });
});
