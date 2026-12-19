// The saber fight's opponents, by the fight: scripted players with one habit
// each (src/lib/combat/sevenFormsBots.js) against minds that read them and
// minds that do not (sevenFormsMind.js), seeded, held to what the design
// promises (docs/superpowers/specs/2026-12-16-saber-combat-system-design.md,
// section 9). Twenty seeds a row here; scripts/saber-bench.mjs runs them by
// the hundred for the evidence (docs/superpowers/evidence/saber-combat/).
import { describe, expect, it } from 'vitest';
import { fight, tally } from '../../src/lib/combat/sevenFormsBench.js';
import { PACE, STEP } from '../../src/lib/combat/sevenFormsFight.js';

const SEEDS = 20;
const runs = (o, seeds = SEEDS) => Array.from({ length: seeds }, (_, k) => fight({ ...o, seed: k + 1 }));
const SLOW = 300000;

describe('the saber fight’s opponents, on Normal', () => {
  it('an opponent that reads the player hurts the habit players more than one that does not', () => {
    const habits = ['parrier', 'dodger', 'heavy'];
    const reader = tally(habits.flatMap((habit) => runs({ habit, read: true })));
    const blind = tally(habits.flatMap((habit) => runs({ habit, read: false })));
    expect(reader.hurt).toBeGreaterThan(blind.hurt);
    expect(reader.choices.delay + reader.choices.track + reader.choices.feint).toBeGreaterThan(0.1);
    expect(blind.choices.delay + blind.choices.track).toBe(0);
  }, SLOW);

  it('a player who parries early parries less against one that reads it', () => {
    const reader = tally(runs({ habit: 'parrier', read: true }));
    const blind = tally(runs({ habit: 'parrier', read: false }));
    expect(reader.parriesPerMin).toBeLessThan(blind.parriesPerMin * 0.8);
  }, SLOW);

  it('a player who always dodges one way is beaten more often by one that reads it', () => {
    const reader = tally(runs({ habit: 'dodger', read: true }));
    const blind = tally(runs({ habit: 'dodger', read: false }));
    expect(reader.foeWins).toBeGreaterThan(blind.foeWins);
  }, SLOW);

  it('a harder level hurts the player more than an easier one', () => {
    const at = (level) => tally(['parrier', 'dodger', 'mixed'].flatMap((habit) => runs({ habit, level }, 10))).hurt;
    const easy = at('easy');
    const normal = at('normal');
    const hard = at('hard');
    expect(normal).toBeGreaterThan(easy);
    expect(hard).toBeGreaterThan(normal);
  }, SLOW);

  it('never holds anyone out of control past the cap, one opponent or three', () => {
    for (const foes of [1, 3]) {
      const t = tally(runs({ habit: 'mixed', level: 'outlaw', foes, secs: 90 }, 6));
      expect(t.longestOut).toBeLessThanOrEqual(PACE.helpless + STEP + 1e-9);
    }
  }, SLOW);
});
