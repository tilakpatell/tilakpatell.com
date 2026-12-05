import { describe, expect, it } from 'vitest';
import { ASK_REACH, TITLES, init, nearby, read, step, view } from './rules';

const ME = { id: 'a'.repeat(10), name: 'Alpha' };
const YOU = { id: 'b'.repeat(10), name: 'Bravo' };
const ctx = (o = {}) => ({ now: 1000, me: { ...ME, where: '/hogwarts' }, peers: [{ id: YOU.id, name: YOU.name, where: '/hogwarts', mate: false, ally: false }], party: null, rand: () => 0.5, near: () => 4, sensed: true, ...o });
const act = (state, name, args = [], c = ctx()) => step(state, { type: 'act', name, args }, c);
const kitted = (k = []) => act(init(), 'kit', [{ k, night: false }]).state;

describe('the wire', () => {
  it('reads what it knows and clamps it, and turns the rest away', () => {
    expect(read({ t: 'ask', n: 5, to: YOU.id, k: ['fulgur', 'lumos', 'fulgur', 'murus', 'finite', 'mutesco'] })).toEqual({ t: 'ask', n: 5, to: YOU.id, k: ['fulgur', 'murus', 'finite'], h: null });
    expect(read({ t: 'c', n: 5, i: 2, s: 'stupefy', r: 1, ms: 1234.4 })).toEqual({ t: 'c', n: 5, i: 2, s: 'stupefy', r: 1, ms: 1234 });
    expect(read({ t: 'c', n: 5, i: 2, s: 'lumos', r: 1, ms: 1 })).toBeNull();
    expect(read({ t: 'c', n: 5, i: 0, s: 'stupefy', r: 1, ms: 1 })).toBeNull();
    expect(read({ t: 'm', n: 5, b: 'a2.0', h: 'hit', r: 1, ms: 9 })).toMatchObject({ b: 'a2.0', h: 'hit' });
    expect(read({ t: 'm', n: 5, b: 'z2.0', h: 'hit', r: 1, ms: 9 })).toBeNull();
    expect(read({ t: 'm', n: 5, b: 'a2.0', h: 'won', r: 1, ms: 9 })).toBeNull();
    expect(read({ t: 'go', n: 5, s: 77, night: 1 })).toEqual({ t: 'go', n: 5, s: 77, night: true });
    expect(read({ t: 'ti', title: TITLES[0] })).toEqual({ t: 'ti', title: 'Duellist' });
    expect(read({ t: 'ti', title: 'Minister for Magic' })).toBeNull();
    for (const junk of [null, 1, 'go', [], { t: 'ask', n: 1 }, { t: 'yes' }, { n: 3 }]) expect(read(junk)).toBeNull();
  });
});

describe('a challenge', () => {
  it('only at Hogwarts, with the world’s kit, to someone within reach', () => {
    expect(act(init(), 'ask', [YOU.id]).state).toEqual(init());
    const s = kitted();
    expect(act(s, 'ask', [YOU.id], ctx({ near: () => ASK_REACH + 1 })).state.duel).toBeNull();
    expect(act(s, 'ask', [YOU.id], ctx({ me: { ...ME, where: '/middle-earth/bree' } })).state.duel).toBeNull();
    // (a pilot blocked, or not here: the link never lists them, so there's no one to ask)
    expect(act(s, 'ask', [YOU.id], ctx({ peers: [] })).state.duel).toBeNull();
    const out = act(s, 'ask', [YOU.id]);
    expect(out.state.duel).toMatchObject({ phase: 'asking', role: 'a', foe: { id: YOU.id } });
    expect(out.send[0]).toMatchObject({ to: YOU.id, data: { t: 'ask', to: YOU.id } });
  });
  it('heard: a call with Accept and Decline; only one meant for you, from someone here', () => {
    const s = kitted();
    const from = { id: YOU.id, name: 'Bravo', where: '/hogwarts', mate: false, ally: false };
    const heard = step(s, { type: 'msg', msg: { t: 'ask', n: 9, to: ME.id, k: [] }, from }, ctx()).state;
    const v = view(heard, ctx());
    expect(v.call.text).toBe('Bravo challenges you to a duel');
    expect(v.call.acts.map((a) => a.label)).toEqual(['Accept', 'Decline']);
    expect(step(s, { type: 'msg', msg: { t: 'ask', n: 9, to: 'c'.repeat(10), k: [] }, from }, ctx()).state.invite).toBeNull();
    expect(step(s, { type: 'msg', msg: { t: 'ask', n: 9, to: ME.id, k: [] }, from: { ...from, where: '/universe' } }, ctx()).state.invite).toBeNull();
    // (Decline says no; the call goes)
    const no = act(heard, 'answer', [false]);
    expect(no.send[0].data).toEqual({ t: 'no', n: 9 });
    expect(view(no.state, ctx()).call).toBeNull();
  });
});

describe('what the GUI shows', () => {
  it('who is near enough, or why no one is', () => {
    expect(nearby(ctx())).toEqual([{ id: YOU.id, name: 'Bravo', d: 4 }]);
    expect(view(init(), ctx()).need).toMatch(/Only at Hogwarts/);
    expect(view(kitted(), ctx({ near: () => null })).need).toMatch(/No one near enough/);
    expect(view(kitted(), ctx()).need).toBeNull();
  });
  it('a title over whoever said one, kept until they go', () => {
    const s = step(kitted(), { type: 'msg', msg: { t: 'ti', title: 'Champion' }, from: { id: YOU.id, name: 'Bravo' } }, ctx()).state;
    expect(view(s, ctx()).labels).toEqual({ [YOU.id]: 'Champion' });
    expect(view(step(s, { type: 'gone', id: YOU.id }, ctx()).state, ctx()).labels).toBeNull();
  });
  it('your own title is said when it’s new, and every so often after', () => {
    const s = act(init(), 'kit', [{ k: [], title: 'Duellist' }]);
    expect(s.send).toEqual([{ data: { t: 'ti', title: 'Duellist' } }]);
    expect(step(s.state, { type: 'tick' }, ctx({ now: 5000 })).send ?? []).toEqual([]);
    expect(step(s.state, { type: 'tick' }, ctx({ now: 30000 })).send).toEqual([{ data: { t: 'ti', title: 'Duellist' } }]);
  });
});


describe('a house', () => {
  it('is one of the four or nothing on the wire, and travels with the challenge and the answer', () => {
    expect(read({ t: 'ask', n: 5, to: YOU.id, k: [], h: 'slytherin' }).h).toBe('slytherin');
    expect(read({ t: 'ask', n: 5, to: YOU.id, k: [], h: 'durmstrang' }).h).toBeNull();
    expect(read({ t: 'yes', n: 5, k: [], h: { darkCost: 0 } }).h).toBeNull();
    const s = act(init(), 'kit', [{ k: [], house: 'ravenclaw' }]).state;
    expect(act(s, 'ask', [YOU.id]).send[0].data.h).toBe('ravenclaw');
    expect(act(s, 'ask', [YOU.id]).state.duel.houses).toEqual({ a: 'ravenclaw', b: null });
  });
});

describe('a duel seen by those standing by', () => {
  const C = { id: 'c'.repeat(10), name: 'Charlie', where: '/hogwarts', mate: false, ally: false };
  const D = 'd'.repeat(10);
  it('a cast goes to the whole place, naming who it is cast at, and is read with it', () => {
    const asked = act(kitted(), 'ask', [YOU.id]).state;
    const from = { id: YOU.id, name: YOU.name, where: '/hogwarts', mate: false, ally: false };
    const on = step(asked, { type: 'msg', msg: { t: 'yes', n: asked.duel.n, k: [], h: null }, from }, ctx()).state;
    expect(on.duel.phase).toBe('on');
    const out = act(on, 'cast', ['stupefy'], ctx({ now: on.duel.start + 500 }));
    expect(out.send).toHaveLength(1);
    expect(out.send[0].to).toBeUndefined();
    expect(out.send[0].data).toMatchObject({ t: 'c', s: 'stupefy', w: YOU.id });
    expect(read(out.send[0].data)).toMatchObject({ t: 'c', w: YOU.id });
    // (an older wand's cast, with no one named, still reads)
    expect(read({ t: 'c', n: 5, i: 2, s: 'stupefy', r: 1, ms: 1 }).w).toBeUndefined();
  });
  it('a bystander keeps the bolt a moment as something seen, and nothing of the duel', () => {
    const s = kitted();
    const c = ctx({ peers: [C] });
    const heard = step(s, { type: 'msg', msg: { t: 'c', n: 3, i: 1, s: 'stupefy', r: 1, ms: 400, w: D }, from: C }, c).state;
    expect(heard.duel).toBeNull();
    expect(view(heard, c).seen).toEqual([{ key: `${C.id}:3:1`, from: C.id, to: D, spell: 'stupefy', at: 1000 }]);
    // (the same said twice is one bolt; one cast at you is the duel's, not a sight; one from elsewhere isn't seen)
    expect(step(heard, { type: 'msg', msg: { t: 'c', n: 3, i: 1, s: 'stupefy', r: 1, ms: 400, w: D }, from: C }, c).state.seen).toHaveLength(1);
    expect(step(s, { type: 'msg', msg: { t: 'c', n: 3, i: 1, s: 'stupefy', r: 1, ms: 400, w: ME.id }, from: C }, c).state.seen).toEqual([]);
    expect(step(s, { type: 'msg', msg: { t: 'c', n: 3, i: 1, s: 'stupefy', r: 1, ms: 400, w: D }, from: { ...C, where: '/universe' } }, c).state.seen).toEqual([]);
    // (let go once it has had time to land, or when its caster goes)
    expect(step(heard, { type: 'tick' }, ctx({ now: 6000, peers: [C] })).state.seen).toEqual([]);
    expect(step(heard, { type: 'gone', id: C.id }, ctx({ now: 1500, peers: [] })).state.seen).toEqual([]);
    expect(step(heard, { type: 'tick' }, ctx({ now: 1500, peers: [C] })).state.seen).toHaveLength(1);
  });
});
