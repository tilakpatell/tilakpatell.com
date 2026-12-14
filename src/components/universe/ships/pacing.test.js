import { describe, expect, it } from 'vitest';
import { DANGER_PAY } from '../economy';
import { areaOf } from '../market/areas';
import { PLAY, combatWithAids, mining, ordersGain, perMinute, shortageGain, targets, worksRun } from './pacing';
import { PROFILES, SYSTEMS, coreStats } from './profiles';

// the spec's targets, and a fifth either way (a change that moves one more fails here)
const NEAR = (got, want) => [got / want, 0.8, 1.2];

describe('the pace of the ships’ tiers', () => {
  it('earns more a minute the further a pilot gets', () => {
    for (let t = 1; t < 5; t++) expect(perMinute(t + 1).mean).toBeGreaterThan(perMinute(t).mean);
  });

  it('keeps every kind of play worth doing: none more than three times another', () => {
    for (let t = 1; t <= 5; t++) {
      const { combat, explore, trade } = perMinute(t);
      const all = [combat, explore, trade];
      expect(Math.max(...all) / Math.min(...all), `Mk ${t}`).toBeLessThanOrEqual(3);
    }
  });

  it('pays a fight where a tier’s pilot works as the game does, within a fifth', () => {
    // (the wallet's danger pay, economy.js's BY_DANGER, round the ring of sectors that far out:
    // the model's own row was a guess the game didn't pay till the playtest found it)
    const ring = (d) => Array.from({ length: 2 * d + 1 }, (_, i) => i - d).flatMap((a) => [[d, 0, a], [-d, 0, a], [a, 0, d], [a, 0, -d]]);
    PLAY.workAt.forEach((d, i) => {
      const pays = ring(d).map((s) => 1 + DANGER_PAY * areaOf(s).danger);
      const real = pays.reduce((a, b) => a + b, 0) / pays.length;
      const [ratio, lo, hi] = NEAR(PLAY.danger[i], real);
      expect(ratio, `Mk ${i + 1}, ${d} sectors out`).toBeGreaterThanOrEqual(lo);
      expect(ratio, `Mk ${i + 1}, ${d} sectors out`).toBeLessThanOrEqual(hi);
    });
  });

  it('holds the spec’s targets within a fifth', () => {
    const { mk2, allMk3, firstMk5 } = targets();
    const checks = { mk2: NEAR(mk2, 10), allMk3: NEAR(allMk3, 120), firstMk5: NEAR(firstMk5, 300) };
    for (const [what, [k, lo, hi]] of Object.entries(checks)) {
      expect(k, `${what}: ${k.toFixed(2)} of its target`).toBeGreaterThanOrEqual(lo);
      expect(k, `${what}: ${k.toFixed(2)} of its target`).toBeLessThanOrEqual(hi);
    }
  });

  it('never lets the works’ parts trade beat the best of the other trades', () => {
    for (let t = 1; t <= 5; t++) {
      const hold = coreStats('neutral', Object.fromEntries(SYSTEMS.map((s) => [s, t]))).hold;
      const works = worksRun(hold, t);
      expect(works, `Mk ${t}`).toBeGreaterThan(0);
      expect(works, `Mk ${t}`).toBeLessThan(perMinute(t).trade);
    }
  });

  it('never lets a fight with its aids beat the best of trade and exploring, nor break the three times', () => {
    for (let t = 1; t <= 5; t++) {
      const { explore, trade } = perMinute(t);
      const fight = combatWithAids(t);
      expect(fight, `Mk ${t}`).toBeLessThan(Math.max(trade, explore));
      const all = [fight, explore, trade];
      expect(Math.max(...all) / Math.min(...all), `Mk ${t}`).toBeLessThanOrEqual(3);
    }
  });

  it('keeps the three times with the stations’ orders taken from afar added to trade', () => {
    const gain = ordersGain();
    expect(gain).toBeGreaterThan(0);
    for (let t = 1; t <= 5; t++) {
      const { combat, explore, trade } = perMinute(t);
      const all = [combat, explore, trade + gain];
      expect(Math.max(...all) / Math.min(...all), `Mk ${t}`).toBeLessThanOrEqual(3);
    }
  });

  it('keeps a far fight’s shortage, added to trade, within three times the least of the three, every ship', () => {
    for (const ship of ['neutral', 'rv', 'xwing']) {
      for (let t = 1; t <= 5; t++) {
        const p = perMinute(t, ship);
        const gain = shortageGain(t, ship);
        expect(gain, `${ship} Mk ${t}`).toBeGreaterThan(0);
        const all = [p.combat, p.explore, p.trade + gain];
        expect(Math.max(...all) / Math.min(...all), `${ship} Mk ${t}`).toBeLessThanOrEqual(3);
      }
    }
  });

  // a station the scan charted is known (market/store.js's see): a way there further out, never a price paid more,
  // as trade's model already has a known buyer on every run (runMinutes, chainMinutes), so the three times are
  // as they were: the worst, the RV's Mk III with the far shortage counted, 2.981
  it('keeps the three times as they were with charted stations known, the worst the RV’s Mk III at 2.981', () => {
    let worst = { r: 0 };
    for (const ship of ['neutral', 'rv', 'xwing'])
      for (let t = 1; t <= 5; t++) {
        const p = perMinute(t, ship);
        const all = [p.combat, p.explore, p.trade + shortageGain(t, ship)];
        const r = Math.max(...all) / Math.min(...all);
        if (r > worst.r) worst = { r, ship, t };
      }
    expect(worst.ship).toBe('rv');
    expect(worst.t).toBe(3);
    expect(worst.r).toBeCloseTo(2.981, 3);
  });

  // mining by the ship's tier (market/yields.js's YIELD_TIER, the decision of 2026-12-13): with the scan's course
  // to each field, mixed or every field a rich one, never past three times the least of the other kinds of play
  it('keeps mining within three times the others at every tier, mixed and rich only, every ship', () => {
    for (const ship of Object.keys(PROFILES))
      for (const t of [1, 2, 3, 4, 5]) {
        const p = perMinute(t, ship);
        const least = Math.min(p.combat, p.explore, p.trade);
        expect(p.mine, `${ship} Mk ${t}`).toBeLessThanOrEqual(3 * least);
        expect(p.mineRich, `${ship} Mk ${t} rich`).toBeLessThanOrEqual(3 * least);
        // (a lone rock of the lattice, the scan's nearest: parked in reach, LONE_CAP presses, the same jump)
        expect(p.mineLone, `${ship} Mk ${t} lone`).toBeLessThanOrEqual(3 * least);
        expect(p.mineLoneRich, `${ship} Mk ${t} lone rich`).toBeLessThanOrEqual(3 * least);
      }
  });

  it('pays mining more the further a pilot gets, and keeps it out of the spec’s mean', () => {
    for (const ship of ['neutral', 'rv']) {
      const at = [1, 2, 3, 4, 5].map((t) => perMinute(t, ship));
      for (let t = 1; t < 5; t++) expect(at[t].mine).toBeGreaterThan(at[t - 1].mine);
      for (const p of at) expect(p.mean).toBeCloseTo((p.combat + p.explore + p.trade) / 3, 9);
    }
    // (the course's jump, as PLAY has it; J's, built and off, the shorter)
    expect(mining(1, 'rv', { jump: PLAY.mining.jumpJ })).toBeGreaterThan(perMinute(1, 'rv').mine);
  });
});
