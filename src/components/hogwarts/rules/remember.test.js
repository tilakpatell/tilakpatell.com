import { describe, expect, it } from 'vitest';
import { createLines } from '../../../lib/npc/lines';
import { createWorldCast } from '../../../lib/npc/world';
import { FOE_LINES, newDuel, result } from './duel';
import { COME, DRIVEN, FAINT } from './dementors';
import { DEMENTORS_ID, DUEL_CALLBACKS, MALFOY, TOAST_CALLBACKS, VOICED, WORLD, dementorNote, dementorToast, duelLine, duelNote, foeRules, toastRules } from './remember';

const disk = () => {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)) };
};
const STRANGER = { met: 0, again: false, known: false };
const texts = (rules) => rules.map((r) => r.say[0][1]);

describe('Hogwarts on the cast', () => {
  it('keeps Malfoy’s name and the three as one, under the world’s word', () => {
    expect(MALFOY).toBe(`${WORLD}:malfoy`);
    expect(DEMENTORS_ID).toBe(`${WORLD}:dementors`);
  });

  it('moves Malfoy’s duel lines to the matcher without changing one', () => {
    const lines = createLines(foeRules(FOE_LINES));
    for (const [key, text] of Object.entries(FOE_LINES)) expect(lines.ask({ concept: key, who: 'malfoy' }).say[0][1]).toBe(text);
    // and a stranger hears them as before
    for (const [key, text] of Object.entries(FOE_LINES)) expect(duelLine(key, STRANGER, {})).toBe(text);
  });

  it('moves the dementors’ toasts to the matcher without changing one', () => {
    const lines = createLines(toastRules({ come: COME, faint: FAINT, driven: DRIVEN }));
    expect(lines.ask({ concept: 'come', who: 'dementors' }).say[0][1]).toBe(COME);
    for (const [type, text] of [['come', COME], ['faint', FAINT], ['driven', DRIVEN]]) expect(dementorToast(type, STRANGER, {})).toBe(text);
  });

  it('opens a rematch on how the last duel went, once a visit', () => {
    const beat = { met: 1, again: true, known: true, downed: 1, downedYou: 0, last: 'maimed' };
    const memory = {};
    const first = duelLine('start', beat, memory);
    expect(texts(DUEL_CALLBACKS)).toContain(first);
    expect(first).toMatch(/let you win/);
    expect(duelLine('start', beat, memory)).toBe(FOE_LINES.start);
    expect(duelLine('start', { ...beat, last: 'humiliated' }, {})).toMatch(/Two nil/);
    expect(duelLine('start', { met: 1, again: true, known: true, downed: 0, downedYou: 1, last: 'downedYou' }, {})).toMatch(/last one went/);
  });

  it('meets the dementors again with what happened last time', () => {
    expect(dementorToast('come', { met: 1, again: true, known: true, fled: 1, downedYou: 0 }, {})).toMatch(/Patronus/);
    expect(dementorToast('come', { met: 1, again: true, known: true, fled: 0, downedYou: 1 }, {})).toMatch(/put you down/);
    expect(dementorToast('driven', { met: 1, again: true, known: true, fled: 2 }, {})).toMatch(/met your Patronus before/);
    expect(texts(TOAST_CALLBACKS)).toContain(dementorToast('faint', { met: 1, again: true, known: true, downedYou: 1 }, {}));
  });

  it('writes a duel’s ending to Malfoy alone, and a night’s to the three', () => {
    const won = { ...newDuel({ seed: 2 }), over: true, winner: 'you', wins: { you: 2, foe: 0 } };
    expect(duelNote(result(won))).toEqual({ type: 'downed', data: { clean: true } });
    const close = { ...won, wins: { you: 2, foe: 1 } };
    expect(duelNote(result(close))).toEqual({ type: 'downed', data: { clean: false } });
    const lost = { ...won, winner: 'foe', wins: { you: 0, foe: 2 } };
    expect(duelNote(result(lost))).toEqual({ type: 'downedYou' });
    expect(duelNote(null)).toBeNull();
    expect(dementorNote({ type: 'driven' })).toEqual({ type: 'fled' });
    expect(dementorNote({ type: 'faint' })).toEqual({ type: 'downedYou' });
    expect(dementorNote({ type: 'come' })).toEqual({ type: 'met' });
    expect(dementorNote({ type: 'gone' })).toBeNull();
  });

  it('remembers a duel through the save: beaten, left, and back to a different opening', () => {
    const storage = disk();
    let t = 1;
    const first = createWorldCast({ world: WORLD, storage, now: () => t++ });
    expect(duelLine('start', first.recall(MALFOY), {})).toBe(FOE_LINES.start);
    first.note(MALFOY, { authored: true }, duelNote({ type: 'duel', won: true, wins: { you: 2, foe: 1 } }));
    first.flush();
    const second = createWorldCast({ world: WORLD, storage, now: () => t++ });
    expect(second.gone(MALFOY)).toBe(false);
    expect(duelLine('start', second.recall(MALFOY), {})).toMatch(/let you win/);
  });

  it('lists Malfoy’s new lines for the voices; the toasts are read, not said', () => {
    expect(VOICED.length).toBe(DUEL_CALLBACKS.length);
    for (const l of VOICED) expect(l.who).toBe('malfoy');
  });
});
