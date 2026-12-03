import { describe, expect, it } from 'vitest';
import * as rules from './rules';
import { BEACON_MS, COUNTDOWN, DURATION, GRACE_MS, RESULT_MS, SIZES, countOf, read } from './rules';
import { isPlace } from '../places';
import { partyOf, seat, table } from '../fixtures/world';

const IDS = ['ann', 'bob', 'cat'];
const party = partyOf('ann', IDS);
const START = '/contact'; // (where everyone begins: never one of the hunt's, since no one starts on a place)

// three in a party, each knowing where the others are; go(id, where) moves one, as their hello would say
function three(opts = {}) {
  const seats = IDS.map((id) => seat(rules, { id, where: START, party, peers: IDS.filter((x) => x !== id).map((x) => ({ id: x, name: x.toUpperCase(), where: START, mate: true, ally: false })), ...opts }));
  const t = table(seats, opts);
  const go = (id, where) => {
    for (const s of seats) {
      if (s.id === id) {
        s.where = where;
        s.event({ type: 'self' });
      } else {
        s.peers.find((p) => p.id === id).where = where;
        s.event({ type: 'peer', id });
      }
    }
    t.deliver();
  };
  return { seats, ann: seats[0], bob: seats[1], cat: seats[2], t, go };
}
// a hunt of `size`, started and on
function running(size = 3, opts) {
  const r = three(opts);
  r.ann.act('start', size);
  r.t.deliver();
  r.t.pass(COUNTDOWN);
  return { ...r, w: r.ann.state.hunt.w };
}

describe('reading a hunt’s words', () => {
  const w = ['/galaxy', '/hogwarts', '/earth'];
  it('takes a start, a beacon and an end', () => {
    expect(read({ t: 'go', p: 'party1', n: 9, w, s: 5 })).toEqual({ t: 'go', p: 'party1', n: 9, w, s: 5 });
    expect(read({ t: 'st', p: 'party1', n: 9, w, a: 12, f: { ann: 3, bob: 0 } })).toEqual({ t: 'st', p: 'party1', n: 9, w, a: 12, f: { ann: 3, bob: 0 } });
    expect(read({ t: 'end', p: 'party1', n: 9, r: [['ann', 3], ['bob', 1]] })).toEqual({ t: 'end', p: 'party1', n: 9, r: [['ann', 3], ['bob', 1]], x: false });
    expect(read({ t: 'end', p: 'party1', n: 9, r: [], x: 1 }).x).toBe(true);
  });

  it('turns junk away', () => {
    const bad = [
      null,
      { t: 'go', p: 'party1', n: 9, w: ['/galaxy', '/hogwarts'], s: 5 }, // (too few)
      { t: 'go', p: 'party1', n: 9, w: ['/galaxy', '/hogwarts', '/nowhere'], s: 5 },
      { t: 'go', p: 'party1', n: 9, w, s: 500 },
      { t: 'go', n: 9, w, s: 5 },
      { t: 'go', p: 'party1', n: -1, w, s: 5 },
      { t: 'st', p: 'party1', n: 9, w, a: 12, f: { ann: 8 } }, // (a bit past the list)
      { t: 'st', p: 'party1', n: 9, w, a: 12, f: { 'not an id': 1 } },
      { t: 'st', p: 'party1', n: 9, w, a: 12, f: [1] },
      { t: 'st', p: 'party1', n: 9, w, a: 1e9, f: {} },
      { t: 'st', p: 'party1', n: 9, w, a: 1, f: Object.fromEntries(Array.from({ length: 9 }, (_, i) => [`p${i}`, 1])) },
      { t: 'end', p: 'party1', n: 9, r: [['ann']] },
      { t: 'end', p: 'party1', n: 9, r: [['ann', 99]] },
      { t: 'end', p: 'party1', n: 9, r: 'ann' },
      { t: 'what', p: 'party1', n: 9 },
    ];
    for (const junk of bad) expect(read(junk)).toBeNull();
  });
});

describe('starting a hunt', () => {
  it('is the leader’s, of a size there is, with someone to race', () => {
    const { ann, bob } = three();
    expect(bob.act('start', 3)).toBe(false);
    expect(ann.act('start', 4)).toBe(false);
    expect(seat(rules, { id: 'ann', party: partyOf('ann', IDS, ['ann']) }).act('start', 3)).toBe(false);
    expect(ann.act('start', 3)).toBe(true);
    expect(ann.act('start', 5)).toBe(false); // (one at a time)
  });

  it.each(SIZES)('draws %i places the site has, none under anyone', (size) => {
    const { ann } = three();
    ann.act('start', size);
    const { w } = ann.state.hunt;
    expect(w).toHaveLength(size);
    expect(new Set(w).size).toBe(size);
    expect(w.every(isPlace)).toBe(true);
    expect(w).not.toContain(START);
  });

  it('reaches the party with a notice, and begins after the countdown', () => {
    const { ann, bob, t } = three();
    ann.act('start', 5);
    t.deliver();
    expect(bob.view().call).toMatchObject({ text: 'ANN started a scavenger hunt: 5 places' });
    expect(ann.view().call).toBeNull();
    expect(bob.view().chip).toBe('Hunt starting');
    bob.act('seen');
    expect(bob.view().call).toBeNull();
    t.pass(COUNTDOWN);
    expect(bob.view().chip).toBe('Hunt 0/5');
    expect(bob.feed).toContain('The hunt is on');
  });

  it('is believed only from the leader of your party', () => {
    const { bob } = three();
    const go = { t: 'go', p: 'party1', n: 9, w: ['/galaxy', '/hogwarts', '/earth'], s: 5 };
    expect(bob.hear(go, 'cat')).toBe(false);
    expect(bob.hear({ ...go, p: 'another' }, 'ann')).toBe(false);
    expect(bob.hear(go, 'ann')).toBe(true);
  });
});

describe('finding places', () => {
  it('marks a place when you’re there, and says so', () => {
    const { bob, go, w } = running();
    go('bob', w[1]);
    expect(bob.view().chip).toBe('Hunt 1/3');
    expect(bob.view().hunt.places.map((p) => p.found)).toEqual([false, true, false]);
    expect(bob.feed.at(-1)).toMatch(/^Found .+: 1 of 3$/);
  });

  it('reads a mate’s find from their hello, for everyone', () => {
    const { ann, cat, go, w } = running();
    go('bob', w[0]);
    for (const s of [ann, cat]) expect(s.view().hunt.board[0]).toMatchObject({ id: 'bob', count: 1 });
  });

  it('counts no place before the hunt is on, and none that isn’t in it', () => {
    const r = three();
    r.ann.act('start', 3);
    r.t.deliver();
    const [first] = r.ann.state.hunt.w;
    r.go('bob', first);
    expect(r.ann.view().hunt.board.every((b) => b.count === 0)).toBe(true);
    r.t.pass(COUNTDOWN); // (still there as it starts: found)
    expect(r.ann.view().hunt.board[0]).toMatchObject({ id: 'bob', count: 1 });
    r.go('cat', '/resume');
    expect(r.ann.state.hunt.found.cat).toBeUndefined();
  });

  it('never unsays a find when they move on', () => {
    const { ann, go, w } = running();
    go('bob', w[0]);
    go('bob', START);
    expect(countOf(ann.state.hunt.found.bob.bits)).toBe(1);
  });
});

describe('ending a hunt', () => {
  it('is won by the first to find every place, and the party reads one result', () => {
    const { seats, bob, go, w } = running();
    go('cat', w[0]);
    for (const place of w) go('bob', place);
    for (const s of seats) {
      expect(s.state.hunt).toBeNull();
      expect(s.view().last).toMatchObject({ winner: 'bob', total: 3 });
      expect(s.view().last.board.map((b) => [b.id, b.count])).toEqual([['bob', 3], ['cat', 1], ['ann', 0]]);
    }
    expect(bob.view().call.text).toBe('You won the hunt');
    expect(seats[0].view().call.text).toBe('BOB won the hunt');
  });

  it('at time goes to whoever found most, then whoever found their last soonest', () => {
    const { ann, t, go, w } = running(5);
    go('cat', w[0]);
    t.pass(1000);
    go('bob', w[1]);
    t.pass(DURATION);
    expect(ann.view().last.board.map((b) => b.id)).toEqual(['cat', 'bob', 'ann']);
    expect(ann.view().last.winner).toBe('cat');
  });

  it('has no winner when nothing was found, or when it’s stopped', () => {
    const quiet = running();
    quiet.t.pass(DURATION);
    expect(quiet.bob.view().call.text).toBe('The hunt ended with nothing found');
    const stopped = running();
    stopped.go('bob', stopped.w[0]);
    expect(stopped.bob.act('stop')).toBe(false);
    expect(stopped.ann.act('stop')).toBe(true);
    stopped.t.deliver();
    expect(stopped.bob.view().call.text).toBe('The hunt was stopped');
    expect(stopped.bob.view().last.winner).toBeNull();
  });

  it('takes an end only from the leader, for this hunt', () => {
    const { bob } = running();
    const n = bob.state.hunt.n;
    expect(bob.hear({ t: 'end', p: 'party1', n, r: [['cat', 3]] }, 'cat')).toBe(false);
    expect(bob.state.hunt).not.toBeNull();
    bob.hear({ t: 'end', p: 'party1', n: n + 1, r: [['cat', 3]] }, 'ann');
    expect(bob.state.hunt).not.toBeNull();
    expect(bob.hear({ t: 'end', p: 'party1', n, r: [['ann', 0]] }, 'ann')).toBe(true);
    expect(bob.state.hunt).toBeNull();
  });

  it('is worked out by a mate when the leader never says', () => {
    const { bob, go, w } = running(3, { lose: (from, to, item) => item.data.t === 'end' });
    go('bob', w[0]);
    bob.pass(DURATION + GRACE_MS);
    expect(bob.view().last).toMatchObject({ winner: 'bob' });
  });

  it('lets its result go once seen, or after a while', () => {
    const { ann, bob, t } = running();
    ann.act('stop');
    t.deliver();
    bob.act('seen');
    expect(bob.view().call).toBeNull();
    expect(bob.view().last).not.toBeNull();
    t.pass(RESULT_MS);
    expect(bob.state.last).toBeNull();
  });
});

describe('the leader’s beacon', () => {
  it('brings in a mate who came late, with the finds so far', () => {
    const { ann, t, go, w } = running();
    go('bob', w[2]);
    const late = seat(rules, { id: 'cat', where: START, party, peers: ['ann', 'bob'] });
    late.now = ann.now;
    t.pass(BEACON_MS);
    const st = { t: 'st', p: 'party1', n: ann.state.hunt.n, w, a: 5, f: { bob: 4 } };
    expect(late.hear(st, 'ann')).toBe(true);
    expect(late.view()).toMatchObject({ chip: 'Hunt 0/3' });
    expect(late.view().hunt.board[0]).toMatchObject({ id: 'bob', count: 1 });
    expect(late.state.hunt.start).toBe(late.now - 5000);
  });

  it('goes out every few seconds from whoever leads, and carries on under a new leader', () => {
    const { ann, bob, t } = running();
    ann.take();
    ann.pass(BEACON_MS);
    expect(ann.take().map((m) => m.data.t)).toEqual(['st']);
    bob.pass(BEACON_MS);
    expect(bob.take()).toEqual([]);
    bob.party = partyOf('bob', IDS);
    bob.pass(BEACON_MS);
    expect(bob.take().map((m) => m.data.t)).toEqual(['st']);
    t.deliver();
  });

  it('adds finds a relay lost, and never takes one away', () => {
    const { bob } = running();
    const { n, w } = bob.state.hunt;
    bob.hear({ t: 'st', p: 'party1', n, w, a: 9, f: { cat: 3 } }, 'ann');
    expect(countOf(bob.state.hunt.found.cat.bits)).toBe(2);
    bob.hear({ t: 'st', p: 'party1', n, w, a: 14, f: { cat: 1 } }, 'ann');
    expect(countOf(bob.state.hunt.found.cat.bits)).toBe(2);
  });

  it('doesn’t bring back a hunt that’s ended', () => {
    const { ann, bob, t } = running();
    const { n, w } = bob.state.hunt;
    ann.act('stop');
    t.deliver();
    expect(bob.hear({ t: 'st', p: 'party1', n, w, a: 9, f: {} }, 'ann')).toBe(false);
    expect(bob.state.hunt).toBeNull();
  });

  it('is believed only from the leader', () => {
    const { bob } = running();
    const { n, w } = bob.state.hunt;
    expect(bob.hear({ t: 'st', p: 'party1', n, w, a: 9, f: { cat: 7 } }, 'cat')).toBe(false);
  });
});

describe('leaving', () => {
  it('ends it for one who leaves the party', () => {
    const { bob } = running();
    bob.party = null;
    bob.event({ type: 'self' });
    expect(bob.view()).toMatchObject({ active: false, chip: null, need: 'Start a party to play' });
  });
});

describe('what the panel reads', () => {
  it('says what’s needed to start', () => {
    expect(seat(rules, { id: 'bob', party }).view().need).toBe('Only the leader starts one');
    expect(seat(rules, { id: 'ann', party }).view()).toMatchObject({ need: null, lead: true, sizes: SIZES });
  });

  it('names each place, and which you’re standing in', () => {
    const { bob, go, w } = running();
    go('bob', w[0]);
    const [first] = bob.view().hunt.places;
    expect(first).toMatchObject({ where: w[0], found: true, here: true });
    expect(first.name).toBeTruthy();
    expect(bob.view().hunt.board.find((b) => b.you)).toMatchObject({ id: 'bob', count: 1 });
  });
});
