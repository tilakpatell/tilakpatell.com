import { describe, expect, it } from 'vitest';
import * as rules from './rules';
import { AIM_MS, ANSWER_MS, BEACON_MS, BOARD_REACH, LABEL_MS, QUIET_MS, read } from './rules';
import { seat, table } from '../fixtures/world';

const FLY = '/universe';
const mate = (id, where = FLY) => ({ id, name: id.toUpperCase(), where, mate: true, ally: false });
const ally = (id, where = FLY) => ({ id, name: id.toUpperCase(), where, mate: false, ally: true });
const stranger = (id, where = FLY) => ({ id, name: id.toUpperCase(), where, mate: false, ally: false });

// two mates flying: ann in the cruiser, bob in the Falcon; the table carries their words
function pair({ annKind = 'cruiser', bobKind = 'falcon', rand = () => 0.5, near = null } = {}) {
  const ann = seat(rules, { id: 'ann', where: FLY, peers: [mate('bob')], rand, near });
  const bob = seat(rules, { id: 'bob', where: FLY, peers: [mate('ann')], rand, near });
  ann.act('kit', { flying: true, kind: annKind });
  bob.act('kit', { flying: true, kind: bobKind });
  return { ann, bob, t: table([ann, bob]) };
}

describe('reading its words', () => {
  it('takes each word in its shape, and nothing else', () => {
    expect(read({ t: 'offer', n: 5, to: 'bob', k: 'falcon' })).toEqual({ t: 'offer', n: 5, to: 'bob', k: 'falcon' });
    expect(read({ t: 'ask', n: 5, to: 'ann' })).toEqual({ t: 'ask', n: 5, to: 'ann' });
    expect(read({ t: 'seat', n: 5, g: 'bob', k: 'rv', j: 1 })).toEqual({ t: 'seat', n: 5, g: 'bob', k: 'rv', j: true });
    expect(read({ t: 'aim', n: 5, y: -157, p: 40, f: 1 })).toEqual({ t: 'aim', n: 5, y: -1.57, p: 0.4, f: true, x: null });
    expect(read({ t: 'aim', n: 5, y: 0, p: 0, f: 0, x: 'p:bob' })).toMatchObject({ x: 'p:bob' });
    expect(read({ t: 'aim', n: 5, y: 0, p: 0, f: 0, x: '<script>' })).toMatchObject({ x: null });
    for (const t of ['yes', 'no', 'bye', 'swap']) expect(read({ t, n: 9 })).toEqual({ t, n: 9 });
    expect(read({ t: 'hand', n: 9, m: 12 })).toEqual({ t: 'hand', n: 9, m: 12 });
    expect(read({ t: 'hand', n: 9, m: 9 })).toBeNull();
    expect(read({ t: 'hand', n: 9 })).toBeNull();
  });
  it('takes who someone is in a cruiser where a word carries it, and no one else', () => {
    expect(read({ t: 'offer', n: 5, to: 'bob', k: 'cruiser', w: 'morty' })).toEqual({ t: 'offer', n: 5, to: 'bob', k: 'cruiser', w: 'morty' });
    expect(read({ t: 'ask', n: 5, to: 'ann', w: 'rick' })).toMatchObject({ w: 'rick' });
    expect(read({ t: 'yes', n: 5, w: 'morty' })).toEqual({ t: 'yes', n: 5, w: 'morty' });
    expect(read({ t: 'seat', n: 5, g: 'bob', k: 'cruiser', w: 'morty' })).toMatchObject({ w: 'morty' });
    expect(read({ t: 'aim', n: 5, y: 0, p: 0, f: 0, w: 'rick' })).toMatchObject({ w: 'rick' });
    // (anyone else, or junk, is no one; a no or a bye carries no one)
    expect(read({ t: 'seat', n: 5, g: 'bob', k: 'cruiser', w: 'summer' })).toEqual({ t: 'seat', n: 5, g: 'bob', k: 'cruiser', j: false });
    expect(read({ t: 'yes', n: 5, w: { name: 'rick' } })).toEqual({ t: 'yes', n: 5 });
    expect(read({ t: 'no', n: 5, w: 'rick' })).toEqual({ t: 'no', n: 5 });
  });
  it('turns away junk: a ship there isn’t, a number that isn’t one, an aim past round', () => {
    for (const junk of [null, [], 'seat', { t: 'seat', n: 5, g: 'bob', k: 'tie' }, { t: 'offer', n: 0, to: 'bob', k: 'rv' }, { t: 'offer', n: 1.5, to: 'bob', k: 'rv' }, { t: 'ask', n: 3, to: '<b>' }, { t: 'aim', n: 3, y: 400, p: 0 }, { t: 'aim', n: 3, y: 0.5, p: 0 }, { t: 'aim', n: 3, y: 0, p: 200 }, { t: 'boss', n: 3 }]) expect(read(junk)).toBeNull();
  });
});

describe('the pilot offers the gunner’s seat', () => {
  it('seats the mate who takes it, as the crew’s second', () => {
    const { ann, bob, t } = pair();
    expect(ann.act('offer', 'bob')).toBe(true);
    t.deliver();
    const call = bob.view().call;
    expect(call.text).toBe('ANN offers you Morty’s seat in the space cruiser');
    expect(call.acts.map((a) => a.label)).toEqual(['Take it', 'No']);
    bob.act('answer', true);
    t.deliver();
    expect(ann.view().seat).toMatchObject({ role: 'pilot', pilot: { id: 'ann' }, gunner: { id: 'bob', name: 'BOB' }, kind: 'cruiser' });
    expect(bob.view().seat).toMatchObject({ role: 'gunner', pilot: { id: 'ann', name: 'ANN' }, gunner: { id: 'bob' }, kind: 'cruiser', pair: { pilot: 'Rick', gunner: 'Morty' } });
    expect(bob.feed).toContain('You’re Morty, on ANN’s guns');
    expect(ann.feed).toContain('BOB is on your guns as Morty');
    expect(ann.view().chip).toBe('Gunner: BOB');
    expect(bob.view().chip).toBe('On ANN’s guns');
    expect(ann.view().labels).toEqual({ ann: 'Pilot', bob: 'Gunner' });
  });

  it('seats no one who says no', () => {
    const { ann, bob, t } = pair();
    ann.act('offer', 'bob');
    t.deliver();
    bob.act('answer', false);
    t.deliver();
    expect(ann.view().seat).toBeNull();
    expect(ann.view().pending).toBeNull();
    expect(ann.feed).toContain('BOB said no');
    expect(bob.view().call).toBeNull();
  });

  it('lets an offer lapse', () => {
    const { ann, bob, t } = pair();
    ann.act('offer', 'bob');
    t.deliver();
    t.pass(ANSWER_MS + 1000);
    expect(bob.view().call).toBeNull();
    expect(ann.view().pending).toBeNull();
  });

  it('offers to no one who isn’t a mate, isn’t flying, or is out of reach', () => {
    const ann = seat(rules, { id: 'ann', where: FLY, peers: [stranger('cy'), mate('dee', '/about'), mate('eve')], near: (id) => (id === 'eve' ? BOARD_REACH + 1 : 10) });
    ann.act('kit', { flying: true, kind: 'xwing' });
    expect(ann.act('offer', 'cy')).toBe(false);
    expect(ann.act('offer', 'dee')).toBe(false);
    expect(ann.act('offer', 'eve')).toBe(false);
    expect(ann.act('offer', 'nobody')).toBe(false);
    expect(ann.view().candidates).toEqual([]);
  });

  it('offers no seat in a ship that has none built, the Star Destroyer, says why, and says no to an ask to ride in it', () => {
    const { ann, bob, t } = pair({ annKind: 'destroyer', bobKind: 'falcon' });
    ann.act('offer', 'bob');
    t.deliver();
    expect(ann.view().pending).toBeNull();
    expect(ann.feed).toContain('This ship has no gunner’s seat yet');
    expect(bob.view().call).toBeNull();
    // (Bob asks to ride with Ann: she can't seat him)
    bob.act('ask', 'ann');
    t.deliver();
    t.deliver();
    expect(ann.view().call).toBeNull();
    expect(bob.feed).toContain('ANN said no');
    // and the other way about still goes: the Destroyer's pilot may ride as the Falcon's gunner
    bob.act('offer', 'ann');
    t.deliver();
    expect(ann.view().call.text).toBe('BOB offers you Chewie’s seat in the Millennium Falcon');
  });

  it('offers nothing when you aren’t flying', () => {
    const ann = seat(rules, { id: 'ann', where: FLY, peers: [mate('bob')] });
    expect(ann.act('offer', 'bob')).toBe(false);
    expect(ann.view().need).toBe('Only while you fly a ship on the universe map');
    ann.act('kit', { flying: true, kind: 'rv' });
    expect(ann.view().need).toBeNull();
    expect(ann.view().candidates).toEqual([{ id: 'bob', name: 'BOB', d: null }]);
  });
});

describe('a mate asks to come aboard', () => {
  it('is seated once the pilot says yes, in the pilot’s ship', () => {
    const { ann, bob, t } = pair();
    bob.act('ask', 'ann');
    t.deliver();
    expect(ann.view().call.text).toBe('BOB asks to ride with you as Morty');
    ann.act('answer', true);
    t.deliver();
    expect(ann.view().seat.role).toBe('pilot');
    expect(bob.view().seat).toMatchObject({ role: 'gunner', kind: 'cruiser', pilot: { id: 'ann' } });
  });

  it('answers no to an ask while already crewed', () => {
    const { ann, bob, t } = pair();
    ann.act('offer', 'bob');
    t.deliver();
    bob.act('answer', true);
    t.deliver();
    // (a third mate asks the pilot, who has a gunner)
    const cy = seat(rules, { id: 'cy', where: FLY, peers: [mate('ann'), mate('bob')] });
    cy.act('kit', { flying: true, kind: 'rv' });
    ann.peers.push(mate('cy'));
    const t3 = table([ann, bob, cy]);
    cy.act('ask', 'ann');
    t3.deliver();
    expect(cy.feed).toContain('ANN said no');
    expect(ann.view().seat.gunner.id).toBe('bob');
  });
});

describe('seated', () => {
  const seated = (o) => {
    const w = pair(o);
    w.ann.act('offer', 'bob');
    w.t.deliver();
    w.bob.act('answer', true);
    w.t.deliver();
    w.ann.take();
    w.bob.take();
    return w;
  };

  it('says the gunner’s aim to the pilot, often while it moves and seldom while it doesn’t', () => {
    const { ann, bob, t } = seated();
    expect(bob.act('aim', { y: 0.5, p: 0.2, f: false })).toBe(true);
    t.deliver();
    expect(ann.view().seat.aim).toMatchObject({ y: 0.5, p: 0.2, f: false });
    // (again at once: too soon, it waits)
    expect(bob.act('aim', { y: 0.6, p: 0.2, f: false })).toBe(false);
    bob.now += AIM_MS;
    expect(bob.act('aim', { y: 0.6, p: 0.2, f: false })).toBe(true);
    // (the trigger goes at once, whenever)
    expect(bob.act('aim', { y: 0.6, p: 0.2, f: true })).toBe(true);
    t.deliver();
    expect(ann.view().seat.aim).toMatchObject({ y: 0.6, f: true });
    // (still: nothing new to say for a while)
    bob.now += AIM_MS;
    expect(bob.act('aim', { y: 0.6, p: 0.2, f: true })).toBe(false);
  });

  it('keeps itself alive: the pilot’s beacon and the gunner’s aim, every few seconds', () => {
    const { ann, bob, t } = seated();
    for (let i = 0; i < 10; i++) t.pass(BEACON_MS);
    expect(ann.view().seat).toBeTruthy();
    expect(bob.view().seat).toBeTruthy();
  });

  it('carries the pilot’s ship and jump to the gunner at once', () => {
    const { ann, bob, t } = seated();
    ann.act('kit', { flying: true, kind: 'cruiser', jump: true });
    t.deliver();
    expect(bob.view().seat.jump).toBe(true);
  });

  it('ends when either leaves, with a line for each', () => {
    const { ann, bob, t } = seated();
    bob.act('leave');
    t.deliver();
    expect(ann.view().seat).toBeNull();
    expect(bob.view().seat).toBeNull();
    expect(ann.feed).toContain('BOB is off your guns');
    expect(bob.feed).toContain('You left ANN’s guns');
    expect(bob.view().result).toMatchObject({ role: 'gunner' });
  });

  it('ends for the gunner when the pilot lands or goes to a page', () => {
    const { ann, bob, t } = seated();
    ann.act('kit', { flying: false, kind: 'cruiser' });
    t.deliver();
    expect(bob.view().seat).toBeNull();
    expect(bob.feed).toContain('ANN let you off their guns: you’re back in your ship');
  });

  it('ends when the other goes quiet, or is gone', () => {
    const { ann, bob } = seated();
    ann.now += QUIET_MS + 1;
    ann.tick();
    expect(ann.view().seat).toBeNull();
    expect(ann.feed).toContain('BOB has gone quiet: your guns are your own');
    bob.event({ type: 'gone', id: 'ann' });
    expect(bob.view().seat).toBeNull();
  });

  it('ends when they’re no longer a mate', () => {
    const { ann } = seated();
    ann.peers[0] = stranger('bob');
    ann.tick();
    expect(ann.view().seat).toBeNull();
  });
});

describe('the lies it turns away', () => {
  it('a seat from someone who isn’t the pilot you said yes to', () => {
    const { ann, bob, t } = pair();
    ann.act('offer', 'bob');
    t.deliver();
    bob.act('answer', true);
    const n = bob.view().pending.n;
    bob.take();
    // (cy, a mate of bob’s, says bob is on their guns under ann’s number)
    bob.peers.push(mate('cy'));
    bob.hear({ t: 'seat', n, g: 'bob', k: 'rv' }, 'cy');
    expect(bob.view().seat).toBeNull();
  });

  it('a seat naming you that you never asked for or took', () => {
    const { bob } = pair();
    bob.hear({ t: 'seat', n: 77, g: 'bob', k: 'rv' }, 'ann');
    expect(bob.view().seat).toBeNull();
  });

  it('a yes to an offer never made, or made to someone else', () => {
    const { ann } = pair();
    ann.hear({ t: 'yes', n: 12 }, 'bob');
    expect(ann.view().seat).toBeNull();
    ann.peers.push(mate('cy'));
    ann.act('offer', 'bob');
    const n = ann.view().pending.n;
    ann.hear({ t: 'yes', n }, 'cy');
    expect(ann.view().seat).toBeNull();
  });

  it('an aim from anyone but the gunner seated', () => {
    const { ann, bob, t } = pair();
    ann.act('offer', 'bob');
    t.deliver();
    bob.act('answer', true);
    t.deliver();
    const n = ann.view().seat.n;
    ann.peers.push(mate('cy'));
    ann.hear({ t: 'aim', n, y: 100, p: 0, f: 1 }, 'cy');
    expect(ann.view().seat.aim).toBeNull();
    ann.hear({ t: 'aim', n: n + 1, y: 100, p: 0, f: 1 }, 'bob');
    expect(ann.view().seat.aim).toBeNull();
  });

  it('a bye for a seating that isn’t theirs', () => {
    const { ann, bob, t } = pair();
    ann.act('offer', 'bob');
    t.deliver();
    bob.act('answer', true);
    t.deliver();
    const n = ann.view().seat.n;
    ann.peers.push(mate('cy'));
    ann.hear({ t: 'bye', n }, 'cy');
    expect(ann.view().seat).toBeTruthy();
  });
});

describe('others’ seatings', () => {
  it('are labels over the two of them, for a while', () => {
    const cy = seat(rules, { id: 'cy', where: FLY, peers: [mate('ann'), mate('bob')] });
    cy.hear({ t: 'seat', n: 3, g: 'bob', k: 'falcon' }, 'ann');
    expect(cy.view().labels).toEqual({ ann: 'Pilot', bob: 'Gunner' });
    expect(cy.view().seat).toBeNull();
    cy.pass(LABEL_MS + 1000);
    expect(cy.view().labels).toEqual({});
  });
  it('heard from an ally as from a party mate', () => {
    const cy = seat(rules, { id: 'cy', where: FLY, peers: [ally('ann'), ally('bob')] });
    cy.act('kit', { flying: true, kind: 'xwing' });
    expect(cy.view().candidates.map((c) => c.id)).toEqual(['ann', 'bob']);
  });
});

describe('changing seats', () => {
  // ann pilots her cruiser with bob on its guns
  function crewed(o = {}) {
    const p = pair(o);
    p.ann.act('offer', 'bob');
    p.t.deliver();
    p.bob.act('answer', true);
    p.t.deliver();
    return p;
  }
  it('hands the controls to a gunner who asks, and seats the pilot on their guns', () => {
    const { ann, bob, t } = crewed();
    bob.act('swap');
    t.deliver();
    const call = ann.view().call;
    expect(call.text).toBe('BOB asks to take the controls');
    expect(call.acts.map((a) => a.label)).toEqual(['Hand over', 'No']);
    ann.act('swap', true);
    t.deliver();
    t.deliver();
    // bob flies his own ship (the Falcon) now, ann on its guns as Chewie
    expect(bob.view().seat).toMatchObject({ role: 'pilot', gunner: { id: 'ann' }, kind: 'falcon' });
    expect(ann.view().seat).toMatchObject({ role: 'gunner', pilot: { id: 'bob' }, kind: 'falcon', pair: { gunner: 'Chewie' } });
    expect(bob.feed.some((l) => l.startsWith('You’ve the controls'))).toBe(true);
    expect(ann.feed).toContain('BOB has the controls: you’re on their guns');
  });
  it('lets a pilot offer the controls, taken by the gunner’s yes', () => {
    const { ann, bob, t } = crewed();
    ann.act('swap');
    t.deliver();
    expect(bob.view().call.text).toBe('ANN offers you the controls');
    bob.act('swap', true);
    t.deliver();
    t.deliver();
    t.deliver();
    expect(bob.view().seat).toMatchObject({ role: 'pilot', gunner: { id: 'ann' } });
    expect(ann.view().seat).toMatchObject({ role: 'gunner', pilot: { id: 'bob' } });
  });
  it('keeps the seats as they are on a no, or once an ask lapses', () => {
    const { ann, bob, t } = crewed();
    bob.act('swap');
    t.deliver();
    ann.act('swap', false);
    t.deliver();
    expect(bob.view().seat.role).toBe('gunner');
    expect(bob.view().seat.swap).toBeNull();
    expect(bob.feed).toContain('ANN would rather stay where they are');
    bob.act('swap');
    t.deliver();
    for (let ms = 0; ms <= ANSWER_MS; ms += BEACON_MS) t.pass(BEACON_MS);
    expect(ann.view().call).toBeNull();
    expect(ann.view().seat.role).toBe('pilot');
  });
  it('takes no hand-over the gunner never asked for, nor one from anyone but its pilot', () => {
    const { bob, t } = crewed();
    const n = bob.view().seat.n;
    bob.hear({ t: 'hand', n, m: n + 1 }, 'ann');
    expect(bob.view().seat.role).toBe('gunner');
    bob.act('swap');
    t.deliver();
    bob.hear({ t: 'hand', n, m: n + 1 }, 'cy');
    expect(bob.view().seat.role).toBe('gunner');
  });
  it('tells the pilot the gunner’s target', () => {
    const { ann, bob, t } = crewed();
    bob.act('aim', { y: 0.2, p: 0.1, f: false, x: 'p:cat' });
    t.deliver();
    expect(ann.view().seat.aim).toMatchObject({ x: 'p:cat' });
  });
});

describe('who is who in a cruiser', () => {
  // ann flies the cruiser as `annWho`; bob flies `bobKind`, as `bobWho` where it’s a cruiser
  function crew({ annWho = 'rick', bobKind = 'falcon', bobWho = null, ask = false } = {}) {
    const p = pair({ bobKind });
    p.ann.act('kit', { flying: true, kind: 'cruiser', who: annWho });
    p.bob.act('kit', { flying: true, kind: bobKind, who: bobWho });
    if (ask) {
      p.bob.act('ask', 'ann');
      p.t.deliver();
      return p;
    }
    p.ann.act('offer', 'bob');
    p.t.deliver();
    return p;
  }
  const take = (p) => {
    (p.ask ? p.ann : p.bob).act('answer', true);
    p.t.deliver();
    return p;
  };

  it('names the gunner by the pilot’s word: Morty at the wheel, so Rick at the gun', () => {
    const p = crew({ annWho: 'morty' });
    expect(p.bob.view().call.text).toBe('ANN offers you Rick’s seat in the space cruiser');
    take(p);
    expect(p.bob.view().seat).toMatchObject({ pw: 'morty', gw: null, pair: { pilot: 'Morty', pilotFace: 'morty', gunner: 'Rick', face: 'rick' } });
    expect(p.bob.feed).toContain('You’re Rick, on ANN’s guns');
    expect(p.ann.feed).toContain('BOB is on your guns as Rick');
    expect(p.ann.view().seat.pair).toMatchObject({ pilot: 'Morty', gunner: 'Rick' });
  });

  it('seats the gunner as whoever they played in a cruiser of their own: two Ricks, or two Mortys', () => {
    const ricks = take(crew({ bobKind: 'cruiser', bobWho: 'rick' }));
    expect(ricks.ann.view().seat).toMatchObject({ pw: 'rick', gw: 'rick', pair: { pilot: 'Rick', gunner: 'Rick', face: 'rick' } });
    expect(ricks.bob.view().seat.pair).toMatchObject({ pilot: 'Rick', gunner: 'Rick' });
    const mortys = take(crew({ annWho: 'morty', bobKind: 'cruiser', bobWho: 'morty' }));
    expect(mortys.ann.view().seat.pair).toMatchObject({ pilot: 'Morty', gunner: 'Morty', pilotFace: 'morty', face: 'morty' });
    expect(mortys.bob.feed).toContain('You’re Morty, on ANN’s guns');
  });

  it('says who asks to come aboard, and seats them as that', () => {
    const p = crew({ bobKind: 'cruiser', bobWho: 'morty', ask: true });
    p.ask = true;
    expect(p.ann.view().call.text).toBe('BOB asks to ride with you as Morty');
    take(p);
    expect(p.ann.view().seat).toMatchObject({ role: 'pilot', gw: 'morty', pair: { gunner: 'Morty' } });
    expect(p.bob.view().seat).toMatchObject({ role: 'gunner', pw: 'rick', pair: { pilot: 'Rick', gunner: 'Morty' } });
  });

  it('carries a new who at once from the pilot, and with the next aim from the gunner', () => {
    const p = take(crew({ bobKind: 'cruiser', bobWho: 'rick' }));
    p.ann.act('kit', { flying: true, kind: 'cruiser', who: 'morty' });
    p.t.deliver();
    expect(p.bob.view().seat.pair).toMatchObject({ pilot: 'Morty' });
    p.bob.act('kit', { flying: true, kind: 'cruiser', who: 'morty' });
    p.t.pass(BEACON_MS);
    expect(p.ann.view().seat).toMatchObject({ gw: 'morty', pair: { pilot: 'Morty', gunner: 'Morty' } });
  });

  it('keeps who they were across a change of seats', () => {
    const p = take(crew({ annWho: 'morty', bobKind: 'cruiser', bobWho: 'rick' }));
    p.bob.act('swap');
    p.t.deliver();
    p.ann.act('swap', true);
    p.t.deliver();
    p.t.deliver();
    expect(p.bob.view().seat).toMatchObject({ role: 'pilot', pw: 'rick', gw: 'morty', pair: { pilot: 'Rick', gunner: 'Morty' } });
    expect(p.bob.feed).toContain('You’ve the controls: ANN is on your guns as Morty');
    expect(p.ann.view().seat).toMatchObject({ role: 'gunner', pw: 'rick', gw: 'morty', pair: { pilot: 'Rick', gunner: 'Morty' } });
  });

  it('guesses for a client from before the word, as the crew always has', () => {
    const p = pair({ bobKind: 'cruiser' });
    const n = 41;
    p.bob.state = { ...p.bob.state, pending: { n, pilot: { id: 'ann', name: 'ANN' }, at: p.bob.now } };
    p.bob.hear({ t: 'seat', n, g: 'bob', k: 'cruiser' }, 'ann');
    // (no word from the pilot: Rick flies it, and bob, in a cruiser of his own and saying nothing, is Rick too)
    expect(p.bob.view().seat).toMatchObject({ pw: null, gw: 'rick', pair: { pilot: 'Rick', gunner: 'Rick' } });
    p.ann.act('offer', 'bob');
    const offer = p.ann.take()[0].data;
    expect(offer).toMatchObject({ t: 'offer', w: 'rick' });
    // and nothing who-shaped for a ship that isn’t a cruiser
    const q = pair({ annKind: 'falcon', bobKind: 'xwing' });
    q.ann.act('offer', 'bob');
    expect(q.ann.take()[0].data).not.toHaveProperty('w');
  });
});
