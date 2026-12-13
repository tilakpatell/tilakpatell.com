import { describe, expect, it } from 'vitest';
import { MELA } from '../melaplan';
import { GAMES, REACH, better, nearest, played, say } from './games';

describe('the mela’s games', () => {
  it('has a stand on the plan for every game, and a game for every stand', () => {
    expect(GAMES.map((g) => g.id).sort()).toEqual(MELA.games.map((g) => g.id).sort());
    for (const g of GAMES) {
      expect(g.te).toMatch(/[ఀ-౿]/);
      expect(g.line.length).toBeLessThan(80);
    }
  });

  it('offers the game whose stand you’re at, and none out on the street’s middle', () => {
    for (const at of MELA.games) expect(nearest(at.x + (at.face === '+x' ? 1 : -1) * (at.r + 1), at.z).id).toBe(at.id);
    expect(nearest(0, 210)).toBeNull();
    expect(nearest(MELA.wheel.x, MELA.wheel.z)).toBeNull();
    const [a] = MELA.games;
    expect(nearest(a.x - REACH - a.r - 0.5, a.z)).toBeNull();
  });

  it('keeps a best only when it’s beaten', () => {
    const a = better({}, 'coffee', 2.5);
    expect(a).toEqual({ coffee: 2.5 });
    expect(better(a, 'coffee', 2)).toBe(a);
    expect(better(a, 'coffee', 3)).toEqual({ coffee: 3 });
    expect(better(a, 'coffee', NaN)).toBe(a);
    expect(better(null, 'utti', 0)).toEqual({ utti: 0 });
    expect(played({ coffee: 1, utti: 0, nonsense: 4 })).toBe(2);
  });

  it('says a best in its own words', () => {
    const of = (id) => GAMES.find((g) => g.id === id);
    expect(say(of('coffee'), 3.24)).toBe('3.2 m');
    expect(say(of('utti'), 1)).toBe('1 pot');
    expect(say(of('guntalu'), 12)).toBe('Won by 12');
    expect(say(of('guntalu'), -4)).toBe('Lost by 4');
    expect(say(of('auto'), 2)).toBe('★★');
    expect(say(of('josyam'), 3)).toBe('3 cards read');
    expect(say(of('coffee'), undefined)).toBeNull();
  });
});
