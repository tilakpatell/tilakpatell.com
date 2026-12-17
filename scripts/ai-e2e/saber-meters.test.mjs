// The saber fight's three meters (health, guard, the Force), held over a
// thousand seeded fights a style at Normal, as the lane manager's order of
// 17 December asks: a player who only mashes light loses most, one who only
// rolls never wins, one who parries and punishes wins most. The players are
// sevenFormsBots.js's STYLES_OF_PLAY; the opponent is one reading mind.
import { describe, expect, it } from 'vitest';
import { fight, tally } from '../../src/lib/combat/sevenFormsBench.js';

const FIGHTS = 1000;
const runs = (habit, secs) => tally(Array.from({ length: FIGHTS }, (_, k) => fight({ habit, level: 'normal', seed: k + 1, secs })));
const SLOW = 600000;

describe('three meters, over a thousand fights a style at Normal', () => {
  it('a player who only mashes light loses most', () => {
    expect(runs('masher', 150).foeWins).toBeGreaterThan(0.5);
  }, SLOW);

  it('a player who only rolls never wins', () => {
    // it never strikes, so a minute shows all it can: it outlasts or it falls
    expect(runs('roller', 60).playerWins).toBe(0);
  }, SLOW);

  it('a player who parries and punishes wins most', () => {
    expect(runs('punisher', 150).playerWins).toBeGreaterThan(0.5);
  }, SLOW);
});
