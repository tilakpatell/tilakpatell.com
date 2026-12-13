// The living cast's lane B: the evidence folder's own sims, run as a test in
// `npm run test:ai`, held to the figures the fight must now meet. The
// figures, and what they were before lane B, are the evidence README's
// “After lane B” table; a pull request that changes the fight changes them
// there and here together. Forty seeds a row, as the README measured, so a
// figure is a count of fights, not one lucky seed. Each pilot flies with the
// hand the scenes name (targeting.js's ASSIST_BY): a mouse, a pad, touch.
import { describe, expect, it } from 'vitest';
import { table as player } from '../../docs/superpowers/evidence/living-cast/bench/player-lethality.mjs';

const SEEDS = 40;
const HANDS = ['mouse', 'pad', 'touch'];
const won = (row) => Number(row['won (cleared or they fled)'].split('/')[0]);
const died = (row) => Number(row['player died'].split('/')[0]);
const mean = (cell) => Number(String(cell).split(' ')[0]);

describe('the ship’s fight, on Normal', () => {
  it.each(HANDS)('does no aiming for a pilot who holds the trigger and never steers (%s)', (device) => {
    const lazy = player({ level: 'normal', pilot: 'lazy', device });
    expect(won(lazy) + died(lazy)).toBeLessThanOrEqual(SEEDS);
    // (before lane B, on the old cones: 40 of 40 won, in 8.4 s, for 25 shield)
    expect(won(lazy)).toBeLessThanOrEqual(27);
    expect(died(lazy)).toBeGreaterThanOrEqual(13);
    expect(mean(lazy['fight length s (won)'])).toBeGreaterThan(18);
    expect(mean(lazy['shield lost (mean)'])).toBeGreaterThan(70);
  }, 60000);

  it.each(['pad', 'touch'])('lets a pilot who turns on the pack win, and costs them for it (%s)', (device) => {
    const pursuit = player({ level: 'normal', pilot: 'pursuit', device });
    // (before lane B: 40 of 40, 4.2 s, 3 shield of 100)
    expect(won(pursuit)).toBeGreaterThanOrEqual(34);
    expect(mean(pursuit['fight length s (won)'])).toBeGreaterThan(7);
    expect(mean(pursuit['shield lost (mean)'])).toBeGreaterThan(20);
  }, 60000);
});
