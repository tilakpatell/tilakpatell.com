import { describe, expect, it } from 'vitest';
import { createLines, crewRules, fill } from './lines';

const line = (text) => [['comms', text]];
const RULES = [
  { concept: 'again', say: line('You again.') },
  { concept: 'again', who: 'kor', say: line('Kor remembers.') },
  { concept: 'again', who: 'kor', when: { met: [3, 99], lastHow: 'youFled' }, say: line('Third time, and you ran last time.') },
  { concept: 'again', when: { grudge: [1, 5] }, say: line('You owe me.') },
  { concept: 'seen', who: 'kor', when: { hull: [0, 0.3] }, say: line('You are leaking.') },
];

describe('the lines: facts in, the most specific line out', () => {
  it('picks the rule with the most criteria that all pass', () => {
    const l = createLines(RULES);
    expect(l.ask({ concept: 'again', who: 'kor', met: 3, lastHow: 'youFled' }).say).toEqual(line('Third time, and you ran last time.'));
    expect(l.ask({ concept: 'again', who: 'kor', met: 2, lastHow: 'youFled' }).say).toEqual(line('Kor remembers.'));
    expect(l.ask({ concept: 'again', who: 'tav' }).say).toEqual(line('You again.'));
    expect(l.ask({ concept: 'again', who: 'tav', grudge: 2 }).say).toEqual(line('You owe me.'));
    expect(l.ask({ concept: 'nothing' })).toBe(null);
    expect(l.ask(null)).toBe(null);
  });

  it('fails a criterion on a fact the query lacks', () => {
    const l = createLines(RULES);
    expect(l.ask({ concept: 'seen', who: 'kor' })).toBe(null);
    expect(l.ask({ concept: 'seen', who: 'kor', hull: 0.2 }).say).toEqual(line('You are leaking.'));
    expect(l.ask({ concept: 'seen', who: 'kor', hull: 'low' })).toBe(null);
  });

  it('breaks a tie by the caller’s random, the same random the same line', () => {
    const l = createLines([{ concept: 'hit', say: line('a') }, { concept: 'hit', say: line('b') }]);
    expect(l.ask({ concept: 'hit' }, { rand: () => 0 }).say).toEqual(line('a'));
    expect(l.ask({ concept: 'hit' }, { rand: () => 0.99 }).say).toEqual(line('b'));
  });

  it('respects once and wait, and writes back what a line sets', () => {
    const l = createLines([
      { id: 'first', concept: 'greet', once: true, when: { place: 'gate' }, say: line('First time here?'), set: { greeted: 1 } },
      { id: 'later', concept: 'greet', wait: 30, say: line('Hello.') },
      { concept: 'greet', when: { greeted: 1, place: 'gate' }, say: line('Back again.') },
    ]);
    const memory = {};
    expect(l.ask({ concept: 'greet', place: 'gate' }, { memory, now: 0 }).say).toEqual(line('First time here?'));
    expect(memory.facts.greeted).toBe(1);
    expect(l.ask({ concept: 'greet', place: 'gate' }, { memory, now: 1 }).say).toEqual(line('Back again.'));
    expect(l.ask({ concept: 'greet' }, { memory, now: 2 }).say).toEqual(line('Hello.'));
    expect(l.ask({ concept: 'greet' }, { memory, now: 10 })).toBe(null);
    expect(l.ask({ concept: 'greet' }, { memory, now: 40 }).say).toEqual(line('Hello.'));
  });

  it('hands a concept on, and drops the answer when the answerer is gone', () => {
    const l = createLines([
      { concept: 'status', who: 'lead', say: line('Status?'), then: { concept: 'report', who: 'wing' } },
      { concept: 'report', who: 'wing', say: line('I’m hit!') },
    ]);
    const first = l.ask({ concept: 'status', who: 'lead' });
    expect(l.answer(first, { present: ['lead', 'wing'] }).say).toEqual(line('I’m hit!'));
    expect(l.answer(first, { present: ['lead'] })).toBe(null);
    expect(l.answer(null, { present: ['wing'] })).toBe(null);
  });

  it('reads a crew’s npc table as rules, an informant’s topic beating its any', () => {
    const crew = { npc: { vee: { hello: line('Hi.'), tip: { pirates: line('Pirates.'), any: line('Nothing much.') } } } };
    const l = createLines(crewRules(crew));
    expect(l.ask({ concept: 'hello', who: 'vee' }).say).toEqual(line('Hi.'));
    expect(l.ask({ concept: 'tip', who: 'vee', topic: 'pirates' }).say).toEqual(line('Pirates.'));
    expect(l.ask({ concept: 'tip', who: 'vee', topic: 'law' }).say).toEqual(line('Nothing much.'));
    expect(l.ask({ concept: 'tip', who: 'vee' }).say).toEqual(line('Nothing much.'));
    expect(crewRules(null)).toEqual([]);
  });

  it('fills a line’s slots and leaves an unknown one as written', () => {
    expect(fill('{name} of the {place}', { name: 'Vaeliren', place: 'Rime' })).toBe('Vaeliren of the Rime');
    expect(fill('{name} and {who}', { name: 'Kor' })).toBe('Kor and {who}');
  });

  it('touches only the asked concept’s bucket, so a bark stays cheap', () => {
    const many = Array.from({ length: 5000 }, (_, i) => ({ concept: `c${i % 500}`, who: `w${i % 50}`, say: line(String(i)) }));
    const l = createLines(many);
    const t0 = performance.now();
    for (let i = 0; i < 2000; i++) l.ask({ concept: `c${i % 500}`, who: `w${i % 50}` });
    expect(performance.now() - t0).toBeLessThan(200);
  });
});
