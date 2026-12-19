import { afterEach, describe, expect, it } from 'vitest';
import { HULLS } from '../../../data/hulls';
import { release } from '../../../lib/capital/flown';
import { addFoe, createBattle, stepBattle } from './battle';
import { createFight } from './fight';
import { lineFrom } from './foeLine';
import { createRtsState, layLine, nextWave, spawnNextWave, stepRts, waveOf, WAVES } from './rtsRules';
import { createWatch } from './watch';

afterEach(() => release('destroyer'));

describe('the next wave', () => {
  it('is a row of a table, each at least the last in every kind and more in one', () => {
    expect(waveOf(1)).toEqual({ moncal: 0, nebulon: 0, corvette: 2, xwing: 4 });
    expect(waveOf(3)).toEqual({ moncal: 1, nebulon: 1, corvette: 3, xwing: 8 });
    expect(waveOf(99)).toBe(WAVES[WAVES.length - 1]);
    expect(waveOf(0)).toBe(WAVES[0]);
    for (let i = 0; i < WAVES.length; i++) {
      const row = WAVES[i];
      // (the fleet’s own kinds, each with its length in the one table; the holotable draws twelve capitals and sixty-four fighters)
      for (const kind of Object.keys(row)) expect(HULLS[kind].metres).toBeGreaterThan(0);
      expect(row.moncal + row.nebulon + row.corvette).toBeLessThanOrEqual(12);
      expect(row.xwing).toBeLessThanOrEqual(64);
      if (!i) continue;
      const last = WAVES[i - 1];
      expect(Object.keys(row).every((k) => row[k] >= last[k]), `wave ${i + 1}`).toBe(true);
      expect(Object.keys(row).some((k) => row[k] > last[k]), `wave ${i + 1}`).toBe(true);
    }
  });

  it('is a side for the fight’s own line, the heaviest first, and where it is laid from', () => {
    const pose = { at: [10000, 500, -3000], yaw: Math.PI / 2, pitch: 0.2 };
    const plan = spawnNextWave(3, pose);
    expect(plan.side).toEqual({
      ships: [{ kind: 'moncal', metres: 1200, name: null }, { kind: 'nebulon', metres: 300, name: null }, { kind: 'corvette', metres: 150, name: null }, { kind: 'corvette', metres: 150, name: null }, { kind: 'corvette', metres: 150, name: null }],
      fighters: [{ kind: 'xwing', metres: 13.4 }],
    });
    expect(plan.opts).toEqual({ squadron: 8 });
    expect(plan).toMatchObject({ wave: 3, frame: { at: [10000, 500, -3000], yaw: Math.PI / 2, beam: 1 } });
    // (the same wave from the same seed is the same wave; the side turns about wave on wave, and with the seed)
    expect(spawnNextWave(3, pose)).toEqual(plan);
    expect([spawnNextWave(4, pose).frame.beam, spawnNextWave(3, pose, { seed: 1 }).frame.beam]).toEqual([-1, -1]);
  });

  it('stands off her beam wherever she heads, with the line’s own strength', () => {
    const pose = { at: [10000, 500, -3000], yaw: Math.PI / 2, pitch: 0.2 };
    const lay = (wave) => {
      const plan = spawnNextWave(wave, pose);
      // (one line laid: each call of lineFrom gives its fighters an orbit round of their own)
      const line = lineFrom(plan.side, plan.opts);
      return { line, laid: layLine(line, plan.frame) };
    };
    const { line, laid } = lay(3);
    const off = line[0].at[0];
    // (heading +x, her starboard beam is +z: an odd wave to starboard, an even one to port)
    expect(laid.filter((f) => !f.small).every((f) => Math.abs(f.at[2] - pose.at[2] - off) < 1e-6)).toBe(true);
    expect(lay(4).laid.filter((f) => !f.small).every((f) => Math.abs(f.at[2] - pose.at[2] + off) < 1e-6)).toBe(true);
    expect(laid[0]).toMatchObject({ id: line[0].id, kind: 'moncal', hull: line[0].hull, shields: line[0].shields, radius: line[0].radius });
    expect(laid[0].velocity[0]).toBeCloseTo(18, 6);
    expect(laid[0].velocity[2]).toBeCloseTo(0, 6);
    expect(Math.abs(laid[0].at[1] - pose.at[1])).toBeLessThan(200);
    // (the fighters circle the ship as the line has them; the line itself is left as it was)
    expect(laid.filter((f) => f.small)).toEqual(line.filter((f) => f.small));
    expect(line[0].at).toEqual([off, -120, 0]);
    const battle = createBattle();
    for (const f of laid) addFoe(battle, f);
    stepBattle(battle, 0.05);
    expect(battle.foes.every((f) => f.at.every(Number.isFinite))).toBe(true);
  });

  it('is a new engagement on the same ship, armed through the fight’s own arm', () => {
    const w = createWatch();
    const rts = createRtsState();
    const first = createFight(w);
    expect(nextWave(rts, w.pose)).toBe(null);
    w.holder.end({ how: 'won', why: 'broken', t: 5 });
    stepRts(rts, { battle: first.battle, ship: w, dt: 0.05 });
    expect(rts.status).toBe('victory');
    const plan = nextWave(rts, w.pose);
    expect(rts.wave).toBe(2);
    expect(plan).toEqual(spawnNextWave(2, w.pose));
    const fight = createFight(w);
    fight.arm(plan.side, plan.opts);
    expect(fight.battle.foes.filter((f) => !f.small).map((f) => f.kind)).toEqual(['nebulon', 'corvette', 'corvette']);
    expect(fight.battle.foes.filter((f) => f.small)).toHaveLength(8);
    stepRts(rts, { battle: fight.battle, ship: w, dt: 0.05 });
    expect(rts).toMatchObject({ wave: 2, status: 'active' });
  });
});
