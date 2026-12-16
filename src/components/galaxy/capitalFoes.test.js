import { describe, expect, it } from 'vitest';
import { HULLS } from '../../data/hulls';
import { foeSide } from './capitalFoes';
import { MODELS } from './models';

describe('who a flown capital ship fights', () => {
  it('is a side of the galaxy’s own battle, each ship at its true length and with a model', () => {
    const side = foeSide('tatooine');
    expect(side.name).toBe('The Battle of Tatooine');
    expect(side.ships[0]).toEqual({ kind: 'moncal', metres: 1200, name: null });
    expect(side.ships.map((s) => s.name)).toContain('Tantive IV');
    for (const s of [...side.ships, ...side.fighters]) {
      expect(MODELS[s.kind].url).toMatch(/\.glb$/);
      expect(s.metres).toBe(HULLS[s.kind].metres);
    }
    expect(side.fighters.map((f) => f.kind)).toContain('xwing');
  });

  it('falls back to the war’s usual line for a system with no battle of its own', () => {
    expect(foeSide('no-such-system').ships.length).toBeGreaterThan(0);
  });

  it('gives the other side when asked', () => {
    expect(foeSide('tatooine', { side: 'dark' }).ships[0].kind).toBe('destroyer');
  });
});
