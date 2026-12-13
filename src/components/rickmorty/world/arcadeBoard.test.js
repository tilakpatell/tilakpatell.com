import { describe, expect, it } from 'vitest';
import { boardRows } from './arcadeBoard';

describe('the arcade’s high-score board', () => {
  it('keeps Roy’s ages as they stood: Morty’s 55 and the visitor’s best, the higher first', () => {
    expect(boardRows(null).roy.map((r) => [r[0], r[1]])).toEqual([
      ['MORTY', 55],
      ['YOU', null],
    ]);
    expect(boardRows(61.8).roy.map((r) => [r[0], r[1]])).toEqual([
      ['YOU', 61],
      ['MORTY', 55],
    ]);
  });

  it('shows each of the town’s games, its best or a dash, and its medal', () => {
    const { games } = boardRows(null, { chase: 29.5, sewer: 47, pond: 4, quiz: 10, plumbus: 21250, mortyball: 3, crush: 1, sauce: 58.3 });
    expect(games.map((g) => [g.id, g.shown, g.medal])).toEqual([
      ['chase', '29.5 S', 'gold'],
      ['sewer', '47.0 S', 'silver'],
      ['pond', '4 SKIPS', null],
      ['quiz', '10/10', 'gold'],
      ['plumbus', '21,250', 'silver'],
      ['mortyball', '3 LIVES', 'gold'],
      ['crush', '1 LIFE', 'bronze'],
      ['sauce', '58.3 S', 'silver'],
    ]);
    expect(boardRows(null, {}).games.every((g) => g.shown === '—' && g.medal === null)).toBe(true);
  });
});
