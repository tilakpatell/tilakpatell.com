import { describe, expect, it } from 'vitest';
import { CREWS, linesFor } from '../crews';
import { EVENTS } from '../director';
import { EVENT } from '../words';
import { EVENT_LINES } from './lines';

const NEW = ['waylay', 'stranded', 'battle', 'derelict', 'wormhole', 'cometpass', 'stormfront', 'bloom', 'trader', 'migration', 'tidal', 'treasure', 'smuggler'];
const MORE = ['saved', 'thrown', 'picked'];
// (the war front's `battle` in crews.js keeps its own lines by `sub`; a
// battle out there says its own with `sub` 'out')
const SUB = { battle: 'out' };

describe('what the crews say when something happens out there', () => {
  it('has a line for every crew, for each new event and what comes of them', () => {
    expect(Object.keys(EVENT_LINES).sort()).toEqual(CREWS.map((c) => c.id).sort());
    for (const crew of CREWS) {
      for (const id of [...NEW, ...MORE]) {
        const said = linesFor(crew, 'event', id, SUB[id]);
        expect(said, `${crew.id} ${id}`).toBe(EVENT_LINES[crew.id][id]);
        expect(Array.isArray(said) && said.length > 0, `${crew.id} ${id}`).toBe(true);
        for (const [who, text] of said) {
          expect(who === 'comms' || Object.hasOwn(crew.speakers, who), `${crew.id} ${id} ${who}`).toBe(true);
          expect(typeof text === 'string' && text.length > 2, `${crew.id} ${id}`).toBe(true);
        }
      }
    }
  });

  it('keeps a crew’s own lines first: today’s events say what they always have', () => {
    for (const crew of CREWS) {
      expect(linesFor(crew, 'event', 'convoy'), crew.id).toBe(crew.events.convoy);
      expect(linesFor(crew, 'event', 'distress'), crew.id).toBe(crew.events.distress);
      // (the war front's battle, by its own subs, and with none)
      for (const sub of Object.keys(crew.events.battle)) expect(linesFor(crew, 'event', 'battle', sub), `${crew.id} ${sub}`).toBe(crew.events.battle[sub]);
      expect(linesFor(crew, 'event', 'battle'), crew.id).toBe(crew.events.battle.front);
      expect(linesFor(crew, 'event', 'nothing'), crew.id).toBeNull();
    }
  });

  it('names every one of the director’s events for the registry', () => {
    expect(Object.keys(EVENT.name).sort()).toEqual(Object.keys(EVENTS).sort());
    for (const [id, name] of Object.entries(EVENT.name)) expect(typeof name === 'string' && /^[A-Z]/.test(name), id).toBe(true);
  });
});
