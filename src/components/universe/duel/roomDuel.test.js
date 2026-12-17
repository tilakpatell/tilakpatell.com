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

describe('the lunge', () => {
  const attacking = (timeToHit, edgeT = 0.5, liveEnd = 1) => ({ attacking: true, timeToHit, edgeT, liveEnd });
  it('draws an attacker in over its wind-up, as far as its blow needs and no farther', async () => {
    const { LUNGE, lungeFor } = await import('./roomDuel');
    expect(lungeFor({ attacking: false }, 2.4)).toBe(0);
    expect(lungeFor(attacking(LUNGE.lead), 2.4)).toBe(0);
    expect(lungeFor(attacking(0), 2.4)).toBeCloseTo(Math.min(LUNGE.most, 2.4 - LUNGE.meet));
    expect(lungeFor(attacking(0), 1.3)).toBe(0); // close enough already
    expect(lungeFor(attacking(0), 9)).toBe(LUNGE.most);
    expect(lungeFor(attacking(0, 1.2, 1), 2.4)).toBe(0); // past its live edge: let go
  });
});
