// The four packs played through whole clients (client.js, the party's link
// and the expansions' link together) on a room in memory: what one sends,
// the others get. Each pack's own rules are tested beside it; this is that
// they reach each other through everything between.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createClient } from '../client';
import { createPartyStore } from '../partyStore';

function createBus() {
  const rooms = [];
  const sent = [];
  const room = (id) => {
    const actions = {};
    const r = {
      id,
      onPeerJoin: null,
      onPeerLeave: null,
      makeAction(ns) {
        const a = {
          onMessage: null,
          send(data, opts) {
            const to = opts?.target;
            sent.push({ from: id, ns, data });
            for (const o of rooms) {
              if (o === r || (to && to !== o.id)) continue;
              o.actions[ns]?.onMessage?.(JSON.parse(JSON.stringify(data)), { peerId: id });
            }
            return Promise.resolve();
          },
        };
        actions[ns] = a;
        return a;
      },
      leave: () => Promise.resolve(),
      actions,
    };
    rooms.push(r);
    return r;
  };
  return {
    sent,
    room,
    load: (id) => () => Promise.resolve({ selfId: id, joinRoom: () => room(id) }),
    meet() {
      for (const a of rooms) for (const b of rooms) if (a !== b) a.onPeerJoin?.(b.id);
    },
  };
}

const flush = () => new Promise((r) => setTimeout(r, 0));
const [HAN, RICK, MORTY] = ['a', 'b', 'c'].map((ch) => ch.repeat(64));
const BREE = '/middle-earth/bree';

// Han, Rick and Morty in Bree; party(): Han's party of the three
async function crew() {
  const bus = createBus();
  let t = 1000;
  const [a, b, c] = [['Han', HAN], ['Rick', RICK], ['Morty', MORTY]].map(([name, id]) => createClient({ name, where: BREE, load: bus.load(id), now: () => t, party: createPartyStore() }));
  await flush();
  bus.meet();
  const feeds = { a: [], b: [], c: [] };
  for (const [k, client] of Object.entries({ a, b, c })) client.on((e) => e.type === 'feed' && feeds[k].push(e.text));
  // (a second at a time, so each pack's clock ticks as it would)
  const pass = (ms) => {
    for (let left = ms; left > 0; left -= 1000) {
      t += Math.min(1000, left);
      vi.advanceTimersByTime(Math.min(1000, left));
    }
  };
  const party = () => [a.party.invite(RICK), b.party.accept(HAN), a.party.invite(MORTY), c.party.accept(HAN)];
  const view = (client, id) => client.snapshot().x.find((x) => x.id === id).view;
  return { a, b, c, bus, feeds, pass, party, view };
}

beforeEach(() => vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] }));
afterEach(() => vi.useRealTimers());

describe('the packs, between three pilots', () => {
  it('lists every pack in a client’s snapshot, idle', async () => {
    const { a } = await crew();
    expect(a.snapshot().x.map((x) => x.id)).toEqual(['hunt', 'tag', 'grid', 'ready', 'ping', 'duel', 'crew']);
    expect(a.snapshot().x.every((x) => !x.view.active)).toBe(true);
    expect(a.x.act('hunt', 'start', 3)).toBe(false); // (no party)
  });

  it('a ready check: asked by the leader, answered, and one result for all', async () => {
    const { a, b, c, party, pass, view } = await crew();
    expect(party()).toEqual([true, true, true, true]);
    expect(b.x.act('ready', 'ask', 'ready')).toBe(false);
    expect(a.x.act('ready', 'ask', 'ready')).toBe(true);
    expect(view(b, 'ready').call.text).toBe('Han asks: ready?');
    expect(b.x.act('ready', 'answer', 1)).toBe(true);
    expect(c.x.act('ready', 'answer', 0)).toBe(true);
    pass(1000);
    for (const client of [a, b, c]) expect(view(client, 'ready').call.text).toBe('2 of 3 ready');
  });

  it('a vote: the place with most votes, and Go to it', async () => {
    const { a, b, c, party, pass, view } = await crew();
    party();
    a.x.act('ready', 'ask', 'vote', ['/hogwarts', '/earth']);
    a.x.act('ready', 'answer', 1);
    b.x.act('ready', 'answer', 1);
    c.x.act('ready', 'answer', 0);
    pass(1000);
    expect(view(c, 'ready').call).toMatchObject({ text: 'The party chose Earth', acts: [{ label: 'Go', go: '/earth' }, { label: 'Not now' }] });
  });

  it('a scavenger hunt: started, found by going there, won, and one scoreboard for all', async () => {
    const { a, b, c, party, pass, view, feeds } = await crew();
    party();
    expect(a.x.act('hunt', 'start', 3)).toBe(true);
    expect(view(b, 'hunt').call.text).toBe('Han started a scavenger hunt: 3 places');
    pass(5000);
    const places = view(b, 'hunt').hunt.places.map((p) => p.where);
    expect(places).not.toContain(BREE);
    c.setProfile({ where: places[0] });
    for (const where of places) b.setProfile({ where });
    pass(1000);
    for (const client of [a, b, c]) {
      const last = view(client, 'hunt').last;
      expect(last.winner).toBe(RICK);
      expect(last.board.map((r) => [r.name, r.count])).toEqual([['Rick', 3], ['Morty', 1], ['Han', 0]]);
    }
    expect(view(b, 'hunt').call.text).toBe('You won the hunt');
    expect(feeds.b.filter((f) => f.startsWith('Found'))).toHaveLength(3);
  });

  it('a ping: over the pinger wherever they’re drawn, and a way to them from elsewhere', async () => {
    const { a, b, c, party, view } = await crew();
    party();
    c.setProfile({ where: '/hogwarts' });
    expect(a.x.act('ping', 'ping', 1)).toBe(true);
    expect(b.quip(HAN)).toBe('Meet here');
    expect(a.quip(HAN)).toBe('Meet here');
    expect(view(b, 'ping').call).toBeNull();
    expect(view(c, 'ping').call).toMatchObject({ text: 'Han: meet here · Bree', acts: [{ label: 'Go', go: BREE, goId: HAN }, { label: 'Not now' }] });
  });

  it('a ping isn’t heard by a stranger, and a quick-chat line shows over it', async () => {
    const { a, b, c, view } = await crew();
    a.party.invite(RICK);
    b.party.accept(HAN);
    a.x.act('ping', 'ping', 0);
    expect(b.quip(HAN)).toBe('Look here');
    expect(c.quip(HAN)).toBeNull();
    expect(view(c, 'ping').active).toBe(false);
    a.party.quip(0);
    expect(b.quip(HAN)).toBe('Hello');
  });

  it('tag: started in a world, passed on by getting close, labelled over whoever is it', async () => {
    const { a, b, c, pass, view, feeds } = await crew();
    const spot = { [HAN]: 0, [RICK]: 10, [MORTY]: 30 };
    for (const [client, id] of [[a, HAN], [b, RICK], [c, MORTY]]) client.x.sense({ near: (other) => Math.abs(spot[id] - spot[other]) });
    expect(a.x.act('tag', 'start')).toBe(true);
    for (const client of [a, b, c]) expect(client.quip(HAN)).toBe('It');
    expect(view(c, 'tag').chip).toBe('Han is it');
    pass(2000);
    expect(view(a, 'tag').chip).toBe('You’re it');
    spot[HAN] = 9;
    pass(1000);
    for (const client of [a, b, c]) expect(client.quip(RICK)).toBe('It');
    expect(a.quip(HAN)).toBeNull();
    expect(view(b, 'tag').chip).toBe('You’re it');
    expect(feeds.c).toContain('Rick is it');
  });

  it('tag isn’t heard from another place, and ends when whoever is it leaves', async () => {
    const { a, b, c, pass, view } = await crew();
    for (const client of [a, b, c]) client.x.sense({ near: () => 50 });
    c.setProfile({ where: '/hogwarts' });
    a.x.act('tag', 'start');
    expect(view(b, 'tag').active).toBe(true);
    expect(view(c, 'tag').active).toBe(false);
    a.setProfile({ where: '/earth' });
    pass(1000);
    expect(view(b, 'tag').active).toBe(false);
    expect(view(a, 'tag').active).toBe(false);
  });

  it('says only what a pack’s wire holds: ids, numbers and places, on its own action', async () => {
    const { a, b, c, bus, party, pass } = await crew();
    party();
    for (const client of [a, b, c]) client.x.sense({ near: () => 1 });
    a.x.act('hunt', 'start', 3);
    a.x.act('ready', 'ask', 'ready');
    a.x.act('ping', 'ping', 2);
    a.x.act('tag', 'start');
    pass(8000);
    const words = bus.sent.filter((m) => m.ns.startsWith('x-'));
    expect(new Set(words.map((m) => m.ns))).toEqual(new Set(['x-hunt', 'x-ready', 'x-ping', 'x-tag']));
    for (const m of words) expect(JSON.stringify(m.data)).not.toMatch(/Han|Rick|Morty/);
  });

  it('stops with the link', async () => {
    const { a, b, party, pass, view } = await crew();
    party();
    a.x.act('ready', 'ask', 'ready');
    a.leave();
    expect(a.x.act('ready', 'ask', 'ready')).toBe(false);
    pass(40000);
    expect(view(b, 'ready').active).toBe(false);
  });
});

// (two browsers on the fake relays, online-check.mjs --crew: the gunner's
// ask for the controls was turned away by the link, the pack's manifest
// leaving `swap` out of its actions, so neither C nor a check could swap)
describe('two to a ship, through the whole client', () => {
  it('seats a mate on the gun, and changes seats when the gunner asks for the controls', async () => {
    const bus = createBus();
    let t = 1000;
    const [a, b] = [['Han', HAN], ['Rick', RICK]].map(([name, id]) => createClient({ name, where: '/universe', load: bus.load(id), now: () => t, party: createPartyStore() }));
    await flush();
    bus.meet();
    a.party.invite(RICK);
    b.party.accept(HAN);
    const seat = (client) => client.snapshot().x.find((x) => x.id === 'crew').view.seat;
    for (const [client, kind] of [[a, 'falcon'], [b, 'cruiser']]) client.x.act('crew', 'kit', { flying: true, kind });
    expect(a.x.act('crew', 'offer', RICK)).toBe(true);
    expect(b.x.act('crew', 'answer', true)).toBe(true);
    expect([seat(a).role, seat(b).role]).toEqual(['pilot', 'gunner']);
    // the gunner asks for the controls; the pilot hands over
    expect(b.x.act('crew', 'swap')).toBe(true);
    expect(seat(a).swap).toBe('asked');
    expect(a.x.act('crew', 'swap', true)).toBe(true);
    expect([seat(a)?.role, seat(b)?.role]).toEqual(['gunner', 'pilot']);
  });
});
