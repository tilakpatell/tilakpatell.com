import { describe, expect, it } from 'vitest';
import { createLedger } from './ledger';
import { ENDINGS, call, encounterOf, end, offer, stopCall } from './encounter';

const ledger = () => {
  let t = 100;
  return createLedger({ storage: null, universe: 'u', now: () => (t += 1) });
};

describe('why someone is here', () => {
  it('offers someone with cause first, then a patrol of the people who live here', () => {
    const l = ledger();
    const patrol = offer(l, { place: 'R:1,1', peoples: ['rime'], rand: () => 0, now: 0 });
    expect(patrol.why).toBe('patrol');
    expect(patrol.who).toHaveLength(2);
    for (const id of patrol.who) expect(patrol.cast[id].people).toBe('rime');
    l.notice('kor', { people: 'warden' }, { type: 'fled' });
    l.update('kor', { due: { why: 'revenge', t: 5 }, home: 'R:9,9' });
    const back = offer(l, { place: 'R:1,1', peoples: ['rime'] });
    expect(back).toMatchObject({ who: ['kor'], why: 'revenge', from: 'R:9,9', knows: 'R:1,1' });
    // one who could not reach you does not come
    expect(offer(l, { place: 'R:1,1', peoples: ['rime'], reach: () => false, rand: () => 0 }).why).toBe('patrol');
    expect(offer(ledger(), { place: 'x', peoples: [] })).toBe(null);
  });

  it('gives every pilot at the same place and hour the same patrol (determinism)', () => {
    const a = offer(ledger(), { place: 'R:1,1', peoples: ['ashkin', 'chorus'], rand: () => 0.7, now: 7200000 });
    const b = offer(ledger(), { place: 'R:1,1', peoples: ['ashkin', 'chorus'], rand: () => 0.7, now: 7200001 });
    expect(a).toEqual(b);
  });

  it('writes every ending to the ledger, and only the people who were there', () => {
    for (const ending of ENDINGS) {
      const l = ledger();
      l.notice('bystander', { people: 'lumen' }, { type: 'met' });
      const before = l.get('bystander');
      const e = encounterOf({ who: ['a', 'b'], cast: { a: { seed: 1, people: 'rime', role: 'ace' } }, why: 'hunt', from: 'gate', to: 'R:2,2' });
      const written = end(l, e, { a: ending }, { place: 'R:0,0', how: 'tail', by: 'blast' });
      expect(written).toHaveLength(2);
      expect(l.get('a').events.length).toBeGreaterThan(0);
      expect(l.get('b').events.at(-1).type).toBe('drawn');
      expect(l.get('a').people).toBe('rime');
      expect(l.get('bystander')).toEqual(before);
    }
  });

  it('says what each ending means', () => {
    const run = (ending, detail = {}) => {
      const l = ledger();
      end(l, encounterOf({ who: ['a'], why: 'patrol', from: 'x', to: 'y' }), { a: ending }, detail);
      return l.get('a');
    };
    expect(run('downed', { clean: true }).status).toBe('dead');
    expect(run('downed', { clean: true }).events[0].data.clean).toBe(true);
    expect(run('fled', { left: 0.4 })).toMatchObject({ status: 'gone', power: 0.4, due: { why: 'revenge' } });
    expect(run('youFled').due.why).toBe('hunt');
    expect(run('youDowned')).toMatchObject({ power: 2, due: null, tally: { downedYou: 1 } });
    expect(run('drawn').status).toBe('alive');
  });

  it('lets one caller call at a time, and stops a call whose caller is shot down', () => {
    const e = encounterOf({ who: ['c', 'f'], cast: { c: { role: 'caller' }, f: { role: 'fodder' } }, why: 'patrol', from: 'x', to: 'x' });
    expect(call(e, 'f')).toBe(e);
    const calling = call(e, 'c');
    expect(calling.calling).toBe('c');
    expect(call(calling, 'c')).toBe(calling);
    expect(stopCall(calling, 'c').calling).toBe(null);
    expect(stopCall(calling, 'f')).toBe(calling);
  });

  it('refuses an encounter that is not one', () => {
    expect(encounterOf({ who: [], why: 'patrol' })).toBe(null);
    expect(encounterOf({ who: ['a'], why: 'party' })).toBe(null);
    expect(encounterOf({ who: ['a'], why: 'patrol' }).from).toBe('edge');
    expect(end(ledger(), null)).toEqual([]);
  });
});
