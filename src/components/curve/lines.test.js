import { describe, expect, it } from 'vitest';
import { LINES, lineFor } from './lines';

describe('what Rick and Morty say in the Curve', () => {
  it('has at least two of each kind', () => {
    for (const kind of ['arrive', 'wall', 'portal', 'home', 'land', 'hunt-come', 'hunt-lost', 'hunt-gave']) expect(LINES[kind].length).toBeGreaterThanOrEqual(2);
  });
  it('is said by Rick or Morty, in curly quotes, short enough for a toast', () => {
    for (const rows of Object.values(LINES))
      for (const [who, text] of rows) {
        expect(['rick', 'morty']).toContain(who);
        expect(text).not.toMatch(/['"]/);
        expect(text.length).toBeLessThanOrEqual(140);
      }
  });
  it('goes round its kind', () => {
    const n = LINES.wall.length;
    expect(lineFor('wall', 0)).toBe(LINES.wall[0]);
    expect(lineFor('wall', n)).toBe(LINES.wall[0]);
    expect(lineFor('nope', 0)).toBeNull();
  });
});
