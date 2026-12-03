import { describe, expect, it } from 'vitest';
import { actionOf, createExpansionLink } from './link';
import { defineExpansion, still } from './define';
import { createLimiter } from '../protocol';

// A pack that counts: `add` says { n } and adds it; a word from anyone in its
// scope adds theirs; a tick counts; `boom` throws. Its view labels whoever
// last spoke.
const counter = (over = {}) =>
  defineExpansion({
    id: 'count',
    name: 'Counter',
    blurb: 'Counts what it hears.',
    scope: 'room',
    rate: [1, 3],
    actions: ['add', 'boom', 'same', 'tell'],
    init: () => ({ total: 0, ticks: 0, last: null, events: [] }),
    read: (data) => (data && Number.isInteger(data.n) && data.n > 0 && data.n < 100 ? { n: data.n } : null),
    step(state, event, ctx) {
      if (event.type === 'act' && event.name === 'boom') throw new Error('boom');
      if (event.type === 'act' && event.name === 'same') return still(state);
      if (event.type === 'act' && event.name === 'tell') return { state, send: [{ data: { n: 1 }, to: event.args[0] }] };
      if (event.type === 'act') return { state: { ...state, total: state.total + event.args[0], last: ctx.me.id }, send: [{ data: { n: event.args[0] } }], feed: [{ text: `Added ${event.args[0]}`, tone: 'ally' }] };
      if (event.type === 'msg') return { state: { ...state, total: state.total + event.msg.n, last: event.from.id, near: ctx.near(event.from.id), sensed: ctx.sensed } };
      if (event.type === 'tick') return { state: { ...state, ticks: state.ticks + 1 } };
      return { state: { ...state, events: [...state.events, event.type + (event.id ? `:${event.id}` : '')] } };
    },
    view: (state) => ({ active: state.total > 0, chip: state.total ? `Total ${state.total}` : null, call: null, labels: state.last ? { [state.last]: 'Spoke' } : null, state }),
    panel: () => Promise.resolve({ default: () => null }),
    ...over,
  });

// client.js's side, as the link sees it: its peers, its admit, and the room's actions
function rig({ list = [counter()], party = null, where = '/bree' } = {}) {
  let t = 1000;
  const self = { id: 'me', name: 'Me', where };
  const peers = new Map();
  const sent = [];
  const feed = [];
  const events = [];
  const actions = {};
  const allowed = createLimiter({ x: [50, 50] });
  const admit = (kind, id) => {
    const p = peers.get(id);
    return p && !p.blocked && allowed.allow(kind, t) ? p : null;
  };
  const link = createExpansionLink({ self, peers, party: () => party, feed: (text, tone) => feed.push({ text, tone }), emit: (e) => events.push(e), now: () => t, rand: () => 0.5, list });
  const action = (ns) => {
    const a = { onMessage: null, send: (data, opts) => (sent.push({ ns, data, to: opts?.target ?? null }), Promise.resolve()) };
    actions[ns] = a;
    return a;
  };
  const meet = (id, more = {}) => peers.set(id, { id, name: id.toUpperCase(), where, mate: false, ally: 'none', blocked: false, ...more });
  const hear = (id, data, ns = actionOf('count')) => actions[ns].onMessage(data, { peerId: id });
  const state = () => link.snapshot()[0].view.state;
  return { link, self, peers, sent, feed, events, actions, action, admit, meet, hear, state, wire: () => link.wire({ action, admit }), pass: (ms) => (t += ms) };
}

describe('the expansion link', () => {
  it('makes an action a pack, named for it', () => {
    const r = rig();
    r.wire();
    expect(Object.keys(r.actions)).toEqual(['x-count']);
  });

  it('carries out what an act answers: the state, the word, the feed, and says so', () => {
    const r = rig();
    r.wire();
    expect(r.link.act('count', 'add', 4)).toBe(true);
    expect(r.state().total).toBe(4);
    expect(r.sent).toEqual([{ ns: 'x-count', data: { n: 4 }, to: null }]);
    expect(r.feed).toEqual([{ text: 'Added 4', tone: 'ally' }]);
    expect(r.events).toEqual([{ type: 'x', id: 'count' }]);
  });

  it('sends to one pilot when the rules say whom', () => {
    const r = rig();
    r.wire();
    expect(r.link.act('count', 'tell', 'bob')).toBe(true);
    expect(r.sent[0].to).toBe('bob');
  });

  it('takes no act it doesn’t know, none before the room’s there, and none that changes nothing', () => {
    const r = rig();
    expect(r.link.act('count', 'add', 1)).toBe(false);
    r.wire();
    expect(r.link.act('count', 'steal', 1)).toBe(false);
    expect(r.link.act('other', 'add', 1)).toBe(false);
    expect(r.link.act('count', 'same')).toBe(false);
    expect(r.events).toEqual([]);
  });

  it('hands a pilot’s word to the rules with who said it', () => {
    const r = rig();
    r.wire();
    r.meet('bob');
    r.hear('bob', { n: 3 });
    expect(r.state().total).toBe(3);
    expect(r.state().last).toBe('bob');
    expect(r.link.labelOf('bob')).toBe('Spoke');
    expect(r.link.labelOf('carol')).toBeNull();
  });

  it('lets nothing in from a pilot unknown, blocked, nameless, or yourself', () => {
    const r = rig();
    r.wire();
    r.hear('ghost', { n: 3 });
    r.meet('bob', { blocked: true });
    r.hear('bob', { n: 3 });
    r.meet('carol', { name: null });
    r.hear('carol', { n: 3 });
    r.meet('me');
    r.hear('me', { n: 3 });
    expect(r.state().total).toBe(0);
  });

  it('lets nothing in that the pack can’t read', () => {
    const r = rig();
    r.wire();
    r.meet('bob');
    for (const junk of [null, 'hello', { n: 'x' }, { n: 1000 }, [1]]) r.hear('bob', junk);
    expect(r.state().total).toBe(0);
  });

  it('holds each pilot to the pack’s rate, apart from the others', () => {
    const r = rig();
    r.wire();
    r.meet('bob');
    r.meet('carol');
    for (let i = 0; i < 10; i++) r.hear('bob', { n: 1 });
    expect(r.state().total).toBe(3);
    r.hear('carol', { n: 1 });
    expect(r.state().total).toBe(4);
    r.pass(2000);
    r.hear('bob', { n: 1 });
    expect(r.state().total).toBe(5);
  });

  it('sends no more of a pack than its rate', () => {
    const r = rig();
    r.wire();
    for (let i = 0; i < 10; i++) r.link.act('count', 'add', 1);
    expect(r.sent).toHaveLength(3);
  });

  it.each([
    ['party', { mate: true }, { id: 'p1' }, true],
    ['party', { mate: true }, null, false],
    ['party', { ally: 'ally' }, { id: 'p1' }, false],
    ['mates', { ally: 'ally' }, null, true],
    ['mates', { mate: true }, null, true],
    ['mates', {}, null, false],
    ['place', { where: '/bree' }, null, true],
    ['place', { where: '/moria' }, null, false],
    ['room', { where: '/moria' }, null, true],
  ])('a %s pack hears %j with party %j: %s', (scope, who, party, heard) => {
    const r = rig({ list: [counter({ scope })], party });
    r.wire();
    r.meet('bob', who);
    r.hear('bob', { n: 2 });
    expect(r.state().total).toBe(heard ? 2 : 0);
  });

  it('a place pack hears no one while you’re nowhere', () => {
    const r = rig({ list: [counter({ scope: 'place' })], where: null });
    r.wire();
    r.meet('bob', { where: null });
    r.hear('bob', { n: 2 });
    expect(r.state().total).toBe(0);
  });

  it('tells every pack of a tick, a hello, a going and a change of your own', () => {
    const r = rig();
    r.wire();
    r.link.tick();
    r.link.peer('bob');
    r.link.gone('bob');
    r.link.self();
    expect(r.state().ticks).toBe(1);
    expect(r.state().events).toEqual(['peer:bob', 'gone:bob', 'self']);
  });

  it('pokes one pack', () => {
    const other = counter({ id: 'other' });
    const r = rig({ list: [counter(), other] });
    r.wire();
    r.link.poke('other');
    const [a, b] = r.link.snapshot();
    expect(a.view.state.ticks).toBe(0);
    expect(b.view.state.ticks).toBe(1);
  });

  it('asks the last world in how far off someone is, and none once it’s out', () => {
    const r = rig();
    r.wire();
    r.meet('bob');
    r.hear('bob', { n: 1 });
    expect(r.state().near).toBeNull();
    expect(r.state().sensed).toBe(false);
    const off = r.link.sense({ near: (id) => (id === 'bob' ? 2 : Infinity) });
    r.hear('bob', { n: 1 });
    expect(r.state().near).toBe(2);
    expect(r.state().sensed).toBe(true);
    off();
    r.hear('bob', { n: 1 });
    expect(r.state().near).toBeNull();
  });

  it('snapshots each pack as plain values', () => {
    const r = rig();
    r.wire();
    r.link.act('count', 'add', 2);
    const [x] = r.link.snapshot();
    expect(x).toMatchObject({ id: 'count', name: 'Counter', blurb: 'Counts what it hears.', scope: 'room' });
    expect(x.view).toMatchObject({ active: true, chip: 'Total 2' });
    expect(r.link.labelOf('me')).toBe('Spoke');
  });

  it('survives a pack that throws, and the others go on', () => {
    const r = rig({ list: [counter({ read: () => { throw new Error('bad read'); } }), counter({ id: 'other' })] });
    r.wire();
    r.meet('bob');
    expect(r.link.act('count', 'boom')).toBe(false);
    expect(() => r.hear('bob', { n: 1 })).not.toThrow();
    r.hear('bob', { n: 1 }, 'x-other');
    expect(r.link.snapshot()[1].view.state.total).toBe(1);
  });

  it('does nothing once it’s disposed', () => {
    const r = rig();
    r.wire();
    r.meet('bob');
    const hear = r.actions['x-count'].onMessage;
    r.link.dispose();
    hear({ n: 1 }, { peerId: 'bob' });
    r.link.tick();
    expect(r.link.act('count', 'add', 1)).toBe(false);
    expect(r.state().total).toBe(0);
    expect(r.actions['x-count'].onMessage).toBeNull();
  });
});
