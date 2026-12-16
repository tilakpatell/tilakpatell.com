import { afterEach, describe, expect, it } from 'vitest';
import { ATTACKS } from '../../../lib/capital/attacks';
import { release } from '../../../lib/capital/flown';
import { attackRows, factsFor, HOLD, readyAttack, SQUADRON } from './attackRules';
import { createFight } from './fight';
import { createWatch } from './watch';
import { whyWords } from './words';

afterEach(() => release('destroyer'));

const side = { ships: [{ kind: 'moncal', metres: 1200 }, { kind: 'corvette', metres: 150 }], fighters: [] };
function engaged({ range = 3000 } = {}) {
  // (a fresh ship each time, and a flagship that outlasts the test: what is measured is the attack)
  release('destroyer');
  const w = createWatch();
  const fight = createFight(w);
  fight.arm(side, { squadron: 0, range });
  w.spawn('command');
  fight.nextTarget();
  for (const f of fight.battle.foes) f.hull = f.hullMax = 1e6;
  return { w, fight, flag: fight.battle.foes[0] };
}
const run = (w, fight, seconds, each) => {
  for (let t = 0; t < seconds; t += 0.05) {
    w.step(0.05);
    fight.step(0.05);
    each?.();
  }
};

describe('what the scene knows for an attack', () => {
  it('counts the heavy guns that bear on the target from each beam', () => {
    const { w, fight } = engaged();
    expect(factsFor(w, fight)).toMatchObject({ target: 'moncal-1', inArc: { port: 0, starboard: 3 }, side: 'starboard', holding: false, ground: null });
    w.holder.hurt('battery:heavy-s1', 1000);
    expect(factsFor(w, fight).inArc.starboard).toBe(2);
  });

  it('holds over a world only when there is one and the ship is still', () => {
    const { w, fight } = engaged();
    fight.world = { dir: [0, -1, 0] };
    expect(factsFor(w, fight).holding).toBe(true);
    w.give({ type: 'course', yaw: 0, pitch: 0, throttle: 1 });
    run(w, fight, 20);
    expect(w.ship().motion.speed).toBeGreaterThan(HOLD);
    expect(factsFor(w, fight).holding).toBe(false);
  });
});

describe('each heavy attack', () => {
  it('is the ship’s one attack order, from the command station, with a long cooldown', () => {
    const { w, fight } = engaged();
    w.stand('gunnery');
    expect(readyAttack(w, fight, 'broadside')).toEqual({ ok: false, why: 'station' });
    w.stand('command');
    expect(readyAttack(w, fight, 'broadside')).toEqual({ ok: true, why: null });
    expect(w.ship().last).toEqual({ type: 'attack', by: 'player' });
    expect(readyAttack(w, fight, 'broadside').why).toBe('cooldown');
    expect(attackRows(w.ship(), w.now).find((r) => r.id === 'broadside').wait).toBe(ATTACKS.broadside.cooldown);
    run(w, fight, ATTACKS.broadside.cooldown + 0.5);
    expect(readyAttack(w, fight, 'broadside').ok).toBe(true);
  });

  it('broadside: every heavy gun of the bearing beam fires at once, and none of the other', () => {
    const { w, fight } = engaged();
    readyAttack(w, fight, 'broadside');
    w.step(0.05);
    fight.step(0.05);
    const heavy = fight.battle.bolts.filter((b) => b.kind === 'heavy' && b.by === 'ship');
    expect(heavy).toHaveLength(3);
    expect(heavy.every((b) => b.velocity[0] > 0)).toBe(true);
  });

  it('broadside needs the bridge, a target and two heavy guns bearing', () => {
    const { w, fight } = engaged();
    w.holder.hurt('battery:heavy-s1', 1000);
    w.holder.hurt('battery:heavy-s2', 1000);
    expect(readyAttack(w, fight, 'broadside').why).toBe('heavy');
    const b = engaged();
    b.w.holder.hurt('bridge', 1000);
    expect(readyAttack(b.w, b.fight, 'broadside').why).toBe('bridge');
    const c = engaged();
    c.w.give({ type: 'target', id: null });
    expect(readyAttack(c.w, c.fight, 'broadside').why).toBe('target');
    expect(whyWords('heavy')).toMatch(/beam/);
  });

  it('ion barrage: strips the target’s shields and leaves its hull', () => {
    const { w, fight, flag } = engaged();
    const hull = flag.hull;
    expect(readyAttack(w, fight, 'ionBarrage').ok).toBe(true);
    run(w, fight, 8);
    expect(flag.shields).toBeLessThan(flag.shieldsMax);
    expect(flag.hull).toBe(hull);
    const blind = engaged();
    blind.w.holder.hurt('sensors', 1000);
    expect(readyAttack(blind.w, blind.fight, 'ionBarrage').why).toBe('sensors');
  });

  it('tractor: holds the target to the ship’s own way for its time, then lets it go', () => {
    const { w, fight, flag } = engaged();
    w.give({ type: 'course', yaw: 0, pitch: 0, throttle: 1 });
    run(w, fight, 30);
    expect(readyAttack(w, fight, 'tractor').ok).toBe(true);
    run(w, fight, 1);
    expect(flag.velocity[2]).toBeCloseTo(-w.ship().motion.speed, 6);
    const gap = flag.at[2] - w.pose.at[2];
    run(w, fight, 5);
    expect(flag.at[2] - w.pose.at[2]).toBeCloseTo(gap, 0);
    run(w, fight, ATTACKS.tractor.lasts);
    expect(flag.held).toBeNull();
    const dead = engaged();
    dead.w.holder.hurt('tractor', 1000);
    expect(readyAttack(dead.w, dead.fight, 'tractor').why).toBe('tractor');
  });

  it('squadrons: the hangar’s fighters go out to the target and hurt it; a dead hangar sends none', () => {
    const { w, fight, flag } = engaged();
    const whole = flag.shields + flag.hull;
    w.give({ type: 'target', id: 'corvette-2' });
    const corvette = fight.battle.foes[1];
    const before = corvette.shields + corvette.hull;
    expect(readyAttack(w, fight, 'squadrons').ok).toBe(true);
    run(w, fight, 1);
    expect(fight.battle.friends).toHaveLength(SQUADRON);
    expect(fight.battle.friends.every((f) => f.target === 'corvette-2')).toBe(true);
    run(w, fight, 40);
    expect(corvette.shields + corvette.hull).toBeLessThan(before);
    expect(flag.shields + flag.hull).toBe(whole);
    const out = engaged();
    out.w.holder.hurt('hangar', 1000);
    expect(readyAttack(out.w, out.fight, 'squadrons').why).toBe('hangar');
  });

  it('orbital strike: only holding still over a world with a ground target, then fire falls for its time', () => {
    const { w, fight } = engaged();
    expect(readyAttack(w, fight, 'orbitalStrike').why).toBe('hover');
    fight.world = { dir: [0, -1, 0] };
    expect(readyAttack(w, fight, 'orbitalStrike').why).toBe('target');
    fight.ground = 'the site under the keel';
    expect(readyAttack(w, fight, 'orbitalStrike').ok).toBe(true);
    run(w, fight, ATTACKS.orbitalStrike.lasts + 1);
    expect(fight.strikes).toBeGreaterThanOrEqual(14);
    expect(fight.strikes).toBeLessThanOrEqual(17);
    const falling = engaged();
    falling.fight.world = { dir: [0, -1, 0] };
    falling.fight.ground = 'x';
    readyAttack(falling.w, falling.fight, 'orbitalStrike');
    run(falling.w, falling.fight, 2);
    expect(falling.fight.battle.bolts.some((b) => b.by === 'strike' && b.velocity[1] < -500)).toBe(true);
  });
});
