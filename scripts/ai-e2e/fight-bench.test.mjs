// The living cast's lane B: the evidence folder's own sims, run as a test in
// `npm run test:ai` (vitest.ai.config.js), held to the figures the fight
// must now meet. The figures, and what they were before lane B, are the
// README's “After lane B” table; a pull request that changes the fight
// changes them there and here together. Forty seeds a row, as the README
// measured, so a figure is a count of fights, not one lucky seed.
import { describe, expect, it } from 'vitest';
import { table as player } from '../../docs/superpowers/evidence/living-cast/bench/player-lethality.mjs';

const SEEDS = 40;
const won = (row) => Number(row['won (cleared or they fled)'].split('/')[0]);
const died = (row) => Number(row['player died'].split('/')[0]);
const mean = (cell) => Number(String(cell).split(' ')[0]);

describe('the ship’s fight, on Normal', () => {
  it('lasts long enough to shoot back: the trigger held and the stick untouched no longer wins a short fight untouched', () => {
    const lazy = player({ level: 'normal', pilot: 'lazy' });
    expect(won(lazy) + died(lazy)).toBeLessThanOrEqual(SEEDS);
    // (before lane B: 40 of 40 won, in 8.4 s, for 25 shield)
    expect(won(lazy)).toBeLessThanOrEqual(38);
    expect(mean(lazy['fight length s (won)'])).toBeGreaterThan(10);
    expect(mean(lazy['shield lost (mean)'])).toBeGreaterThan(30);
  }, 60000);

  it('costs a pilot who turns on the pack some shield, and some seconds', () => {
    const pursuit = player({ level: 'normal', pilot: 'pursuit' });
    // (before lane B: 4.2 s, 3 shield of 100)
    expect(mean(pursuit['fight length s (won)'])).toBeGreaterThan(5);
    expect(mean(pursuit['shield lost (mean)'])).toBeGreaterThan(10);
  }, 60000);
});
