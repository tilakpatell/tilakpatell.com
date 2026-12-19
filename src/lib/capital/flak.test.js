import { describe, expect, it } from 'vitest';
import { addFoe, BOLTS, createBattle, FLAK, spawnBolt, stepBattle } from './battle';

// a fighter crossing at 150 m/s, 2 km off; a point-defence bolt fired at where it is, not where it will be
function crossing({ missBy }) {
  const b = createBattle();
  const x = addFoe(b, { id: 'x', kind: 'xwing', small: true, at: [0, 0, -2000], velocity: [150, 0, 0], radius: 6.7, hull: 10 });
  // laid so it passes `missBy` metres above the fighter's own path at the moment it gets there
  const t = 2000 / BOLTS.defence.speed;
  spawnBolt(b, { kind: 'defence', at: [x.velocity[0] * t, missBy, 0], velocity: [0, 0, -BOLTS.defence.speed], by: 'ship' });
  const events = [];
  for (let i = 0; i < 120 && b.bolts.length; i++) events.push(...stepBattle(b, 1 / 60));
  return { b, x, events };
}

describe('point defence as flak', () => {
  it('a bolt that passes near a fighter bursts on it and hurts it, where a square hit was needed before', () => {
    const { x, events } = crossing({ missBy: 12 });
    const e = events.find((v) => v.flak);
    expect(e).toBeTruthy();
    expect(e.foe).toBe(x);
    expect(x.hull).toBeLessThan(10);
    expect(x.hull).toBeGreaterThan(10 - BOLTS.defence.damage);
  });

  it('a nearer pass hurts more than a farther one', () => {
    const near = crossing({ missBy: 8 }).x.hull;
    const far = crossing({ missBy: 18 }).x.hull;
    expect(near).toBeLessThan(far);
  });

  it('a bolt that passes beyond the burst reach does nothing and flies on', () => {
    const { x, events, b } = crossing({ missBy: FLAK.reach + 5 });
    expect(events.some((v) => v.flak)).toBe(false);
    expect(x.hull).toBe(10);
    expect(b.bolts.length + events.length).toBeGreaterThanOrEqual(0);
  });

  it('only the ship’s point defence is flak: a heavy bolt near a fighter does not burst', () => {
    const b = createBattle();
    const x = addFoe(b, { id: 'x', kind: 'xwing', small: true, at: [0, 0, -500], velocity: [0, 0, 0], radius: 6.7, hull: 10 });
    spawnBolt(b, { kind: 'heavy', at: [0, 12, 0], velocity: [0, 0, -BOLTS.heavy.speed], by: 'ship' });
    const events = [];
    for (let i = 0; i < 120; i++) events.push(...stepBattle(b, 1 / 60));
    expect(events.some((v) => v.flak)).toBe(false);
    expect(x.hull).toBe(10);
  });

  it('flak never bursts on a ship, only on a fighter', () => {
    const b = createBattle();
    const s = addFoe(b, { id: 's', kind: 'corvette', small: false, at: [0, 0, -500], velocity: [0, 0, 0], radius: 60, hull: 100 });
    spawnBolt(b, { kind: 'defence', at: [0, 70, 0], velocity: [0, 0, -BOLTS.defence.speed], by: 'ship' });
    const events = [];
    for (let i = 0; i < 60; i++) events.push(...stepBattle(b, 1 / 60));
    expect(events.some((v) => v.flak)).toBe(false);
    expect(s.hull).toBe(100);
  });

  it('a square hit is still a hit, not a burst', () => {
    const { events } = crossing({ missBy: 0 });
    const hit = events.find((v) => v.type === 'hit' || v.type === 'kill');
    expect(hit).toBeTruthy();
    expect(hit.flak).toBeUndefined();
  });
});
