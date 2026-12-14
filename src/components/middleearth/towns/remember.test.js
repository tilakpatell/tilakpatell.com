import { describe, expect, it } from 'vitest';
import { createWorldCast } from '../../../lib/npc/world';
import { CAST as AMON_HEN } from './amonhen/layout';
import { CAST as BREE } from './bree/layout';
import { CAST as LORIEN } from './lorien/layout';
import { CAST as MORIA } from './moria/layout';
import { CAST as RIVENDELL } from './rivendell/layout';
import { CAST as WEATHERTOP } from './weathertop/layout';
import { GREETS, WORLD, idOf, notesOf, personOf, townLines, voicedFrom } from './remember';

const CASTS = [AMON_HEN, BREE, LORIEN, MORIA, RIVENDELL, WEATHERTOP];
const disk = () => {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)) };
};
const AGAIN = { met: 1, again: true, known: true };

describe('Middle-earth’s towns on the cast', () => {
  it('knows a person by who they are, not where they stand', () => {
    expect(idOf('sam-wood')).toBe(idOf('sam'));
    expect(idOf('sam')).toBe(`${WORLD}:sam`);
    expect(personOf('strider-dawn')).toBe('aragorn');
    expect(idOf('aragorn-camp')).toBe(idOf('strider'));
  });

  it('moves every walk-up’s round to the matcher, the round as before, in every town', () => {
    let n = 0;
    for (const cast of CASTS) {
      const lines = townLines(cast);
      for (const c of cast.filter((x) => x.lines?.length)) {
        n += 1;
        for (let k = 0; k < c.lines.length * 2; k++) expect(lines.line(c, k)).toBe(c.lines[k % c.lines.length]);
      }
    }
    expect(n).toBeGreaterThan(30);
  });

  it('greets someone met before, in their own words, once a visit a person, whichever town', () => {
    const bree = townLines(BREE);
    const lorien = townLines(LORIEN);
    const sam = BREE.find((c) => c.id === 'sam');
    const samWood = LORIEN.find((c) => c.id === 'sam-wood');
    expect(bree.greet(sam, { met: 0, again: false, known: false }, {})).toBeNull();
    const memory = {};
    expect(bree.greet(sam, AGAIN, memory)).toMatch(/cross paths/);
    // the same Sam in the wood, the same visit: greeted once
    expect(lorien.greet(samWood, AGAIN, memory)).toBeNull();
    const breelander = BREE.find((c) => c.id === 'breelander');
    expect(bree.greet(breelander, AGAIN, {})).toBe(GREETS[0].say[0][1]);
    expect(bree.greet(BREE.find((c) => c.id === 'strider'), AGAIN, {})).toMatch(/another road/);
  });

  it('writes a walk-up to the one walked up to, and remembers it through the save, town to town', () => {
    expect(notesOf({ id: 'gimli-wood' })).toEqual([[idOf('gimli'), { type: 'spoke' }]]);
    const storage = disk();
    let t = 1;
    const bree = createWorldCast({ world: WORLD, storage, now: () => t++ });
    for (const [id, n] of notesOf(BREE.find((c) => c.id === 'sam'))) bree.note(id, { authored: true }, n);
    bree.flush();
    const lorien = createWorldCast({ world: WORLD, storage, now: () => t++ });
    const samWood = LORIEN.find((c) => c.id === 'sam-wood');
    expect(townLines(LORIEN).greet(samWood, lorien.recall(idOf(samWood.id)), {})).toMatch(/cross paths/);
  });

  it('lists the greetings in the voices of those who say them', () => {
    const voiced = voicedFrom(CASTS);
    expect(voiced.some((l) => l.who === 'sam' && /cross paths/.test(l.text))).toBe(true);
    // Strider’s is in Aragorn’s voice; the man with a carrot says nothing aloud
    expect(voiced.some((l) => l.who === 'aragorn' && /another road/.test(l.text))).toBe(true);
    expect(voiced.some((l) => /carrot/.test(l.text))).toBe(false);
  });
});
