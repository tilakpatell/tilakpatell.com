import { describe, expect, it } from 'vitest';
import { createLedger } from '../../lib/npc/ledger';
import { AUTHORED, FOLK, RETURN_AFTER, SPACE_RULES, backLine, castWordOf, castOfHunter, createSpaceCast, downLine, folkOf, howOf, hunterSlot, labelOf, slotParts, spaceLines } from './spaceCast';
import { FACTIONS, HUNTER_KINDS, traitsOf } from './hunterRules';
import { NPCS } from './npcs/index';

const disk = (initial = null) => {
  let value = initial;
  return { getItem: () => value, setItem: (k, v) => { value = v; }, get value() { return value; } };
};
const clock = (start = 1e12) => { let t = start; const f = () => t; f.tick = (d = 1000) => (t += d); return f; };
// a pack as hunterRules.js makes it, as far as the cast reads one
let nextId = 1;
const pack = (kinds) => kinds.map((kind) => ({ id: nextId++, kind, type: HUNTER_KINDS[kind], target: { kind } }));
const open = (storage, now, universe = 'tilakverse') => {
  const ledger = createLedger({ storage, universe, now });
  return { ledger, cast: createSpaceCast({ ledger, now, kinds: HUNTER_KINDS, place: () => 'sector-3', universe }) };
};

describe('who a hunter is', () => {
  it('names a people for every hunting faction, and someone for every ace and bounty hunter', () => {
    for (const [id, f] of Object.entries(FACTIONS)) {
      if (['hunt', 'capital', 'police', 'pirates', 'council'].includes(f.role)) expect(FOLK[id], id).toBeTruthy();
      if (f.ace) expect(AUTHORED[f.ace], f.ace).toBeTruthy();
      if (f.role === 'bounty') for (const [k] of f.kinds) expect(AUTHORED[k], k).toBeTruthy();
    }
  });

  it('keeps a character’s own id where the map has one (Vader is `vader` everywhere)', () => {
    for (const id of Object.values(AUTHORED)) if (!id.startsWith('hunter:')) expect(NPCS[id], id).toBeTruthy();
  });

  it('is nobody when it is a drone or a car bomb', () => {
    expect(folkOf('federation', 'wardrone', HUNTER_KINDS)).toBeNull();
    expect(folkOf('cartel', 'carbomb', HUNTER_KINDS)).toBeNull();
  });

  it('is the same person for a slot, in every browser, and another in a pocket universe', () => {
    const slot = hunterSlot({ faction: 'empire', kind: 'tie', place: 's1', hour: 7, i: 2 });
    expect(slotParts(slot)).toEqual({ faction: 'empire', kind: 'tie' });
    const a = castOfHunter({ faction: 'empire', kind: 'tie', slot }, { kinds: HUNTER_KINDS });
    const b = castOfHunter({ faction: 'empire', kind: 'tie', slot }, { kinds: HUNTER_KINDS });
    const c = castOfHunter({ faction: 'empire', kind: 'tie', slot }, { kinds: HUNTER_KINDS, universe: 'bright sea' });
    expect(a.id).toBe(b.id);
    expect(a.call).toMatch(/^Cinder \d+$/);
    expect(c.id).not.toBe(a.id);
    expect(a.persona.people).toBe('warden');
  });

  it('tells how it lost from where you were', () => {
    expect(howOf({ d: 25 })).toBe('range');
    expect(howOf({ d: 4 })).toBe('close');
    expect(howOf({ d: 10, behind: true })).toBe('tail');
    expect(howOf({ ram: true })).toBe('ram');
    expect(howOf({ d: 10 })).toBeNull();
  });
});

describe('a meeting is written to whoever was in it', () => {
  it('costs nothing till you notice each other', () => {
    const s = disk();
    const { ledger, cast } = open(s, clock());
    cast.join(pack(['tie', 'tie', 'interceptor']), 'empire');
    expect(ledger.people()).toEqual([]);
  });

  it('writes your hit, its hit and its end to that one alone', () => {
    const s = disk();
    const { ledger, cast } = open(s, clock());
    const [a, b] = pack(['tie', 'tie']);
    cast.join([a, b], 'empire');
    cast.hit(a.id, { d: 20 });
    cast.hit(a.id, { d: 20 });
    cast.hitYou(a.id);
    cast.downed(a.id);
    const r = ledger.get(a.cast.id);
    expect(r.tally).toMatchObject({ shot: 1, downed: 1 });
    expect(r.status).toBe('dead');
    expect(r.events.find((e) => e.type === 'downed').data.how).toBe('range');
    expect(ledger.has(b.cast.id)).toBe(false);
  });

  it('puts its name on the lock', () => {
    const { cast } = open(disk(), clock());
    const [a] = pack(['tie']);
    cast.join([a], 'empire');
    expect(a.target.name).toBe(labelOf(a.cast));
  });
});

describe('one that got away comes back', () => {
  it('flies home with cause, and comes back marked, with its counter and a line about last time', () => {
    const s = disk();
    const now = clock();
    let { ledger, cast } = open(s, now);
    const [a] = pack(['interceptor']);
    cast.join([a], 'empire');
    cast.hit(a.id, { d: 10, behind: true });
    const r = cast.fled({ id: a.id, hp: 1, of: 4 });
    expect(r.status).toBe('gone');
    expect(r.due.why).toBe('revenge');
    expect(r.marks).toContain('scar');
    // not back in the same visit…
    expect(cast.due('empire')).toBeNull();
    ledger.flush();

    // …but after a reload
    now.tick(60000);
    ({ ledger, cast } = open(s, now));
    expect(cast.due('navy')).toBeNull(); // (another faction's pack doesn't bring it)
    const back = cast.due('empire');
    expect(back.record.id).toBe(a.cast.id);
    expect(back.kind).toBe('interceptor');
    const members = pack(['tie', 'interceptor', 'tie']);
    cast.join(members, 'empire', back);
    const h = members[1];
    expect(h.cast.id).toBe(a.cast.id);
    expect(h.cast.back).toBe(true);
    expect(h.cast.scorch.length).toBeGreaterThan(0);
    // beaten on its tail, it keeps you at range now
    expect(h.cast.counter).toBe('holdoff');
    expect(traitsOf(h.type)).toContain('holdoff');
    expect(traitsOf(HUNTER_KINDS.interceptor)).not.toContain('holdoff');
    // its epithet, earned, on the lock
    expect(h.target.name).toMatch(/ the /);
    const line = backLine(spaceLines(), h.cast, { rand: () => 0 });
    expect(line).toBe('You sat on my tail and cut me up. I keep my distance now.');
    const after = ledger.get(a.cast.id);
    expect(after.due).toBeNull();
    expect(after.status).toBe('alive');
    expect(after.tally.met).toBe(1);
    // and the others in the pack are strangers still
    expect(ledger.has(members[0].cast.id)).toBe(false);
  });

  it('is back on the same visit once a while has gone by', () => {
    const now = clock();
    const { cast } = open(disk(), now);
    const [a] = pack(['tie']);
    cast.join([a], 'empire');
    cast.fled({ id: a.id, hp: 2, of: 4 });
    expect(cast.due('empire')).toBeNull();
    now.tick(RETURN_AFTER);
    expect(cast.due('empire').record.id).toBe(a.cast.id);
  });

  it('remembers downing you, and says so', () => {
    const { ledger, cast } = open(disk(), clock());
    const [a] = pack(['tie']);
    cast.join([a], 'empire');
    cast.hitYou(a.id);
    const c = cast.downedYou(a.id);
    expect(ledger.get(a.cast.id).tally.downedYou).toBe(1);
    expect(downLine(spaceLines(), c, { rand: () => 0 })).toBeTruthy();
    expect(backLine(spaceLines(), c, { rand: () => 0 })).toBe('I put you down once. Lie still this time.');
  });

  it('writes only to itself: the rest of the universe’s people stay as they were', () => {
    const s = disk();
    const { ledger, cast } = open(s, clock());
    const [a, b] = pack(['tie', 'tie']);
    cast.join([a, b], 'empire');
    cast.hit(b.id, { d: 3 });
    const before = ledger.get(b.cast.id);
    cast.hit(a.id, { d: 20 });
    cast.fled({ id: a.id, hp: 1, of: 4 });
    expect(ledger.get(b.cast.id)).toEqual(before);
  });
});

describe('the lines', () => {
  it('are the site’s own and every one asks for facts the cast gives', () => {
    const facts = new Set(['last', 'counter', 'met']);
    for (const r of SPACE_RULES) for (const k of Object.keys(r.when)) expect(facts.has(k)).toBe(true);
  });
});

describe('telling the scene', () => {
  it('says when a returner joins a pack, once', () => {
    const s = disk();
    const now = clock();
    let { ledger, cast } = open(s, now);
    const [a] = pack(['tie']);
    cast.join([a], 'empire');
    cast.fled({ id: a.id, hp: 4, of: 4 });
    ledger.flush();
    const told = [];
    ledger = createLedger({ storage: s, universe: 'tilakverse', now });
    cast = createSpaceCast({ ledger, now, kinds: HUNTER_KINDS, back: (c) => told.push(c.id) });
    cast.join(pack(['tie', 'tie']), 'empire', cast.due('empire'));
    expect(told).toEqual([a.cast.id]);
    // (got away untouched: no mark, and the general line)
    expect(ledger.get(a.cast.id).marks).toEqual([]);
  });
});

describe('which universe’s ledger', () => {
  it('is the pocket’s word from the hash or the page, else home', () => {
    expect(castWordOf({ hash: '#/universe?seed=Bright%20Sea' })).toBe('bright sea');
    expect(castWordOf({ search: '?seed=marble', hash: '#/universe' })).toBe('marble');
    expect(castWordOf({ hash: '#/universe' })).toBe('tilakverse');
    expect(castWordOf()).toBe('tilakverse');
  });
});
