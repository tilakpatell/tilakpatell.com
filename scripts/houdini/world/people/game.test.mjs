import { describe, expect, it } from 'vitest';
import { candidates, fullest } from './game.mjs';

const rel = 'characters/npc/creatures/bantha/bantha_01/texture/t_bantha_01_n__normal.png';

describe("the game's maps, at their fullest", () => {
  it('looks in the rebuilt maps first, then the masters (also under the plain name), then the export', () => {
    const c = candidates(rel).map((p) => p.replace(/\\/g, '/'));
    expect(c[0]).toMatch(/BF2_Assets\/derived\/textures\/characters\/.*__normal\.png$/);
    expect(c[1]).toMatch(/BF2_Assets\/masters\/characters\/.*__normal\.png$/);
    expect(c[2]).toMatch(/BF2_Assets\/masters\/characters\/.*t_bantha_01_n\.png$/);
    expect(c[3]).toMatch(/BF2_Extract\/web\/textures\/characters\//);
  });

  it('takes the first copy that exists, and none when there is none', () => {
    const c = candidates(rel);
    expect(fullest(rel, (p) => p === c[2] || p === c[3])).toBe(c[2]);
    expect(fullest(rel, () => false)).toBeNull();
  });
});
