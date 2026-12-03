import { describe, expect, it } from 'vitest';
import * as rules from './rules';
import { PINGS, PING_GAP, PING_MS, read } from './rules';
import { seat, table } from '../fixtures/world';

const mate = (id, where) => ({ id, name: id.toUpperCase(), where, mate: true, ally: false });
const ally = (id, where) => ({ id, name: id.toUpperCase(), where, mate: false, ally: true });

describe('reading a ping', () => {
  it('takes a call’s index, and nothing else', () => {
    expect(read({ k: 1 })).toEqual({ k: 1 });
    for (const junk of [null, [], { k: PINGS.length }, { k: -1 }, { k: 0.5 }, { k: '1' }, 'ping']) expect(read(junk)).toBeNull();
  });
});

describe('pinging', () => {
  it('goes to your mates, once every few seconds', () => {
    const ann = seat(rules, { id: 'ann', peers: [mate('bob', '/bree')] });
    expect(ann.act('ping', 1)).toBe(true);
    expect(ann.take()).toEqual([{ data: { k: 1 } }]);
    expect(ann.act('ping', 0)).toBe(false);
    ann.pass(PING_GAP);
    expect(ann.act('ping', 0)).toBe(true);
  });

  it('doesn’t go with no one to hear it, or as a call there isn’t', () => {
    const alone = seat(rules, { id: 'ann', peers: [{ id: 'bob', name: 'BOB', where: '/bree', mate: false, ally: false }] });
    expect(alone.act('ping', 1)).toBe(false);
    expect(alone.view().need).toBe('No ally or party mate of yours is online');
    const ann = seat(rules, { id: 'ann', peers: [ally('bob', '/bree')] });
    expect(ann.act('ping', 9)).toBe(false);
    expect(ann.view().need).toBeNull();
  });

  it('shows over the pinger, and over you, for a while', () => {
    const ann = seat(rules, { id: 'ann', where: '/bree', peers: [mate('bob', '/bree')] });
    const bob = seat(rules, { id: 'bob', where: '/bree', peers: [mate('ann', '/bree')] });
    const t = table([ann, bob]);
    ann.act('ping', 0);
    t.deliver();
    expect(ann.view().labels).toEqual({ ann: 'Look here' });
    expect(bob.view().labels).toEqual({ ann: 'Look here' });
    expect(bob.feed).toEqual(['ANN: look here · Bree']);
    t.pass(PING_MS);
    expect(bob.view()).toMatchObject({ active: false, labels: {} });
    expect(ann.view().labels).toEqual({});
  });

  it('calls a mate who’s somewhere else, with Go to where the pinger’s hello says', () => {
    const bob = seat(rules, { id: 'bob', where: '/hogwarts', peers: [mate('ann', '/middle-earth/bree')] });
    bob.hear({ k: 1 }, 'ann');
    const call = bob.view().call;
    expect(call.text).toBe('ANN: meet here · Bree');
    expect(call.acts[0]).toMatchObject({ label: 'Go', go: '/middle-earth/bree', goId: 'ann', primary: true });
    bob.act('dismiss', 'ann');
    expect(bob.view().call).toBeNull();
    expect(bob.view().labels).toEqual({ ann: 'Meet here' }); // (the notice is put away, not the call)
  });

  it('makes no notice of one beside you on a page, but does where you both fly', () => {
    const page = seat(rules, { id: 'bob', where: '/bree', peers: [mate('ann', '/bree')] });
    page.hear({ k: 1 }, 'ann');
    expect(page.view().call).toBeNull();
    const flying = seat(rules, { id: 'bob', where: '/universe', peers: [mate('ann', '/universe')] });
    flying.hear({ k: 1 }, 'ann');
    expect(flying.view().call.acts[0]).toMatchObject({ go: '/universe', goId: 'ann' });
  });

  it('makes no notice of one who’s somewhere no one can follow', () => {
    const bob = seat(rules, { id: 'bob', where: '/hogwarts', peers: [mate('ann', '/away')] });
    bob.hear({ k: 2 }, 'ann');
    expect(bob.view().call).toBeNull();
    expect(bob.feed).toEqual(['ANN: need a hand']);
  });

  it('keeps a pilot’s newest only, and none of one who’s gone', () => {
    const bob = seat(rules, { id: 'bob', where: '/hogwarts', peers: [mate('ann', '/earth'), mate('cat', '/music')] });
    bob.hear({ k: 0 }, 'ann');
    bob.hear({ k: 2 }, 'ann');
    bob.hear({ k: 1 }, 'cat');
    expect(bob.state.pings.map((p) => [p.from, p.k])).toEqual([['ann', 2], ['cat', 1]]);
    expect(bob.view().call.text).toBe('CAT: meet here · Music room');
    bob.event({ type: 'gone', id: 'cat' });
    expect(bob.view().labels).toEqual({ ann: 'Need a hand' });
  });
});
