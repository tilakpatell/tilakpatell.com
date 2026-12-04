import { describe, expect, it } from 'vitest';
import * as rules from './rules';
import { ADMIT, BEACON_MS, CLAIM_MS, LAPSE_MS, QUIET_MS, REACH, SAFE_MS, TAG_GAP, read } from './rules';
import { seat, table } from '../fixtures/world';

const IDS = ['ann', 'bob', 'cat'];
const HERE = '/middle-earth/bree';

// three in Bree, standing where `at` says (metres along a line); each seat's world measures from its own spot
function bree(at = { ann: 0, bob: 10, cat: 20 }, opts = {}) {
  const spot = { ...at };
  const seats = IDS.map((id) =>
    seat(rules, {
      id,
      where: HERE,
      peers: IDS.filter((x) => x !== id).map((x) => ({ id: x, name: x.toUpperCase(), where: HERE, mate: false, ally: false })),
      near: (other) => (other in spot ? Math.abs(spot[id] - spot[other]) : Infinity),
    }),
  );
  const t = table(seats, opts);
  const walk = (id, to) => {
    spot[id] = to;
  };
  return { seats, ann: seats[0], bob: seats[1], cat: seats[2], t, walk, spot };
}
// a game ann started, heard by all
function started(at, opts) {
  const r = bree(at, opts);
  r.ann.act('start');
  r.t.deliver();
  return r;
}

describe('reading tag’s words', () => {
  it('takes an it, a tag and an end', () => {
    expect(read({ t: 'it', n: 1 })).toEqual({ t: 'it', n: 1 });
    expect(read({ t: 'tag', n: 4, to: 'bob' })).toEqual({ t: 'tag', n: 4, to: 'bob' });
    expect(read({ t: 'end', n: 4 })).toEqual({ t: 'end', n: 4 });
  });

  it('turns junk away', () => {
    for (const junk of [null, [], { t: 'it' }, { t: 'it', n: 0 }, { t: 'it', n: 1.5 }, { t: 'it', n: 1e9 }, { t: 'tag', n: 1 }, { t: 'tag', n: 1, to: 'not an id' }, { t: 'tag', n: 1, to: 7 }, { t: 'run', n: 1 }]) expect(read(junk)).toBeNull();
  });
});

describe('starting a game', () => {
  it('makes you it, and tells everyone here', () => {
    const { ann, bob, cat } = started();
    expect(ann.view()).toMatchObject({ active: true, chip: 'You’re it', labels: { ann: 'It' } });
    for (const s of [bob, cat]) expect(s.view()).toMatchObject({ active: true, chip: 'ANN is it', labels: { ann: 'It' } });
    expect(bob.feed).toEqual(['ANN is it']);
  });

  it('needs a world that says where people stand, and someone else in it', () => {
    const page = seat(rules, { id: 'ann', where: HERE, peers: [{ id: 'bob', name: 'BOB', where: HERE }] });
    expect(page.act('start')).toBe(false);
    expect(page.view().need).toBe('Only in a world you’re walking');
    const alone = seat(rules, { id: 'ann', where: HERE, peers: [{ id: 'bob', name: 'BOB', where: '/hogwarts' }], near: () => 1 });
    expect(alone.act('start')).toBe(false);
    expect(alone.view().need).toBe('No one else is here');
    expect(bree().ann.view().need).toBeNull();
  });

  it('is one game when two start at once: the lower id’s', () => {
    const { ann, bob, cat, t } = bree();
    ann.act('start');
    bob.act('start');
    t.deliver();
    for (const s of [ann, bob, cat]) expect(s.state.game.it).toBe('ann');
  });
});

describe('tagging', () => {
  it('passes it to whoever you get within reach of, once they agree', () => {
    const { ann, bob, cat, t, walk } = started();
    t.pass(TAG_GAP);
    expect(ann.state.game.it).toBe('ann'); // (no one near)
    walk('ann', 10 - REACH);
    t.pass(TAG_GAP);
    for (const s of [ann, bob, cat]) expect(s.state.game.it).toBe('bob');
    expect(bob.view().chip).toBe('You’re it');
    expect(bob.feed.at(-1)).toBe('You’re it');
    expect(cat.feed.at(-1)).toBe('BOB is it');
    expect(bob.state.game.n).toBe(2);
  });

  it('catches the nearest of those within reach', () => {
    const { ann, t } = started({ ann: 0, bob: 2, cat: 1 });
    t.pass(TAG_GAP);
    expect(ann.state.game.it).toBe('cat');
  });

  it('allows no tag-back for a moment', () => {
    const { ann, bob, t } = started({ ann: 0, bob: 1, cat: 50 });
    t.pass(TAG_GAP);
    expect(bob.state.game.it).toBe('bob');
    t.pass(TAG_GAP);
    expect(ann.state.game.it).toBe('bob'); // (still beside each other, still bob)
    t.pass(SAFE_MS);
    expect(ann.state.game.it).toBe('ann');
  });

  it('isn’t admitted by someone who, by their own measure, was out of reach', () => {
    const { bob } = started();
    const n = bob.state.game.n;
    expect(bob.hear({ t: 'tag', n, to: 'bob' }, 'ann')).toBe(false); // (ten metres off)
    expect(bob.state.game.it).toBe('ann');
    bob.near = () => ADMIT;
    expect(bob.hear({ t: 'tag', n, to: 'bob' }, 'ann')).toBe(true);
    expect(bob.take()).toEqual([{ data: { t: 'it', n: n + 1 } }]);
  });

  it('is admitted where no world can say how far', () => {
    const { bob } = started();
    bob.near = () => null;
    expect(bob.hear({ t: 'tag', n: 1, to: 'bob' }, 'ann')).toBe(true);
    expect(bob.state.game.it).toBe('bob');
  });

  it('counts only from whoever is it, in the step you hold', () => {
    const { bob } = started({ ann: 0, bob: 1, cat: 1 });
    expect(bob.hear({ t: 'tag', n: 1, to: 'bob' }, 'cat')).toBe(false);
    expect(bob.hear({ t: 'tag', n: 2, to: 'bob' }, 'ann')).toBe(false);
    expect(bob.state.game.it).toBe('ann');
  });
});

describe('who is believed to be it', () => {
  it('not someone who was never tagged', () => {
    const { ann, bob } = started();
    bob.hear({ t: 'it', n: 2 }, 'cat');
    ann.hear({ t: 'it', n: 99 }, 'cat');
    expect(bob.state.game.it).toBe('ann');
    expect(ann.state.game.it).toBe('ann');
  });

  it('someone the one who was it just tagged', () => {
    const { cat } = started();
    cat.hear({ t: 'tag', n: 1, to: 'bob' }, 'ann');
    expect(cat.hear({ t: 'it', n: 1 }, 'bob')).toBe(false); // (not a step on)
    expect(cat.hear({ t: 'it', n: 2 }, 'bob')).toBe(true);
    expect(cat.state.game).toMatchObject({ it: 'bob', n: 2 });
  });

  it('someone whose word came before the tag that makes it true', () => {
    const { cat } = started();
    expect(cat.hear({ t: 'it', n: 2 }, 'bob')).toBe(true); // (kept, not believed)
    expect(cat.state.game.it).toBe('ann');
    cat.hear({ t: 'tag', n: 1, to: 'bob' }, 'ann');
    expect(cat.state.game).toMatchObject({ it: 'bob', n: 2 });
    expect(cat.feed.at(-1)).toBe('BOB is it');
  });

  it('not someone whose word is kept, when the tag is for another or comes too late', () => {
    const other = started().cat;
    other.hear({ t: 'it', n: 2 }, 'bob');
    other.hear({ t: 'tag', n: 1, to: 'dan' }, 'ann');
    expect(other.state.game.it).toBe('ann');
    const late = started().cat;
    late.hear({ t: 'it', n: 2 }, 'bob');
    late.now += CLAIM_MS + 1;
    late.hear({ t: 'it', n: 1 }, 'ann'); // (ann still says so)
    late.hear({ t: 'tag', n: 1, to: 'bob' }, 'ann');
    expect(late.state.game.it).toBe('ann');
  });

  it('a new claim once the one you held has gone quiet: the tag was lost on the way', () => {
    const { cat } = started();
    cat.now += LAPSE_MS + 1;
    expect(cat.hear({ t: 'it', n: 2 }, 'bob')).toBe(true);
    expect(cat.state.game.it).toBe('bob');
  });

  it('never a claim over yourself while you’re it and tagged no one', () => {
    const { ann } = started();
    ann.now += LAPSE_MS + 1;
    ann.hear({ t: 'it', n: 5 }, 'cat');
    expect(ann.state.game.it).toBe('ann');
  });

  it('whoever says so, when you knew of no game', () => {
    const late = seat(rules, { id: 'dan', where: HERE, peers: IDS.map((id) => ({ id, name: id.toUpperCase(), where: HERE })), near: () => 30 });
    expect(late.hear({ t: 'it', n: 7 }, 'bob')).toBe(true);
    expect(late.view().chip).toBe('BOB is it');
  });
});

describe('the game going on, and ending', () => {
  it('is said again every few seconds by whoever is it', () => {
    const { ann } = started();
    ann.take();
    ann.pass(BEACON_MS);
    expect(ann.take()).toEqual([{ data: { t: 'it', n: 1 } }]);
  });

  it('lasts as long as it’s heard, and ends when it isn’t', () => {
    const { ann, bob, t } = started();
    for (let i = 0; i < 6; i++) t.pass(BEACON_MS);
    expect(bob.state.game).not.toBeNull();
    const quiet = started(undefined, { lose: () => true });
    quiet.bob.hear({ t: 'it', n: 1 }, 'ann');
    quiet.bob.pass(QUIET_MS + 1);
    expect(quiet.bob.state.game).toBeNull();
    expect(quiet.bob.feed.at(-1)).toBe('Tag’s over');
    expect(ann.state.game).not.toBeNull();
  });

  it('ends when whoever is it stops it, and only they can', () => {
    const { ann, bob, cat, t } = started();
    expect(bob.act('stop')).toBe(false);
    expect(cat.hear({ t: 'end', n: 1 }, 'bob')).toBe(false);
    expect(ann.act('stop')).toBe(true);
    t.deliver();
    for (const s of [ann, bob, cat]) expect(s.view()).toMatchObject({ active: false, chip: null, labels: null });
  });

  it('ends for everyone when whoever is it leaves the place or goes offline', () => {
    const { bob, cat } = started();
    bob.peers.find((p) => p.id === 'ann').where = '/hogwarts';
    bob.event({ type: 'peer', id: 'ann' });
    expect(bob.state.game).toBeNull();
    expect(bob.feed.at(-1)).toBe('Tag’s over: ANN left');
    cat.peers = cat.peers.filter((p) => p.id !== 'ann');
    cat.event({ type: 'gone', id: 'ann' });
    expect(cat.state.game).toBeNull();
  });

  it('ends for you when you leave, and for whoever is it when no one’s left', () => {
    const { ann, bob } = started();
    bob.where = '/hogwarts';
    bob.event({ type: 'self' });
    expect(bob.state.game).toBeNull();
    ann.peers = ann.peers.map((p) => ({ ...p, where: '/hogwarts' }));
    ann.pass(1000);
    expect(ann.state.game).toBeNull();
    expect(ann.feed.at(-1)).toBe('Tag’s over: no one else is here');
  });
});
