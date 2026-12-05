import { describe, expect, it } from 'vitest';
import { BODY, blocked } from './granbyplan';
import { FOOD } from './herostalls';
import { partyWalk } from './partywalk';

const walk = partyWalk('high');

describe('the food stalls on foot', () => {
  it('keeps every stall, table and the menu in the way', () => {
    for (const k of ['dosa', 'coffee', 'coconut']) expect(blocked(FOOD[k].x, FOOD[k].z, 0, BODY, walk), k).toBe(true);
    for (const [x, z] of FOOD.tables) expect(blocked(x, z, 0, BODY, walk)).toBe(true);
    expect(blocked(...FOOD.easel, 0, BODY, walk)).toBe(true);
  });

  it('leaves room to queue at each counter and to walk between the tables', () => {
    expect(blocked(-28.4, 24, 0, BODY, walk)).toBe(false); // at the dosa
    expect(blocked(-28.6, 31.5, 0, BODY, walk)).toBe(false); // at the coffee
    expect(blocked(-28.8, 16.5, 0, BODY, walk)).toBe(false); // at the coconuts
    expect(blocked(-25.4, 24.2, 0, BODY, walk)).toBe(false); // between two tables
  });
});
