import { describe, expect, it } from 'vitest';
import { createLines } from '../../../lib/npc/lines';
import { createWorldCast } from '../../../lib/npc/world';
import { SUNK_BOSS } from '../lines';
import { ARRIVALS, FOES, SUNK_CALLBACKS, VOICED, WORLD, arrivalLine, newVoyage, notesOf, sunkLine, sunkRules } from './remember';

const disk = () => {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)) };
};
const STRANGER = { met: 0, again: false, known: false };
// chapters as rules.js numbers them: patrol, gold, fort, cursed, kraken
const chapter = (i) => ({ type: 'chapter', i });

describe('Dead Man’s Tide on the cast', () => {
  it('keeps the fort, the Dutchman and the kraken under the world’s word', () => {
    expect(FOES).toEqual({ fort: `${WORLD}:fort`, ghost: `${WORLD}:dutchman`, kraken: `${WORLD}:kraken` });
  });

  it('moves Jack’s lines for a boss gone down to the matcher without changing one', () => {
    const lines = createLines(sunkRules(SUNK_BOSS));
    for (const [kind, text] of Object.entries(SUNK_BOSS)) {
      expect(lines.ask({ concept: 'sunk', who: kind }).say[0][1]).toBe(text);
      expect(sunkLine(kind, STRANGER, {})).toBe(text);
    }
    // a navy ship has no line of its own: the page's sayings, as before
    expect(sunkLine('navy', STRANGER, {})).toBeNull();
  });

  it('says nothing new to a stranger as a boss arrives', () => {
    for (const kind of Object.keys(FOES)) expect(arrivalLine(kind, STRANGER, {})).toBeNull();
  });

  it('meets a boss again with what happened last time, once a voyage', () => {
    const memory = {};
    const beat = { met: 1, again: true, known: true, downed: 1, downedYou: 0 };
    const first = arrivalLine('ghost', beat, memory);
    expect(ARRIVALS.map((r) => r.say[0][1])).toContain(first);
    expect(arrivalLine('ghost', beat, memory)).toBeNull();
    expect(arrivalLine('kraken', { met: 1, again: true, known: true, downed: 0, downedYou: 1 }, {})).toMatch(/taste of the Pearl/);
    expect(sunkLine('fort', beat, {})).not.toBe(SUNK_BOSS.fort);
    expect(SUNK_CALLBACKS.map((r) => r.say[0][1])).toContain(sunkLine('fort', beat, {}));
  });

  it('writes a chapter’s ending to its boss alone', () => {
    const v = newVoyage();
    expect(notesOf(v, chapter(0))).toEqual([]);
    expect(notesOf(v, chapter(3))).toEqual([[FOES.ghost, { type: 'met' }]]);
    expect(notesOf(v, { type: 'sunk', kind: 'navy' })).toEqual([]);
    expect(notesOf(v, { type: 'sunk', kind: 'ghost' })).toEqual([[FOES.ghost, { type: 'downed', data: { clean: true } }]]);
    const w = newVoyage();
    notesOf(w, chapter(4));
    notesOf(w, { type: 'hurt' });
    expect(notesOf(w, { type: 'sunk', kind: 'pearl' })).toEqual([[FOES.kraken, { type: 'downedYou' }]]);
    // the Pearl down in a chapter with no boss is nobody's on the cast
    const x = newVoyage();
    notesOf(x, chapter(1));
    expect(notesOf(x, { type: 'sunk', kind: 'pearl' })).toEqual([]);
    const y = newVoyage();
    notesOf(y, chapter(2));
    notesOf(y, { type: 'hurt' });
    expect(notesOf(y, { type: 'sunk', kind: 'fort' })).toEqual([[FOES.fort, { type: 'downed', data: { clean: false } }]]);
  });

  it('remembers a Dutchman sent down through the save', () => {
    const storage = disk();
    let t = 1;
    const first = createWorldCast({ world: WORLD, storage, now: () => t++ });
    const v = newVoyage();
    for (const e of [chapter(3), { type: 'sunk', kind: 'ghost' }]) for (const [id, n] of notesOf(v, e)) first.note(id, { authored: true }, n);
    first.flush();
    const second = createWorldCast({ world: WORLD, storage, now: () => t++ });
    expect(second.gone(FOES.ghost)).toBe(false);
    expect(arrivalLine('ghost', second.recall(FOES.ghost), {})).toMatch(/sent her down/);
  });

  it('lists Jack’s new lines for the voices; the arrivals are read', () => {
    expect(VOICED.length).toBe(SUNK_CALLBACKS.length);
    for (const l of VOICED) expect(l.who).toBe('jack');
  });
});
