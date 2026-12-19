import { describe, expect, it } from 'vitest';
import { fight, tally } from './sevenFormsBench.js';
import { OPTIONS } from './sevenFormsMind.js';

// The fights by the hundred are scripts/ai-e2e/saber-bench.test.mjs's (npm run test:ai); here, the runner itself.
describe('the fight bench', () => {
  it('plays one seeded fight to its end and says what came of it, the same each time', () => {
    const a = fight({ habit: 'mixed', seed: 4, secs: 40 });
    expect(fight({ habit: 'mixed', seed: 4, secs: 40 })).toEqual(a);
    expect([0, 1, null]).toContain(a.won);
    expect(a.secs).toBeGreaterThan(0);
    expect(a.secs).toBeLessThanOrEqual(40 + 1e-9);
    expect(a.hurt).toBeGreaterThanOrEqual(0);
    expect(a.hurt).toBeLessThanOrEqual(1);
    expect(Object.keys(a.choices).sort()).toEqual([...OPTIONS].sort());
  });

  it('adds fights up: shares that sum to one, parries a minute over the minutes fought', () => {
    const base = { secs: 30, parries: 3, foeParries: 1, longestOut: 0.5, hp: [], hurt: 0.5, choices: Object.fromEntries(OPTIONS.map((o) => [o, 0])) };
    const t = tally([
      { ...base, won: 0, choices: { ...base.choices, press: 3, delay: 1 } },
      { ...base, won: 1, longestOut: 1.2, choices: { ...base.choices, press: 1, recover: 9 } },
    ]);
    expect(t.playerWins).toBe(0.5);
    expect(t.foeWins).toBe(0.5);
    expect(t.parriesPerMin).toBeCloseTo(6);
    expect(t.choices.press).toBeCloseTo(0.8);
    expect(t.choices.delay).toBeCloseTo(0.2);
    expect(t.choices.recover).toBe(0);
    expect(t.longestOut).toBe(1.2);
  });
});
