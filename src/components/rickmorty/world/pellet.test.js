import { describe, expect, it } from 'vitest';
import { flickPellet } from './pellet';

const s = { area: 'gromflomite', m: { x: 1, z: 2 }, duel: null, fading: false };
const owned = { stun: 1 };

describe('the Pause Pellet, flicked', () => {
  it('asks the place to pause its nearest hunter, from where Morty stands, and says who it hit', () => {
    const asked = [];
    const r = flickPellet(s, { perks: owned, act: (...a) => (asked.push(a), { who: 'g1', name: 'A Gromflomite', hold: 4 }) });
    expect(asked).toEqual([['gromflomite', 'pause', { x: 1, z: 2 }]]);
    expect(r.who).toBe('g1');
    expect(r.text).toContain('A Gromflomite forgets how legs work for 4 seconds');
  });

  it('keeps the pellet with nobody in reach, in a duel, in a fade, unowned or used', () => {
    const act = () => ({ who: 'g1', name: null, hold: 4 });
    expect(flickPellet(s, { perks: owned, act: () => null })).toBeNull();
    expect(flickPellet({ ...s, duel: { hp: 3 } }, { perks: owned, act })).toBeNull();
    expect(flickPellet({ ...s, fading: true }, { perks: owned, act })).toBeNull();
    expect(flickPellet(s, { perks: { stun: 0 }, act })).toBeNull();
    expect(flickPellet(s, { perks: owned, used: true, act })).toBeNull();
    expect(flickPellet(null, { perks: owned, act })).toBeNull();
  });
});
