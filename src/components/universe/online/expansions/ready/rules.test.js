import { describe, expect, it } from 'vitest';
import * as rules from './rules';
import { ASK_MS, GRACE_MS, RESULT_MS, outcome, read, result } from './rules';
import { partyOf, seat, table } from '../fixtures/world';

const IDS = ['ann', 'bob', 'cat'];
const party = partyOf('ann', IDS);
const three = () => {
  const seats = IDS.map((id) => seat(rules, { id, party, peers: IDS.filter((x) => x !== id) }));
  return { seats, ann: seats[0], bob: seats[1], cat: seats[2], t: table(seats) };
};

describe('reading a ready check’s words', () => {
  it('takes an ask, an answer and a result', () => {
    expect(read({ t: 'ask', p: 'party1', n: 7, k: 'ready' })).toEqual({ t: 'ask', p: 'party1', n: 7, k: 'ready', w: null });
    expect(read({ t: 'ask', p: 'party1', n: 7, k: 'vote', w: ['/galaxy', '/hogwarts'] })).toMatchObject({ k: 'vote', w: ['/galaxy', '/hogwarts'] });
    expect(read({ t: 'ans', n: 7, a: 1 })).toEqual({ t: 'ans', n: 7, a: 1 });
    expect(read({ t: 'res', n: 7, r: [2, 3] })).toEqual({ t: 'res', n: 7, r: [2, 3] });
  });

  it('turns junk away', () => {
    for (const junk of [null, [], 'ask', { t: 'ask', p: 'party1', n: 0, k: 'ready' }, { t: 'ask', n: 7, k: 'ready' }, { t: 'ask', p: 'party1', n: 7, k: 'vote', w: ['/galaxy'] }, { t: 'ask', p: 'party1', n: 7, k: 'vote', w: ['/galaxy', '/nowhere'] }, { t: 'ask', p: 'party1', n: 7, k: 'dance' }, { t: 'ans', n: 7, a: 9 }, { t: 'ans', n: 7, a: -1 }, { t: 'ans', n: 1.5, a: 1 }, { t: 'res', n: 7, r: [1] }, { t: 'res', n: 7, r: [1, 'x'] }, { t: 'other', n: 7 }]) expect(read(junk)).toBeNull();
  });
});

describe('a ready check', () => {
  it('is the leader’s to ask, and only with someone to ask', () => {
    const { bob } = three();
    expect(bob.act('ask', 'ready')).toBe(false);
    const alone = seat(rules, { id: 'ann', party: partyOf('ann', IDS, ['ann']) });
    expect(alone.act('ask', 'ready')).toBe(false);
    const none = seat(rules, { id: 'ann' });
    expect(none.act('ask', 'ready')).toBe(false);
  });

  it('reaches the party, is answered once each, and closes when all have', () => {
    const { ann, bob, cat, t } = three();
    expect(ann.act('ask', 'ready')).toBe(true);
    t.deliver();
    expect(bob.view().call).toMatchObject({ text: 'ANN asks: ready?' });
    expect(bob.view().call.acts.map((a) => a.label)).toEqual(['Ready', 'Not yet']);
    expect(ann.view().call).toBeNull(); // (asking is being ready)
    expect(bob.act('answer', 1)).toBe(true);
    expect(bob.act('answer', 0)).toBe(false);
    expect(cat.act('answer', 1)).toBe(true);
    t.deliver();
    t.pass(1000);
    for (const s of [ann, bob, cat]) {
      expect(s.state.ask).toBeNull();
      expect(s.view().call.text).toBe('Everyone’s ready');
    }
  });

  it('says how many were, when time runs out on someone', () => {
    const { ann, bob, cat, t } = three();
    ann.act('ask', 'ready');
    t.deliver();
    bob.act('answer', 0);
    t.deliver();
    t.pass(ASK_MS - 1000);
    expect(ann.state.ask).not.toBeNull();
    t.pass(1000);
    expect(cat.view().call.text).toBe('1 of 3 ready');
    expect(cat.view().chip).toBeNull();
  });

  it('takes an ask only from the leader of your party', () => {
    const { bob } = three();
    expect(bob.hear({ t: 'ask', p: 'party1', n: 5, k: 'ready' }, 'cat')).toBe(false);
    expect(bob.hear({ t: 'ask', p: 'another', n: 5, k: 'ready' }, 'ann')).toBe(false);
    expect(bob.hear({ t: 'ask', p: 'party1', n: 5, k: 'ready' }, 'ann')).toBe(true);
  });

  it('takes a result only from whoever asked, for this ask', () => {
    const { bob } = three();
    bob.hear({ t: 'ask', p: 'party1', n: 5, k: 'ready' }, 'ann');
    expect(bob.hear({ t: 'res', n: 5, r: [3, 3] }, 'cat')).toBe(false);
    expect(bob.hear({ t: 'res', n: 6, r: [3, 3] }, 'ann')).toBe(false);
    expect(bob.hear({ t: 'res', n: 5, r: [1, 2, 3] }, 'ann')).toBe(false); // (a vote’s shape)
    expect(bob.hear({ t: 'res', n: 5, r: [3, 3] }, 'ann')).toBe(true);
  });

  it('counts a pilot’s answer once, and none for another ask', () => {
    const { ann } = three();
    ann.act('ask', 'ready');
    const n = ann.state.ask.n;
    expect(ann.hear({ t: 'ans', n, a: 1 }, 'bob')).toBe(true);
    expect(ann.hear({ t: 'ans', n, a: 0 }, 'bob')).toBe(false);
    expect(ann.hear({ t: 'ans', n: n + 1, a: 1 }, 'cat')).toBe(false);
    expect(ann.state.ask.answers).toEqual({ ann: 1, bob: 1 });
  });

  it('is worked out by a mate when the leader never says', () => {
    const { bob } = three();
    bob.hear({ t: 'ask', p: 'party1', n: 5, k: 'ready' }, 'ann');
    bob.act('answer', 1);
    bob.pass(ASK_MS + GRACE_MS - 1);
    expect(bob.state.ask).not.toBeNull();
    bob.pass(1);
    expect(bob.view().call.text).toBe('2 of 3 ready');
  });

  it('is over for one who leaves the party', () => {
    const { bob } = three();
    bob.hear({ t: 'ask', p: 'party1', n: 5, k: 'ready' }, 'ann');
    bob.party = null;
    bob.event({ type: 'self' });
    expect(bob.state.ask).toBeNull();
  });

  it('lets its result go when it’s seen, or after a while', () => {
    const { ann, bob, t } = three();
    ann.act('ask', 'ready');
    t.deliver();
    t.pass(ASK_MS);
    expect(bob.view().call).not.toBeNull();
    bob.act('dismiss');
    expect(bob.view().call).toBeNull();
    expect(ann.view().call).not.toBeNull();
    t.pass(RESULT_MS);
    expect(ann.state.last).toBeNull();
  });
});

describe('a vote', () => {
  const PLACES = ['/galaxy', '/hogwarts', '/earth'];

  it('needs two to four places the site has', () => {
    const { ann } = three();
    expect(ann.act('ask', 'vote', ['/galaxy'])).toBe(false);
    expect(ann.act('ask', 'vote', ['/galaxy', '/nowhere'])).toBe(false);
    expect(ann.act('ask', 'vote', PLACES)).toBe(true);
  });

  it('offers each place, and the most votes win', () => {
    const { ann, bob, cat, t } = three();
    ann.act('ask', 'vote', PLACES);
    t.deliver();
    expect(bob.view().call.acts.map((a) => a.label)).toEqual(['a galaxy far, far away', 'Hogwarts', 'Earth']);
    expect(ann.view().call).not.toBeNull(); // (the leader votes too)
    ann.act('answer', 1);
    bob.act('answer', 1);
    cat.act('answer', 2);
    t.deliver();
    t.pass(1000);
    const call = cat.view().call;
    expect(call.text).toBe('The party chose Hogwarts');
    expect(call.acts[0]).toMatchObject({ label: 'Go', go: '/hogwarts' });
  });

  it('gives a tie to the earlier place, and no Go to someone already there', () => {
    expect(result({ k: 'vote', w: PLACES, answers: { a: 2, b: 0 } }, 2)).toEqual([0, 1, 2]);
    const there = seat(rules, { id: 'bob', where: '/galaxy', party, peers: ['ann'] });
    there.hear({ t: 'ask', p: 'party1', n: 5, k: 'vote', w: PLACES }, 'ann');
    there.hear({ t: 'res', n: 5, r: [0, 1, 2] }, 'ann');
    expect(there.view().call.acts.map((a) => a.label)).toEqual(['OK']);
  });

  it('chooses nothing when no one voted, and no place past its list', () => {
    expect(outcome({ k: 'vote', w: PLACES, r: [0, 0, 0] })).toEqual({ text: 'No one voted', where: null });
    const { bob } = three();
    bob.hear({ t: 'ask', p: 'party1', n: 5, k: 'vote', w: PLACES }, 'ann');
    expect(bob.hear({ t: 'ans', n: 5, a: 3 }, 'cat')).toBe(false);
    expect(bob.hear({ t: 'res', n: 5, r: [3, 1, 1] }, 'ann')).toBe(false);
  });
});

describe('what the panel reads', () => {
  it('says what’s needed to ask', () => {
    expect(seat(rules, { id: 'ann' }).view().need).toBe('Start a party to play');
    expect(seat(rules, { id: 'bob', party }).view().need).toBe('Only the leader asks');
    expect(seat(rules, { id: 'ann', party: partyOf('ann', IDS, ['ann']) }).view().need).toBe('No one else in your party is online');
    expect(seat(rules, { id: 'ann', party }).view().need).toBeNull();
  });

  it('says how it stands while it’s open', () => {
    const { ann, bob, t } = three();
    ann.act('ask', 'ready');
    t.deliver();
    bob.act('answer', 0);
    t.deliver();
    expect(ann.view()).toMatchObject({ active: true, chip: 'Ready check', ask: { k: 'ready', answered: 2, asked: 3, mine: 1, yours: true } });
    expect(bob.view().ask).toMatchObject({ mine: 0, yours: false });
  });
});
