// Two students duelling, each browser its own pack, words between them on a
// bus that can be slow, say things twice or lose them, and each side's world
// telling its pack when the other's bolts reach it. The liars, the laggers,
// the duplicators and the leavers are here; ./rules.test.js has the rest.
import { describe, expect, it } from 'vitest';
import { LAG_MS, QUIET_MS, STRIKES, flightMs, init, read, step, view } from './rules';
import { seeded } from '../../../../../lib/seeded';

const WHERE = '/hogwarts';
const ALPHA = { id: 'a'.repeat(12), name: 'Alpha' };
const BRAVO = { id: 'b'.repeat(12), name: 'Bravo' };

function bus({ lag = 120, dup = false, drop = () => false, seed = 7, mute = null, kits = {} } = {}) {
  let now = 1000;
  const rand = seeded(seed);
  const queue = [];
  const sides = [ALPHA, BRAVO].map((me) => ({ me, state: init(), feed: [], world: true }));
  const other = (s) => sides.find((x) => x !== s);
  const ctxOf = (s, where = WHERE) => ({ now, me: { ...s.me, where }, peers: [{ id: other(s).me.id, name: other(s).me.name, where: WHERE, mate: false, ally: false }], party: null, rand, near: () => 3, sensed: true });
  const take = (s, out) => {
    if (!out) return;
    if (out.state) s.state = out.state;
    for (const f of out.feed ?? []) s.feed.push(f.text);
    for (const item of out.send ?? []) {
      if (mute === s) continue;
      const to = item.to ? sides.find((x) => x.me.id === item.to) : other(s);
      const m = { at: now + lag, to, from: s, data: JSON.parse(JSON.stringify(item.data)) };
      if (!drop(m)) queue.push(m);
      if (dup) queue.push({ ...m, at: m.at + 40 });
    }
  };
  const run = (s, ev) => take(s, step(s.state, ev, ctxOf(s)));
  const act = (s, name, ...args) => run(s, { type: 'act', name, args });
  const hear = (s, data, from = other(s).me) => {
    const msg = read(data);
    if (msg) run(s, { type: 'msg', msg, from: { ...from, where: WHERE, mate: false, ally: false } });
  };
  const v = (s) => view(s.state, ctxOf(s));
  let tick = 0;
  const pass = (ms, each = null) => {
    for (let left = ms; left > 0; left -= 16) {
      now += 16;
      queue.sort((a, b) => a.at - b.at);
      while (queue.length && queue[0].at <= now) {
        const m = queue.shift();
        hear(m.to, m.data, m.from.me);
      }
      if ((tick += 16) >= 1000) {
        tick = 0;
        for (const s of sides) run(s, { type: 'tick' });
      }
      for (const s of sides) {
        const d = v(s).duel;
        if (!s.world || d?.phase !== 'on') continue;
        for (const b of d.bolts) if (!b.mine && now - d.start >= b.ms + flightMs(b.spell)) act(s, 'arrive', b.key);
      }
      each?.();
    }
  };
  const [a, b] = sides;
  act(a, 'kit', kits.a ?? { k: [], night: false });
  act(b, 'kit', kits.b ?? { k: [], night: false });
  return { a, b, act, hear, pass, v, queue, now: () => now };
}

// A asks B, B accepts, three seconds to wands up
function begin(o = {}) {
  const w = bus(o);
  w.act(w.a, 'ask', BRAVO.id);
  w.pass((o.lag ?? 120) + 300);
  w.act(w.b, 'answer', true);
  w.pass(3600 + 2 * (o.lag ?? 120));
  return w;
}
// a duellist who casts whatever is ready, the wheel's attacks, as fast as they may
const fire = (w, s, spells = ['expelliarmus', 'stupefy']) => () => {
  for (const id of spells) w.act(s, 'cast', id);
};

describe('a duel between two browsers', () => {
  it('one who only fires beats one who never lifts a wand, and both read the same result', () => {
    const w = begin();
    expect(w.v(w.a).duel.phase).toBe('on');
    w.pass(30000, fire(w, w.a));
    const [ra, rb] = [w.v(w.a), w.v(w.b)];
    expect(ra.result).toMatchObject({ won: true, foe: 'Bravo', score: '2–0', dark: false, unbroken: true });
    expect(rb.result).toMatchObject({ won: false, foe: 'Alpha', score: '0–2' });
    expect(w.a.feed).toContain('You beat Bravo at a duel, 2–0');
    expect(w.b.feed).toContain('Alpha beat you at a duel, 0–2');
  });
  it('two who both fire and shield agree on every round, over many duels', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const w = begin({ seed, kits: { a: { k: ['fulgur', 'vinculum'], night: true }, b: { k: ['murus', 'finite'] } } });
      // (shields now and then: a duellist pressing keys)
      w.a.state = { ...w.a.state, kit: { ...w.a.state.kit } };
      let n = 0;
      w.pass(60000, () => {
        n++;
        if (n % 37 === 0) w.act(w.b, 'cast', 'protego');
        if (n % 53 === 0) w.act(w.b, 'cast', 'murus');
        if (n % 41 === 0) w.act(w.a, 'cast', 'protego');
        fire(w, w.a, ['fulgur', 'vinculum', 'expelliarmus'])();
        fire(w, w.b, ['stupefy', 'finite'])();
      });
      const [ra, rb] = [w.v(w.a).result, w.v(w.b).result];
      expect(ra, `seed ${seed}`).toBeTruthy();
      expect(rb, `seed ${seed}`).toBeTruthy();
      expect(ra.won).toBe(!rb.won);
      expect(ra.score.split('–').reverse().join('–')).toBe(rb.score);
      expect(ra.dark).toBe(true);
    }
  });
  it('two hit at the same moment: one round, the same one for both, to whoever was hit second', () => {
    for (const lag of [60, 400, 1100]) {
      const w = begin({ lag });
      w.act(w.a, 'cast', 'stupefy');
      w.act(w.b, 'cast', 'stupefy');
      w.pass(9000);
      const [da, db] = [w.v(w.a).duel, w.v(w.b).duel];
      expect(da.wins.me + da.wins.foe, `lag ${lag}`).toBe(1);
      expect(da.wins).toEqual({ me: db.wins.foe, foe: db.wins.me });
    }
  });
  it('a slow relay and words said twice change nothing', () => {
    const w = begin({ lag: 900, dup: true });
    w.pass(40000, fire(w, w.a));
    expect(w.a.state.duel.strikes).toBe(0);
    expect(w.v(w.a).result).toMatchObject({ won: true, score: '2–0' });
    expect(w.v(w.b).result).toMatchObject({ won: false });
  });
});

describe('nothing without a yes', () => {
  it('a challenge unanswered or declined changes nothing for the one asked', () => {
    const w = bus();
    w.act(w.a, 'ask', BRAVO.id);
    w.pass(300);
    expect(w.v(w.b).call.text).toBe('Alpha challenges you to a duel');
    // (casting, and words of a duel never accepted, do nothing)
    w.act(w.b, 'cast', 'stupefy');
    w.hear(w.b, { t: 'go', n: w.a.state.duel.n, s: 5, night: false });
    expect(w.b.state.duel).toBeNull();
    w.act(w.b, 'answer', false);
    w.pass(300);
    expect(w.a.state.duel).toBeNull();
    expect(w.a.feed).toContain('Bravo declined');
    // (and one never answered is gone after twenty seconds)
    w.act(w.a, 'ask', BRAVO.id);
    w.pass(25000);
    expect(w.v(w.b).call).toBeNull();
  });
});

describe('the liars', () => {
  it('one who never admits a hit is out after a few strikes, with no result for anyone', () => {
    const w = begin();
    w.b.world = false; // (Bravo's browser never tells its pack a bolt arrived)
    w.pass(60000, fire(w, w.a));
    expect(w.v(w.a).result).toBeNull();
    expect(w.a.state.duel).toBeNull();
    expect(w.a.feed.at(-1)).toMatch(/isn’t answering|isn’t playing fair/);
  });
  it('a shield claimed that was never up is not believed', () => {
    const w = begin();
    w.b.world = false;
    w.act(w.a, 'cast', 'stupefy');
    const bolt = w.v(w.a).duel.bolts[0];
    w.pass(LAG_MS);
    const ms = bolt.ms + flightMs('stupefy');
    w.hear(w.a, { t: 'm', n: w.a.state.duel.n, b: bolt.key, h: 'blocked', r: 1, ms });
    expect(w.a.state.duel.strikes).toBe(1);
    expect(w.v(w.a).duel.wins).toEqual({ me: 0, foe: 0 });
    // (the truth, then: it hit)
    w.hear(w.a, { t: 'm', n: w.a.state.duel.n, b: bolt.key, h: 'hit', r: 1, ms });
    w.pass(4000);
    expect(w.v(w.a).duel.wins).toEqual({ me: 1, foe: 0 });
    // (and said again, it's the same answer: no strike, no second round)
    w.hear(w.a, { t: 'm', n: w.a.state.duel.n, b: bolt.key, h: 'hit', r: 1, ms });
    expect(w.a.state.duel.strikes).toBe(1);
  });
  it('a cast they may not make (not carried, cooling, from the future, out of order) is a strike, and enough of them end it', () => {
    const w = begin();
    const n = w.a.state.duel.n;
    const at = () => w.now() - w.a.state.duel.start;
    w.hear(w.a, { t: 'c', n, i: 1, s: 'fulgur', r: 1, ms: at() });
    expect(w.a.state.duel.strikes).toBe(1);
    w.hear(w.a, { t: 'c', n, i: 2, s: 'stupefy', r: 1, ms: at() });
    w.hear(w.a, { t: 'c', n, i: 3, s: 'stupefy', r: 1, ms: at() });
    expect(w.a.state.duel.strikes).toBe(2);
    w.hear(w.a, { t: 'c', n, i: 4, s: 'expelliarmus', r: 1, ms: at() + 60000 });
    expect(w.a.state.duel.strikes).toBe(3);
    expect(STRIKES).toBe(4);
    w.hear(w.a, { t: 'c', n, i: 5, s: 'expelliarmus', r: 1, ms: 0 });
    expect(w.a.state.duel).toBeNull();
    expect(w.v(w.a).result).toBeNull();
  });
  it('someone else’s words about the duel, or a repeat, are dropped', () => {
    const w = begin();
    const n = w.a.state.duel.n;
    const stranger = { id: 'c'.repeat(12), name: 'Charlie' };
    w.hear(w.a, { t: 'bye', n }, stranger);
    w.hear(w.a, { t: 'm', n, b: 'a1.0', h: 'hit', r: 1, ms: 100 }, stranger);
    expect(w.a.state.duel.phase).toBe('on');
    expect(w.a.state.duel.strikes).toBe(0);
    w.act(w.b, 'cast', 'stupefy');
    const c = { t: 'c', n, i: 1, s: 'stupefy', r: 1, ms: w.now() - w.b.state.duel.start };
    w.pass(200);
    const before = JSON.stringify(w.a.state.duel.ledger);
    w.hear(w.a, c);
    expect(JSON.stringify(w.a.state.duel.ledger)).toBe(before);
  });
  it('junk from the wire never reaches the rules, and never throws', () => {
    const rand = seeded(3);
    const junk = () => [null, 3, 'x', [], { t: 'c' }, { t: 'c', n: 1, i: -1 }, { t: 'm', n: 1, b: '../x', h: 'hit' }, { t: 'ask', n: 2 ** 40, to: 'x' }, { t: 'ti', title: 'Headmaster' }, { t: 'go', n: 1, s: 'seed' }][Math.floor(rand() * 10)];
    for (let i = 0; i < 200; i++) expect(read(junk())).toBeNull();
    const w = begin();
    const n = w.a.state.duel.n;
    for (let i = 0; i < 50; i++) w.hear(w.a, { t: ['c', 'm', 'hb', 'go', 'yes'][i % 5], n, i: i + 1, s: 'stupefy', r: 1 + (i % 3), ms: i * 300, b: `b${i}.0`, h: 'hit', k: ['x'] });
    expect(['on', undefined]).toContain(w.a.state.duel?.phase);
  });
});

describe('the leavers', () => {
  it('one who goes quiet ends it for the other, with no result', () => {
    const w = begin();
    w.b.world = false;
    // (Bravo's words stop: everything Bravo says is lost from here)
    w.queue.length = 0;
    const stop = w.b;
    stop.state = { ...stop.state };
    w.pass(QUIET_MS + 3000, () => {
      w.queue.splice(0, w.queue.length, ...w.queue.filter((m) => m.from !== w.b));
    });
    expect(w.a.state.duel).toBeNull();
    expect(w.a.feed.at(-1)).toMatch(/gone quiet|isn’t answering/);
  });
  it('one who leaves says so, and the other reads it', () => {
    const w = begin();
    w.act(w.b, 'stop');
    w.pass(300);
    expect(w.a.state.duel).toBeNull();
    expect(w.a.feed).toContain('Bravo left the duel');
  });
});
