// The living cast's lane B: the evidence folder's own sims, run as a test in
// `npm run test:ai`, held to the figures the fight must now meet. The
// figures, and what they were before lane B, are the evidence README's
// “After lane B”; a pull request that changes the fight changes them there
// and here together. Forty seeds a row, as the README measured, so a figure
// is a count of fights, not one lucky seed. Each pilot flies with the hand
// the scenes name (targeting.js's ASSIST_BY): a mouse, a pad, touch. The
// mouse's pursuit pilot is a stick with a lag, not a mouse pointing the
// nose, so the pursuit figures are a pad's and touch's.
import { describe, expect, it } from 'vitest';
import { table as player } from '../../docs/superpowers/evidence/living-cast/bench/player-lethality.mjs';
import { table as enemy } from '../../docs/superpowers/evidence/living-cast/bench/enemy-lethality.mjs';
import { FACTIONS, HUNTER_KINDS, hasTrait } from '../../src/components/universe/hunterRules.js';
import { duel } from '../../docs/superpowers/evidence/living-cast/bench/nemesis-guns.mjs';

const SEEDS = 40;
const HANDS = ['mouse', 'pad', 'touch'];
const won = (row) => Number(row['won (cleared or they fled)'].split('/')[0]);
const died = (row) => Number(row['player died'].split('/')[0]);
const downed = (row) => Number(row.died.split('/')[0]);
const mean = (cell) => Number(String(cell).split(' ')[0]);

describe('the ship’s fight, on Normal', () => {
  it.each(HANDS)('beats a pilot who holds the trigger and never steers more often than not (%s)', (device) => {
    const lazy = player({ level: 'normal', pilot: 'lazy', device });
    expect(won(lazy) + died(lazy)).toBeLessThanOrEqual(SEEDS);
    // (before lane B, on the old cones: 40 of 40 won, in 8.4 s, for 25 shield)
    expect(died(lazy)).toBeGreaterThan(won(lazy));
    expect(died(lazy)).toBeGreaterThanOrEqual(34);
  }, 60000);

  it.each(['pad', 'touch'])('lets a pilot who turns on the pack win, and costs them for it (%s)', (device) => {
    const pursuit = player({ level: 'normal', pilot: 'pursuit', device });
    // (before lane B: 40 of 40, 4.2 s, 3 shield of 100)
    expect(won(pursuit)).toBeGreaterThanOrEqual(29);
    expect(mean(pursuit['shield lost (mean)'])).toBeGreaterThan(30);
  }, 60000);

  it.each(['pad', 'touch'])('lets a pilot who flies the pursuit and jinks win hurt, not untouched (%s)', (device) => {
    const jink = player({ level: 'normal', pilot: 'pursuit-jink', device });
    expect(won(jink)).toBeGreaterThanOrEqual(28);
    expect(mean(jink['shield lost (mean)'])).toBeGreaterThan(40);
  }, 60000);

  it('deletes nobody for losing: a broken pack flies home, and a pilot who chases runs some of it down', () => {
    const pursuit = player({ level: 'normal', pilot: 'pursuit', device: 'pad' });
    // (before lane B: 36 fights of 40 ended with the pack climbing away to be deleted at 110 units or 30 s)
    expect(Number(pursuit['run down as they fled (mean)'])).toBeGreaterThan(0.4);
    // (after 2026-12-18 fast 3-sample curvature lead in sight.js: 1.00 run down a fight, 0.05 — 2 of 40 — still reach home)
    expect(Number(pursuit['got away (mean)'])).toBeGreaterThan(0);
  }, 60000);

  it('shoots down a ship that does nothing, whatever the pack is made of', () => {
    // every faction's pack as it is sent, but the ones that never fire until fired on
    // (the Cousins, Krombopulos Michael: hunterRules.js's quietUntilFired, which close and sit there)
    for (const [f, row] of Object.entries(FACTIONS)) {
      const quiet = row.kinds.every(([k]) => hasTrait(HUNTER_KINDS[k], 'quietUntilFired'));
      const still = enemy('normal', 'still', {}, f, { faction: f });
      if (quiet) expect(downed(still), f).toBe(0);
      // (before lane B: three TIEs, a patrol or bugs never shot down a ship flying straight)
      else expect(downed(still), f).toBeGreaterThanOrEqual(33);
    }
  }, 180000);
});

describe('a nemesis', () => {
  const duels = (who, pilot, level = 'normal') => Array.from({ length: SEEDS }, (_, k) => duel({ who, seed: k + 1, pilot, level, device: 'pad' }));
  it.each(['vader', 'tammy', 'tuco'])('can be shot down, and can shoot you down (%s, on Normal)', (who) => {
    // (before lane B: shot down in none of 960 duels, gone at 15% of its hull or at 90 s)
    const pursuit = duels(who, 'pursuit');
    expect(pursuit.filter((r) => r.downAt !== null).length).toBeGreaterThanOrEqual(20);
    const lazy = duels(who, 'lazy');
    expect(lazy.filter((r) => r.dead !== null).length).toBeGreaterThanOrEqual(38);
  }, 60000);

  it('hits by the level’s damage and budget: on Story the pilot who never steers lasts twice as long', () => {
    // (before lane B its damage skipped the difficulty: Story and Outlaw met the same one)
    const when = (level) => duels('vader', 'lazy', level).reduce((a, r) => a + (r.dead ?? 120), 0) / SEEDS;
    expect(when('story')).toBeGreaterThan(when('normal') * 2);
  }, 60000);
});

describe('the levels', () => {
  it.each(['pad', 'touch'])('keeps Story gentle (%s)', (device) => {
    const pursuit = player({ level: 'story', pilot: 'pursuit', device });
    expect(won(pursuit)).toBeGreaterThanOrEqual(39);
    expect(mean(pursuit['shield lost (mean)'])).toBeLessThan(25);
    expect(won(player({ level: 'story', pilot: 'lazy', device }))).toBeGreaterThanOrEqual(20);
  }, 60000);

  it('makes Hard and Outlaw harder than Normal by more than their damage', () => {
    const normal = player({ level: 'normal', pilot: 'pursuit', device: 'pad' });
    const at = { damage: 1.1 }; // (Normal's)
    const hard = player({ level: 'hard', pilot: 'pursuit', device: 'pad', over: at });
    const outlaw = player({ level: 'outlaw', pilot: 'pursuit', device: 'pad', over: at });
    expect(mean(hard['shield lost (mean)'])).toBeGreaterThan(mean(normal['shield lost (mean)']) + 10);
    expect(won(outlaw)).toBeLessThanOrEqual(won(normal) - 10);
  }, 60000);
});
