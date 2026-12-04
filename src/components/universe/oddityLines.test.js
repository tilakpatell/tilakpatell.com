import { describe, expect, it } from 'vitest';
import { ODDITY_LINES } from './oddityLines';
import { ZONES } from './sectorOddities';
import { CREWS, linesFor } from './crews';
import { speakerFor } from './speakers';

describe('what the crews say about the odd things near the gates', () => {
  it('has every crew say something about every one of them', () => {
    expect(Object.keys(ODDITY_LINES).sort()).toEqual(CREWS.map((c) => c.id).sort());
    for (const crew of CREWS) {
      for (const zone of ZONES) {
        expect(Object.keys(ODDITY_LINES[crew.id][zone.event]).sort(), `${crew.id} ${zone.id}`).toEqual([zone.first, ...zone.kinds].sort());
      }
    }
  });

  it('is said through the crews’ own lookup, by the event and which', () => {
    for (const crew of CREWS) {
      for (const zone of ZONES) {
        for (const kind of [zone.first, ...zone.kinds]) expect(linesFor(crew, 'event', zone.event, kind), `${crew.id} ${kind}`).toBe(ODDITY_LINES[crew.id][zone.event][kind]);
        // (and nothing for one there isn't)
        expect(linesFor(crew, 'event', 'nosuchodd', 'burp')).toBeNull();
      }
    }
  });

  it('gives every line to one of the crew, or to a named voice on the radio', () => {
    for (const crew of CREWS) {
      for (const byKind of Object.values(ODDITY_LINES[crew.id])) {
        for (const [kind, exchange] of Object.entries(byKind)) {
          expect(exchange.length, `${crew.id} ${kind}`).toBeGreaterThanOrEqual(2);
          // (a crew member has the last word, or nearly: it is theirs to remark on)
          expect(exchange.some(([who]) => who !== 'comms'), `${crew.id} ${kind}`).toBe(true);
          for (const line of exchange) {
            const [who, text, clip, named] = line;
            const speaker = speakerFor(line, crew);
            expect(speaker, `${crew.id} ${kind} ${who}`).toBeTruthy();
            if (who === 'comms') expect(named?.name, `${crew.id} ${kind}`).toBeTruthy();
            else expect(Object.keys(crew.speakers)).toContain(who);
            expect(clip).toBeUndefined();
            expect(text.length).toBeGreaterThan(2);
          }
        }
      }
    }
  });

  it('is written as the site writes: curly quotes, no shouting twice', () => {
    for (const byEvent of Object.values(ODDITY_LINES)) {
      for (const byKind of Object.values(byEvent)) {
        for (const exchange of Object.values(byKind)) {
          for (const [, text] of exchange) {
            expect(text).not.toMatch(/['"]/);
            expect(text).not.toMatch(/!!/);
            expect(text).not.toMatch(/\s$/);
          }
        }
      }
    }
  });
});
