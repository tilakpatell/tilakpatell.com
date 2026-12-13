import { describe, expect, it } from 'vitest';
import { CAST_KEY, CAST_LIMITS, capEvents, createLedger, readSave } from './ledger';

const disk = (initial = null) => {
  let value = initial;
  const writes = [];
  return { writes, getItem: () => value, setItem: (key, next) => { writes.push([key, next]); value = next; } };
};
const clock = (start = 1000) => { let t = start; const f = () => t; f.tick = (d = 1) => (t += d); return f; };
const hunter = { seed: 's1', people: 'rime', role: 'ace' };

describe('the ledger: who you have met, a universe at a time', () => {
  it('saves at tp-cast-v1 with the design’s caps', () => {
    expect(CAST_KEY).toBe('tp-cast-v1');
    expect(CAST_LIMITS).toMatchObject({ people: 64, universes: 8, bytes: 200000, events: 12 });
  });

  it('promotes on notice: nobody is saved until something happens between you', () => {
    const d = disk();
    const l = createLedger({ storage: d, universe: 'tilakverse', now: clock() });
    expect(l.get('rime:a')).toBe(null);
    expect(l.flush()).toBe(true);
    expect(d.writes).toHaveLength(0);
    const r = l.notice('rime:a', hunter, { type: 'shot', place: 'R:1,2' });
    expect(r).toMatchObject({ id: 'rime:a', seed: 's1', people: 'rime', role: 'ace', status: 'alive', tally: { shot: 1, met: 0 } });
    expect(r.events[0]).toMatchObject({ type: 'shot', t: 1000, place: 'R:1,2', by: 'you' });
  });

  it('batches writes and restores a fresh visit, the tally in npcRules’ shape', () => {
    const d = disk();
    const now = clock();
    const a = createLedger({ storage: d, universe: 'tilakverse', now });
    a.notice('rime:a', hunter, { type: 'met' });
    a.notice('rime:a', hunter, { type: 'fled', data: { how: 'outrun' } });
    a.update('rime:a', { due: { why: 'revenge' }, mark: 'burn' });
    a.tell({ type: 'duel', who: ['rime:a'], place: 'R:0,0' });
    expect(d.writes).toHaveLength(0);
    expect(a.flush()).toBe(true);
    expect(d.writes[0][0]).toBe(CAST_KEY);
    const b = createLedger({ storage: d, universe: 'tilakverse', now });
    expect(b.get('rime:a')).toEqual(a.get('rime:a'));
    expect(b.get('rime:a').tally).toEqual({ met: 1, shot: 0, grudge: 1, downed: 0, downedYou: 0, fled: 1 });
    expect(b.get('rime:a').due.why).toBe('revenge');
    expect(b.news()).toHaveLength(1);
    // a pocket universe is a ledger of its own in the same save
    const c = createLedger({ storage: d, universe: 'brine', now });
    expect(c.get('rime:a')).toBe(null);
    c.notice('lumen:b', { seed: 2, people: 'lumen' }, { type: 'spoke' });
    c.flush();
    expect(Object.keys(JSON.parse(d.writes.at(-1)[1]).universes).sort()).toEqual(['brine', 'tilakverse']);
    expect(createLedger({ storage: d, universe: 'tilakverse', now }).get('rime:a')).not.toBe(null);
  });

  it('keeps a record to twelve events, the least weighty dropped first', () => {
    const l = createLedger({ storage: disk(), universe: 'u', now: clock() });
    l.notice('a', {}, { type: 'downedYou', t: 1 });
    for (let i = 0; i < 30; i++) l.notice('a', {}, { type: 'shot', t: 10 + i });
    const r = l.get('a');
    expect(r.events).toHaveLength(12);
    expect(r.events[0].type).toBe('downedYou');
    expect(r.events.at(-1).t).toBe(39);
    expect(r.tally.shot).toBe(30);
    expect(capEvents([{ weight: 1, t: 1 }, { weight: 1, t: 2 }, { weight: 2, t: 0 }], 2)).toEqual([{ weight: 1, t: 2 }, { weight: 2, t: 0 }]);
  });

  it('keeps 64 people a universe, and never evicts someone with cause while another can go', () => {
    const now = clock();
    const l = createLedger({ storage: disk(), universe: 'u', now });
    l.notice('owed', {}, { type: 'fled' });
    l.update('owed', { due: { why: 'revenge' } });
    l.notice('killer', {}, { type: 'downedYou' });
    for (let i = 0; i < 100; i++) { now.tick(); l.notice(`p${i}`, {}, { type: 'shot' }); }
    expect(l.people()).toHaveLength(64);
    expect(l.has('owed')).toBe(true);
    expect(l.has('killer')).toBe(true);
    expect(l.has('p0')).toBe(false);
    expect(l.has('p99')).toBe(true);
  });

  it('keeps eight universes, the least recently visited going', () => {
    const d = disk();
    const now = clock();
    for (let i = 0; i < 10; i++) {
      now.tick(10);
      const l = createLedger({ storage: d, universe: `u${i}`, now });
      l.notice('a', {}, { type: 'met' });
      l.flush();
    }
    const saved = Object.keys(JSON.parse(d.writes.at(-1)[1]).universes);
    expect(saved).toHaveLength(8);
    expect(saved).not.toContain('u0');
    expect(saved).not.toContain('u1');
    expect(saved).toContain('u9');
  });

  it('stays within 200 KB, giving up other universes first', () => {
    const d = disk();
    const now = clock();
    const big = 'x'.repeat(60);
    for (let u = 0; u < 8; u++) {
      now.tick(10);
      const l = createLedger({ storage: d, universe: `u${u}`, now });
      for (let i = 0; i < 64; i++) for (let e = 0; e < 12; e++) l.notice(`${big}${i}`, { seed: big, home: big }, { type: 'shot', place: big, data: { note: big } });
      l.flush();
      expect(d.writes.at(-1)[1].length).toBeLessThanOrEqual(CAST_LIMITS.bytes);
    }
    const last = JSON.parse(d.writes.at(-1)[1]).universes;
    expect(Object.keys(last)).toContain('u7');
    expect(last.u7.people).toHaveLength(64);
  });

  it('drops a corrupt or oversized save without a throw', () => {
    const good = JSON.stringify({ v: 1, universes: { u: { seen: 1, clock: 0, news: [], people: [['a', { id: 'a', seed: '1', status: 'alive', power: 1, seen: 1, tally: {}, events: [], marks: [] }]] } } });
    expect(createLedger({ storage: disk(good), universe: 'u' }).has('a')).toBe(true);
    const bad = [
      '{broken', 'null', '[]', JSON.stringify({ v: 2, universes: {} }), JSON.stringify({ v: 1, universes: [] }),
      `${good.slice(0, -1)}${' '.repeat(CAST_LIMITS.bytes)}}`,
    ];
    for (const text of bad) {
      expect(() => createLedger({ storage: disk(text), universe: 'u' })).not.toThrow();
      expect(createLedger({ storage: disk(text), universe: 'u' }).people()).toEqual([]);
    }
    // a record with a number that is not finite is skipped, its neighbours kept
    const mixed = JSON.parse(good);
    mixed.universes.u.people.push(['b', { id: 'b', seed: '1', status: 'alive', power: 1, seen: 1, tally: { shot: 987654321 }, events: [], marks: [] }]);
    mixed.universes.u.people.push(['c', { id: 'c', seed: '1', status: 'undead', power: 1, seen: 1, tally: {}, events: [], marks: [] }]);
    mixed.universes.u.people.push(['__proto__', { id: '__proto__', seed: '1', status: 'alive', power: 1, seen: 1, tally: {}, events: [], marks: [] }]);
    const text = JSON.stringify(mixed).replace('987654321', '1e999');
    const l = createLedger({ storage: disk(text), universe: 'u' });
    expect(l.has('a')).toBe(true);
    expect(l.has('b')).toBe(false);
    expect(l.has('c')).toBe(false);
    expect({}.status).toBeUndefined();
    expect(readSave(undefined).size).toBe(0);
  });

  it('survives storage that refuses, in memory', () => {
    const refusing = { getItem: () => { throw new Error('no'); }, setItem: () => { throw new Error('full'); } };
    const l = createLedger({ storage: refusing, universe: 'u' });
    l.notice('a', {}, { type: 'met' });
    expect(l.flush()).toBe(false);
    expect(l.has('a')).toBe(true);
    const none = createLedger({ storage: null, universe: 'u' });
    none.notice('a', {}, { type: 'met' });
    expect(none.flush()).toBe(false);
  });

  it('writes only the person in the meeting', () => {
    const l = createLedger({ storage: disk(), universe: 'u', now: clock() });
    l.notice('a', {}, { type: 'met' });
    l.notice('b', {}, { type: 'met' });
    const before = l.get('b');
    l.notice('a', {}, { type: 'downed' });
    expect(l.get('a').status).toBe('dead');
    expect(l.get('b')).toEqual(before);
  });

  it('forgets one record when asked, and nobody else', () => {
    const d = disk();
    const l = createLedger({ storage: d, universe: 'u', now: clock() });
    l.notice('a', hunter, { type: 'met' });
    l.notice('b', hunter, { type: 'met' });
    expect(l.forget('a')).toBe(true);
    expect(l.forget('a')).toBe(false);
    l.flush();
    const back = createLedger({ storage: d, universe: 'u', now: clock() });
    expect(back.has('a')).toBe(false);
    expect(back.has('b')).toBe(true);
  });

  it('sets what a rule decided, and ignores what is not valid', () => {
    const l = createLedger({ storage: disk(), universe: 'u', now: clock() });
    l.notice('a', {}, { type: 'met' });
    l.update('a', { status: 'gone', power: 99, home: 'R:3,4', epithet: 'the Riveted' });
    l.update('a', { status: 'zombie', power: NaN, epithet: 'the Other' });
    expect(l.get('a')).toMatchObject({ status: 'gone', power: 10, home: 'R:3,4', epithet: 'the Riveted' });
    for (let i = 0; i < 20; i++) l.update('a', { mark: `m${i}` });
    expect(l.get('a').marks).toHaveLength(CAST_LIMITS.marks);
    expect(l.update('nobody', { status: 'dead' })).toBe(null);
    expect(l.notice('', {}, { type: 'met' })).toBe(null);
    // a copy: changing what was read changes nothing saved
    const r = l.get('a');
    r.tally.met = 99;
    expect(l.get('a').tally.met).toBe(1);
  });

  it('keeps a capped list of news and a clock', () => {
    const l = createLedger({ storage: disk(), universe: 'u', now: clock() });
    for (let i = 0; i < 40; i++) l.tell({ type: 'duel', t: i, who: ['a', 'b', 'c', 'd', 'e'] });
    expect(l.news()).toHaveLength(CAST_LIMITS.news);
    expect(l.news()[0].who).toHaveLength(4);
    l.setClock(5000);
    l.setClock(Infinity);
    expect(l.clock()).toBe(5000);
  });
});
