import { describe, expect, it } from 'vitest';
import { arrivalLineAt, crewArrivalLines } from './crewArrivalLines';
import { CREWS } from './crews';

describe('conversation on the landing ramp', () => {
  for (const crew of CREWS) {
    it(`uses both of the ${crew.ship} crew and times their lines for each landing`, () => {
      const smooth = crewArrivalLines(crew.id, 'smooth'), crash = crewArrivalLines(crew.id, 'crash');
      expect(smooth.map(l => l.text)).not.toEqual(crash.map(l => l.text));
      for (const lines of [smooth, crash]) {
        expect(lines).toHaveLength(2);
        expect(new Set(lines.map(l => l.id)).size).toBe(2);
        for (const line of lines) {
          expect(line.speaker).toBe(crew.speakers[line.id].name);
          expect(arrivalLineAt(lines, line.start)).toBe(line);
          expect(line.end - line.start).toBeGreaterThan(2);
          expect(arrivalLineAt(lines, line.end)).toBeNull();
        }
        expect(arrivalLineAt(lines, -1)).toBeNull();
        expect(arrivalLineAt(lines, 20)).toBeNull();
      }
    });
  }
  it('leaves an unknown or absent crew quiet', () => {
    expect(crewArrivalLines('unknown', 'smooth')).toEqual([]);
    expect(crewArrivalLines(null, 'crash')).toEqual([]);
  });
});
