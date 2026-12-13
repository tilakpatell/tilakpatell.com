import { describe, expect, it } from 'vitest';
import { CAST_KEY, createLedger } from './ledger';
import { createWorldCast, factsOf, nameFrom, worldId, NAMELESS_CAP } from './world';

const memoryStorage = () => {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), map: m };
};

describe('a world’s door to the cast', () => {
  it('names a world’s person by the world and its own word for them', () => {
    expect(worldId('deathstar', 'ds1:rebel:g3')).toBe('deathstar:ds1:rebel:g3');
    expect(worldId('deathstar', '')).toBe(null);
  });

  it('gives a nameless one a name from the world’s own parts, the same for the same seed', () => {
    const parts = { starts: ['TK-', 'TR-'], middles: ['4', '7', '9'], ends: ['21', '08', '63'] };
    const a = nameFrom('ds1:g3', { world: 'deathstar', parts });
    expect(a).toBe(nameFrom('ds1:g3', { world: 'deathstar', parts }));
    const names = new Set(Array.from({ length: 40 }, (_, i) => nameFrom(`ds1:g${i}`, { world: 'deathstar', parts })));
    expect(names.size).toBeGreaterThan(8);
    expect(a).toMatch(/^T[KR]-\d{3}$/);
  });

  it('reads a record as the matcher’s facts', () => {
    expect(factsOf(null)).toEqual({ met: 0, again: false, known: false });
    const storage = memoryStorage();
    const ledger = createLedger({ storage, universe: 'u', now: () => 10 });
    ledger.notice('w:a', {}, { type: 'met' });
    ledger.notice('w:a', {}, { type: 'spoke' });
    ledger.notice('w:a', {}, { type: 'downedYou' });
    const f = factsOf(ledger.get('w:a'));
    expect(f).toMatchObject({ met: 1, again: true, known: true, spoke: 1, downedYou: 1, downed: 0, last: 'downedYou', status: 'alive' });
  });

  it('recalls what happened before this visit, not during it', () => {
    const storage = memoryStorage();
    let t = 1;
    const first = createWorldCast({ world: 'w', storage, universe: 'u', now: () => t++ });
    expect(first.recall('w:a')).toEqual({ met: 0, again: false, known: false });
    first.note('w:a', {}, { type: 'downedYou' });
    // still a stranger to this visit's lines: the meeting is this visit's
    expect(first.recall('w:a').known).toBe(false);
    expect(first.known('w:a')).toBe(true);
    expect(first.known('w:b')).toBe(false);
    expect(first.flush()).toBe(true);
    const second = createWorldCast({ world: 'w', storage, universe: 'u', now: () => t++ });
    expect(second.recall('w:a')).toMatchObject({ known: true, met: 1, downedYou: 1, last: 'downedYou' });
  });

  it('counts one meeting a visit however often you cross', () => {
    const storage = memoryStorage();
    const c = createWorldCast({ world: 'w', storage, universe: 'u' });
    c.note('w:a', {}, { type: 'spoke' });
    c.note('w:a', {}, { type: 'spoke' });
    c.flush();
    const r = createLedger({ storage, universe: 'u' }).get('w:a');
    expect(r.tally.met).toBe(1);
    expect(r.events.filter((e) => e.type === 'spoke')).toHaveLength(2);
  });

  it('writes only the person in the meeting', () => {
    const storage = memoryStorage();
    const c = createWorldCast({ world: 'w', storage, universe: 'u' });
    c.note('w:b', {}, { type: 'met' });
    c.flush();
    const before = createLedger({ storage, universe: 'u' }).get('w:b');
    const d = createWorldCast({ world: 'w', storage, universe: 'u' });
    d.note('w:a', {}, { type: 'downed', data: { clean: true } });
    d.flush();
    expect(createLedger({ storage, universe: 'u' }).get('w:b')).toEqual(before);
  });

  it('keeps what another page saved while this visit was open', () => {
    const storage = memoryStorage();
    const c = createWorldCast({ world: 'w', storage, universe: 'u' });
    c.note('w:a', {}, { type: 'met' });
    // the map, say, writes its own meeting in the meantime
    const map = createLedger({ storage, universe: 'u' });
    map.notice('vader', { authored: true }, { type: 'met' });
    map.flush();
    c.flush();
    const after = createLedger({ storage, universe: 'u' });
    expect(after.has('vader')).toBe(true);
    expect(after.has('w:a')).toBe(true);
  });

  it('says who is gone for good, and an authored one never is', () => {
    const storage = memoryStorage();
    const c = createWorldCast({ world: 'w', storage, universe: 'u' });
    c.note('w:a', {}, { type: 'downed' });
    c.note('w:boss', { authored: true }, { type: 'downed' });
    c.flush();
    const d = createWorldCast({ world: 'w', storage, universe: 'u' });
    expect(d.gone('w:a')).toBe(true);
    expect(d.gone('w:boss')).toBe(false);
    expect(d.recall('w:boss')).toMatchObject({ status: 'alive', downed: 1, last: 'maimed' });
    expect(d.gone('w:nobody')).toBe(false);
  });

  it('keeps no more than its share of the world’s nameless, the latest first', () => {
    const storage = memoryStorage();
    const c = createWorldCast({ world: 'w', storage, universe: 'u' });
    for (let i = 0; i < NAMELESS_CAP + 5; i++) c.note(`w:n${i}`, {}, { type: 'met' });
    c.note('w:boss', { authored: true }, { type: 'met' });
    c.flush();
    const people = createLedger({ storage, universe: 'u' }).people();
    expect(people.filter((r) => !r.authored)).toHaveLength(NAMELESS_CAP);
    expect(people.some((r) => r.id === 'w:boss')).toBe(true);
    expect(people.some((r) => r.id === `w:n${NAMELESS_CAP + 4}`)).toBe(true);
  });

  it('leaves another world’s people alone when it trims its own', () => {
    const storage = memoryStorage();
    const other = createWorldCast({ world: 'x', storage, universe: 'u' });
    other.note('x:a', {}, { type: 'met' });
    other.flush();
    const c = createWorldCast({ world: 'w', storage, universe: 'u' });
    for (let i = 0; i < NAMELESS_CAP + 2; i++) c.note(`w:n${i}`, {}, { type: 'met' });
    c.flush();
    expect(createLedger({ storage, universe: 'u' }).has('x:a')).toBe(true);
  });

  it('survives storage that refuses and a save that is not one', () => {
    const bad = { getItem: () => { throw new Error('no'); }, setItem: () => { throw new Error('no'); } };
    const c = createWorldCast({ world: 'w', storage: bad, universe: 'u' });
    c.note('w:a', {}, { type: 'met' });
    expect(c.flush()).toBe(false);
    const junk = memoryStorage();
    junk.setItem(CAST_KEY, '{not json');
    expect(createWorldCast({ world: 'w', storage: junk, universe: 'u' }).recall('w:a').known).toBe(false);
  });
});
