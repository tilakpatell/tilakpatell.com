import { describe, expect, it } from 'vitest';
import { SEATS } from './hall';
import { seatLabel } from './seats';

describe('the seats’ plates', () => {
  it('number each seat as its ticket does: the row’s letter, the seat along it', () => {
    expect(seatLabel(SEATS[0])).toBe('A1');
    expect(seatLabel(SEATS[10])).toBe('B4');
    expect(SEATS[10].name).toBe('Row B, seat 4');
    expect(seatLabel(SEATS.at(-1))).toBe('C7');
  });

  it('give no two seats the same plate', () => {
    expect(new Set(SEATS.map(seatLabel)).size).toBe(SEATS.length);
  });
});
