import { describe, expect, it } from 'vitest';
import { createLines } from '../../../lib/npc/lines';
import { createWorldCast } from '../../../lib/npc/world';
import { KING_TAUNT } from './actors/foes';
import { KING, KING_CALLBACKS, VOICED, WORLD, kingLine, kingRules, newFight, notesOf } from './remember';

const disk = () => {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)) };
};
const STRANGER = { met: 0, again: false, known: false };
const TAUNT = { type: 'dialog', title: 'King Bob-omb', text: KING_TAUNT };

describe('Bob-omb Ridge on the cast', () => {
  it('keeps the king under the world’s word', () => {
    expect(KING).toBe(`${WORLD}:kingbobomb`);
  });

  it('moves the king’s taunt to the matcher without changing it', () => {
    expect(createLines(kingRules(KING_TAUNT)).ask({ concept: 'taunt', who: 'king' }).say[0][1]).toBe(KING_TAUNT);
    expect(kingLine(STRANGER, {}, KING_TAUNT)).toBe(KING_TAUNT);
    // a course's own taunt stands for a stranger too
    expect(kingLine(STRANGER, {}, 'Another taunt.')).toBe('Another taunt.');
  });

  it('taunts by how the last fight went, once a visit', () => {
    const memory = {};
    const thrown = { met: 1, again: true, known: true, downed: 1, last: 'maimed' };
    const first = kingLine(thrown, memory, KING_TAUNT);
    expect(KING_CALLBACKS.map((r) => r.say[0][1])).toContain(first);
    expect(first).toMatch(/over the edge/);
    expect(kingLine(thrown, memory, KING_TAUNT)).toBe(KING_TAUNT);
    expect(kingLine({ ...thrown, last: 'humiliated' }, {}, KING_TAUNT)).toMatch(/scratch/);
    expect(kingLine({ met: 1, again: true, known: true, downed: 0, downedYou: 1, last: 'downedYou' }, {}, KING_TAUNT)).toMatch(/last time/);
  });

  it('writes a summit fight’s ending to the king alone', () => {
    const f = newFight();
    expect(notesOf(f, TAUNT, 'bobomb')).toEqual([{ type: 'met' }]);
    expect(notesOf(f, { type: 'hit', boss: true, hp: 2 }, 'bobomb')).toEqual([]);
    expect(notesOf(f, { type: 'hit', boss: true, hp: 0 }, 'bobomb')).toEqual([{ type: 'downed', data: { clean: true } }]);
    // after it ends, nothing more is his
    expect(notesOf(f, { type: 'dead' }, 'bobomb')).toEqual([]);
    const g = newFight();
    notesOf(g, TAUNT, 'bobomb');
    notesOf(g, { type: 'hurt' }, 'bobomb');
    expect(notesOf(g, { type: 'hit', boss: true, hp: 0 }, 'bobomb')).toEqual([{ type: 'downed', data: { clean: false } }]);
    const h = newFight();
    notesOf(h, TAUNT, 'bobomb');
    expect(notesOf(h, { type: 'dead' }, 'bobomb')).toEqual([{ type: 'downedYou' }]);
    // a death somewhere else is not his
    const k = newFight();
    notesOf(k, TAUNT, 'bobomb');
    expect(notesOf(k, { type: 'dead' }, 'grounds')).toEqual([]);
    expect(notesOf(newFight(), { type: 'dialog', title: 'Toad', text: 'Hi' }, 'bobomb')).toEqual([]);
  });

  it('remembers a summit fight through the save', () => {
    const storage = disk();
    let t = 1;
    const first = createWorldCast({ world: WORLD, storage, now: () => t++ });
    const f = newFight();
    for (const e of [TAUNT, { type: 'hit', boss: true, hp: 0 }]) for (const n of notesOf(f, e, 'bobomb')) first.note(KING, { authored: true }, n);
    first.flush();
    const second = createWorldCast({ world: WORLD, storage, now: () => t++ });
    expect(second.gone(KING)).toBe(false);
    expect(kingLine(second.recall(KING), {}, KING_TAUNT)).toMatch(/scratch/);
  });

  it('lists the king’s new lines for the voices', () => {
    expect(VOICED.length).toBe(KING_CALLBACKS.length);
    for (const l of VOICED) expect(l.who).toBe('kingbobomb');
  });
});
