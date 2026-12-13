import { describe, expect, it } from 'vitest';
import { createWorldCast } from '../../../lib/npc/world';
import { CAST as CONCOURSE } from './layout';
import { CAST as TOWN, WALKS } from './mortytown';
import { SHOUTS } from './shouts';
import { COP_CALLBACKS, GREETS, SAID, WORLD, copId, copLine, greetLine, idOf, notesOf, talkLine } from './remember';

const disk = () => {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)) };
};
const STRANGER = { met: 0, again: false, known: false };
const AGAIN = { met: 1, again: true, known: true };
const PEOPLE = [...CONCOURSE, ...TOWN, ...WALKS].filter((p) => p.lines?.length);
const who = (id) => PEOPLE.find((p) => p.id === id);

describe('the Citadel on the cast', () => {
  it('keeps the Citadel’s people under its word, and Evil Rick as C-137’s', () => {
    expect(idOf('bigmorty')).toBe(`${WORLD}:bigmorty`);
    expect(idOf('evilrick')).toBe('c137:evilrick');
    expect(copId(2)).toBe(`${WORLD}:cop2`);
  });

  it('moves every person’s lines to the matcher, the round going as before', () => {
    expect(PEOPLE.length).toBeGreaterThan(8);
    for (const p of PEOPLE) for (let k = 0; k < p.lines.length * 2; k++) expect(talkLine(p, k)).toBe(p.lines[k % p.lines.length]);
  });

  it('moves the cops’ shouts to the matcher, by the same pick', () => {
    const keys = ['copSeen', 'copFreeze', 'copGot'];
    for (let n = 0; n < 6; n++) expect(copLine(n, STRANGER, {})).toEqual(SHOUTS[keys[n % 3]]);
  });

  it('greets someone met before, once a visit, a stranger not at all', () => {
    expect(greetLine(who('bigmorty'), STRANGER, {})).toBeNull();
    const memory = {};
    expect(greetLine(who('bigmorty'), AGAIN, memory)).toMatch(/Back on my street/);
    expect(greetLine(who('bigmorty'), AGAIN, memory)).toBeNull();
    expect(greetLine(who('campaignmorty'), AGAIN, {})).toBe(GREETS[0].say[0][1]);
    expect(greetLine(who('evilrick'), { ...AGAIN, downed: 1 }, {})).toMatch(/receiver/);
    expect(greetLine(who('evilrick'), { ...AGAIN, downedYou: 1 }, {})).toMatch(/smiles/);
  });

  it('has a cop who grabbed you before say so, once', () => {
    const memory = {};
    expect(copLine(0, { ...AGAIN, downedYou: 1 }, memory).say).toBe(COP_CALLBACKS[0].say[0][1]);
    expect(copLine(0, { ...AGAIN, downedYou: 1 }, memory)).toEqual(SHOUTS.copSeen);
  });

  it('writes a meeting to the one in it', () => {
    expect(notesOf({ type: 'talk', id: 'bigmorty' })).toEqual([[idOf('bigmorty'), { type: 'spoke' }]]);
    expect(notesOf({ type: 'seen', cop: 1 })).toEqual([[copId(1), { type: 'met' }]]);
    expect(notesOf({ type: 'caught', cop: 1 })).toEqual([[copId(1), { type: 'downedYou' }]]);
    expect(notesOf({ type: 'lost', cop: 1 })).toEqual([]);
  });

  it('remembers a talk through the save, and Evil Rick’s duel from C-137', () => {
    const storage = disk();
    let t = 1;
    const first = createWorldCast({ world: WORLD, storage, now: () => t++ });
    for (const [id, n] of notesOf({ type: 'talk', id: 'slickmorty' })) first.note(id, { authored: true }, n);
    first.flush();
    // (C-137's world writes the duel; the Citadel reads the same person)
    const c137 = createWorldCast({ world: 'c137', storage, now: () => t++ });
    c137.note('c137:evilrick', { authored: true }, { type: 'downed', data: { clean: false } });
    c137.flush();
    const second = createWorldCast({ world: WORLD, storage, now: () => t++ });
    expect(greetLine(who('slickmorty'), second.recall(idOf('slickmorty')), {})).toMatch(/Still can’t get you out/);
    expect(greetLine(who('evilrick'), second.recall(idOf('evilrick')), {})).toMatch(/receiver/);
  });

  it('lists who says each new line', () => {
    expect(SAID.length).toBeGreaterThan(GREETS.length);
    expect(SAID.every((l) => l.person && l.text)).toBe(true);
  });
});
