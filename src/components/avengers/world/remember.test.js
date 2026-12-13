import { describe, expect, it } from 'vitest';
import { createWorldCast } from '../../../lib/npc/world';
import { CAST, linesFor } from './rules/plan';
import { GREETS, VOICED, WORLD, greetLine, idOf, notesOf, talkLine } from './remember';

const disk = () => {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)) };
};
const AGAIN = { met: 1, again: true, known: true };
const who = (id) => CAST.find((c) => c.id === id);

describe('the compound on the cast', () => {
  it('moves every hero’s rounds to the matcher, before their game is won and after, as before', () => {
    for (const c of CAST) {
      for (const done of [[], c.after ? [c.after.place] : []]) {
        const pool = linesFor(c, done);
        for (let k = 0; k < pool.length * 2; k++) expect(talkLine(c, done, k)).toBe(pool[k % pool.length]);
      }
    }
  });

  it('greets someone met before, once a visit, a stranger not at all', () => {
    expect(greetLine(who('thor'), { met: 0, again: false, known: false }, {})).toBeNull();
    const memory = {};
    expect(greetLine(who('thor'), AGAIN, memory)).toMatch(/You return/);
    expect(greetLine(who('thor'), AGAIN, memory)).toBeNull();
    expect(greetLine(who('hulk'), AGAIN, memory)).toMatch(/Hulk remember/);
    for (const c of CAST) expect(GREETS.some((r) => r.who === c.id)).toBe(true);
  });

  it('writes a talk to the one talked to, and remembers it through the save', () => {
    expect(notesOf('natasha')).toEqual([[idOf('natasha'), { type: 'spoke' }]]);
    expect(notesOf(null)).toEqual([]);
    const storage = disk();
    let t = 1;
    const first = createWorldCast({ world: WORLD, storage, now: () => t++ });
    for (const [id, n] of notesOf('natasha')) first.note(id, { authored: true }, n);
    first.flush();
    const second = createWorldCast({ world: WORLD, storage, now: () => t++ });
    expect(greetLine(who('natasha'), second.recall(idOf('natasha')), {})).toMatch(/You came back/);
  });

  it('lists the new lines in the voices the heroes have', () => {
    expect(VOICED.map((l) => l.who).sort()).toEqual(['hulk', 'natasha', 'thor']);
  });
});
