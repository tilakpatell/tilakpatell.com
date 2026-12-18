// Every ship the hunters fly, and every wingman a crew is given, is as long as
// src/data/hulls.js says for the model it is drawn with, nose to tail (the
// fleet fits a ship along its nose, or a few by their biggest side:
// shipFit.js, whose BY_SPAN rows are measured that way in the table), as
// hulls.sized.test.js holds the traffic. A size typed by hand fails here.
import { describe, expect, it } from 'vitest';
import { HULLS, mapLength } from '../../data/hulls';
import { OWED_SIZE, SIDES } from './sides';

describe('the hunters are their true size', () => {
  const rows = Object.values(SIDES).flatMap((s) => [...Object.entries(s.kinds), ...Object.entries(s.allies)]);

  it('gives every hunter and wingman the length of the model it is drawn with', () => {
    for (const [kind, t] of rows) {
      const drawn = t.model ?? kind;
      if (Object.hasOwn(OWED_SIZE, drawn)) continue;
      expect(HULLS[drawn], `${kind} (drawn as ${drawn}) has a row`).toBeTruthy();
      expect(t.size, kind).toBeCloseTo(mapLength(drawn), 6);
    }
  });

  it('owes only the rows another pull request is making, and the list only shrinks', () => {
    // #3353 remakes these ships and gives their lengths; the Federation's gunship is drawn under the LAAT/i's
    // row's name (`gunship`, 17.4 m) until its own row, `fedgunship`, comes with them
    expect(Object.keys(OWED_SIZE).sort()).toEqual(['evilmortyship', 'gunship', 'krombopulos']);
    for (const drawn of Object.keys(OWED_SIZE)) expect(drawn === 'gunship' || !HULLS[drawn], drawn).toBe(true);
  });

  it('keeps the ships in proportion: a TIE is a little over half an X-wing, the GR-75 a medic of 90 m', () => {
    const k = (side, kind) => SIDES[side].kinds[kind].size;
    expect(k('starwars', 'tie') / k('imperial', 'xwing')).toBeCloseTo(7.24 / 13.4, 6);
    expect(k('imperial', 'rebelmedic')).toBeCloseTo(mapLength('transport'), 6);
    expect(k('breakingbad', 'suv')).toBeCloseTo(5.13 * 0.027, 6);
  });
});
