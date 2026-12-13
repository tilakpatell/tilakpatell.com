import { describe, expect, it } from 'vitest';
import { createWorldCast } from '../../../lib/npc/world';
import { createLines } from '../../../lib/npc/lines';
import { DESTINATIONS } from './dimensions/destinations';
import { CALLBACKS, PLACE_RULES, VOICED, WORLD, barkLine, caughtLine, idOf, newVisit, notesOf, spottedLine } from './remember';

const disk = () => {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)) };
};
const STRANGER = { met: 0, again: false, known: false };
const AGAIN = { met: 1, again: true, known: true };

describe('C-137 on the cast', () => {
  it('names the duellists alone and a place’s hunters by their place', () => {
    expect(idOf('evilcitadel', 'evilrick')).toBe(`${WORLD}:evilrick`);
    expect(idOf('customs', 'guard1')).toBe(`${WORLD}:customs:guard1`);
  });

  it('moves every place’s caught and spotted lines to the matcher without changing one', () => {
    const lines = createLines(PLACE_RULES);
    let n = 0;
    for (const d of DESTINATIONS) {
      for (const concept of ['caught', 'spotted']) {
        if (!d[concept]) continue;
        n += 1;
        expect(lines.ask({ concept, who: d.id }).say[0][1]).toBe(d[concept]);
        // to a stranger, with no line of the hunter's own, the place's
        const say = concept === 'caught' ? caughtLine : spottedLine;
        expect(say({ area: d.id, who: 'x' }, STRANGER, {})).toBe(d[concept]);
      }
    }
    expect(n).toBeGreaterThan(20);
  });

  it('keeps a hunter’s own line before the place’s, and a callback before both, once a visit', () => {
    const e = { area: DESTINATIONS.find((d) => d.caught).id, who: 'h1', text: 'Its own line.' };
    expect(caughtLine(e, STRANGER, {})).toBe('Its own line.');
    const memory = {};
    expect(caughtLine(e, { ...AGAIN, downedYou: 1 }, memory)).toMatch(/Caught again/);
    expect(caughtLine(e, { ...AGAIN, downedYou: 1 }, memory)).toBe('Its own line.');
    expect(spottedLine(e, { ...AGAIN, downedYou: 1 }, {})).toMatch(/knows your walk/);
  });

  it('has the duellists bark by how the last duel went, and nobody else', () => {
    expect(barkLine({ area: 'a', who: 'evilrick' }, STRANGER, {})).toBeNull();
    expect(barkLine({ area: 'a', who: 'evilrick' }, { ...AGAIN, downed: 1 }, {})).toMatch(/receiver/);
    expect(barkLine({ area: 'a', who: 'hemorrhage' }, { ...AGAIN, downedYou: 1 }, {})).toMatch(/face in it/);
    expect(barkLine({ area: 'a', who: 'guard1' }, { ...AGAIN, downedYou: 1 }, {})).toBeNull();
  });

  it('writes a meeting to the one in it', () => {
    const v = newVisit();
    expect(notesOf(v, 'spotted', { area: 'p', who: 'g' })).toEqual([[idOf('p', 'g'), { type: 'met' }]]);
    expect(notesOf(v, 'caught', { area: 'p', who: 'g' })).toEqual([[idOf('p', 'g'), { type: 'downedYou' }]]);
    expect(notesOf(v, 'bark', { area: 'p', who: 'g' })).toEqual([]);
    expect(notesOf(v, 'duel', { area: 'p', who: 'evilrick', mortyHp: 3, mortyMax: 3 })).toEqual([[idOf('p', 'evilrick'), { type: 'met' }]]);
    expect(notesOf(v, 'won', { area: 'p', who: 'evilrick' })).toEqual([[idOf('p', 'evilrick'), { type: 'downed', data: { clean: true } }]]);
    notesOf(v, 'duel', { area: 'p', who: 'hemorrhage', mortyHp: 3, mortyMax: 3 });
    notesOf(v, 'strike', { area: 'p', who: 'hemorrhage', mortyHp: 2, mortyMax: 3 });
    expect(notesOf(v, 'won', { area: 'p', who: 'hemorrhage' })).toEqual([[idOf('p', 'hemorrhage'), { type: 'downed', data: { clean: false } }]]);
    expect(notesOf(v, 'strike', { area: 'p', who: 'hemorrhage', mortyHp: 0, beaten: true })).toEqual([[idOf('p', 'hemorrhage'), { type: 'downedYou' }]]);
  });

  it('remembers a catch through the save', () => {
    const storage = disk();
    let t = 1;
    const first = createWorldCast({ world: WORLD, storage, now: () => t++ });
    for (const [id, n] of notesOf(newVisit(), 'caught', { area: 'p', who: 'g' })) first.note(id, { authored: true }, n);
    first.flush();
    const second = createWorldCast({ world: WORLD, storage, now: () => t++ });
    expect(second.gone(idOf('p', 'g'))).toBe(false);
    expect(spottedLine({ area: 'p', who: 'g' }, second.recall(idOf('p', 'g')), {})).toMatch(/knows your walk/);
  });

  it('lists the duellists’ new lines in their voices; what Morty sees is read', () => {
    expect(VOICED).toHaveLength(CALLBACKS.filter((r) => r.concept === 'bark').length);
    expect(new Set(VOICED.map((l) => l.who))).toEqual(new Set(['rick', 'hemorrhage']));
  });
});
