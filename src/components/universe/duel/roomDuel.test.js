import { describe, expect, it } from 'vitest';
import { BLADES, contact } from './roomDuel';

describe('the duel in a room', () => {
  it('finds where two crossed blades meet', () => {
    const c = contact([[-0.5, 1.2, 0], [0.5, 1.2, 0]], [[0, 0.8, -0.1], [0, 1.6, -0.1]]);
    expect(c.dist).toBeCloseTo(0.1, 6);
    expect(c.at[0]).toBeCloseTo(0, 6);
    expect(c.at[1]).toBeCloseTo(1.2, 6);
    expect(c.at[2]).toBeCloseTo(-0.05, 6);
  });

  it('gives Vader the red blade', () => {
    expect(BLADES[0]).toBe('crimson');
    expect(BLADES[1]).not.toBe('crimson');
  });
});
