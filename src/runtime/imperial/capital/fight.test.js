import { afterEach, describe, expect, it } from 'vitest';
import { release } from '../../../lib/capital/flown';
import { createFight, KEEP } from './fight';
import { createWatch } from './watch';

afterEach(() => release('destroyer'));

const side = { ships: [{ kind: 'moncal', metres: 1200, name: 'Home One' }, { kind: 'corvette', metres: 150 }], fighters: [{ kind: 'xwing', metres: 13.4 }] };

describe('the fight the tour holds', () => {
  it('lays the enemy’s line once', () => {
    const fight = createFight(createWatch());
    fight.arm(side, { squadron: 2 });
    fight.arm(side);
    expect(fight.battle.foes.map((f) => f.kind)).toEqual(['moncal', 'corvette', 'xwing', 'xwing']);
    expect(fight.battle.foes[0].name).toBe('Home One');
  });

  it('chooses the target from the command station, and from nowhere else', () => {
    const w = createWatch();
    const fight = createFight(w);
    fight.arm(side, { squadron: 0 });
    w.spawn('gunnery');
    expect(fight.nextTarget()).toMatchObject({ ok: false, why: 'station' });
    w.spawn('command');
    expect(fight.nextTarget()).toMatchObject({ ok: true, foe: { kind: 'moncal' } });
    expect(w.ship().target).toBe('moncal-1');
    expect(fight.nextTarget().foe.kind).toBe('corvette');
    expect(fight.nextTarget().foe.kind).toBe('moncal');
  });

  it('fights the ship’s own batteries on that target as it is stepped, and hurts it', () => {
    const w = createWatch();
    const fight = createFight(w);
    fight.arm(side, { squadron: 0, range: 3000 });
    w.spawn('command');
    fight.nextTarget();
    const flag = fight.battle.foes[0];
    const whole = flag.shields + flag.hull;
    let hits = 0, bolts = 0;
    for (let t = 0; t < 30; t += 0.05) {
      w.step(0.05);
      fight.step(0.05);
      bolts = Math.max(bolts, fight.battle.bolts.length);
      hits += fight.drain().filter((e) => e.type === 'hit').length;
    }
    expect(bolts).toBeGreaterThan(2);
    expect(hits).toBeGreaterThan(3);
    expect(flag.shields + flag.hull).toBeLessThan(whole);
    expect(w.ship().last).toEqual({ type: 'fire', by: 'officer' });
  });

  it('keeps only the latest events when no view takes them', () => {
    const w = createWatch();
    const fight = createFight(w);
    fight.arm({ ships: [], fighters: [{ kind: 'xwing', metres: 13 }] }, { squadron: 6 });
    for (let t = 0; t < 120; t += 0.05) {
      w.step(0.05);
      fight.step(0.05);
    }
    expect(fight.drain().length).toBeLessThanOrEqual(KEEP);
  });

  it('keeps each battery’s bearing and heat where a sight can read them, the same objects every frame', () => {
    const w = createWatch();
    const fight = createFight(w);
    fight.arm(side, { squadron: 0, range: 3000 });
    w.spawn('command');
    fight.nextTarget();
    const row = fight.bearing['starboard-1'];
    for (let t = 0; t < 6; t += 0.05) {
      w.step(0.05);
      fight.step(0.05);
    }
    expect(fight.bearing['starboard-1']).toBe(row);
    expect(row.bears).toBe(true);
    expect(row.heat).toBeGreaterThan(0);
    expect(fight.bearing['port-1'].bears).toBe(false);
  });
});
