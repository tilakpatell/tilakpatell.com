import { afterEach, describe, expect, it } from 'vitest';
import { release } from '../../../lib/capital/flown';
import { BAY } from '../../../lib/capital/hangar';
import { effectsOf, scarsOf } from '../../../lib/capital/systems';
import { readyAttack } from './attackRules';
import { AIMS, enemyFire, GUN_RANGE, nearGun, mountsOf, MOUNTS, nearestSystem, outWords, sensorReach, SENSORS, SHIELDED, TAKEN, takeHit } from './damageRules';
import { createFight } from './fight';
import { fireByHand } from './gunnery';
import { helmInput, steer } from './helmRules';
import { createWatch } from './watch';
import { whyWords } from './words';

afterEach(() => release('destroyer'));

const side = { ships: [{ kind: 'moncal', metres: 1200 }], fighters: [{ kind: 'xwing', metres: 13.4 }] };
function ship({ squadron = 0, range = 4000 } = {}) {
  release('destroyer');
  const w = createWatch();
  const fight = createFight(w);
  fight.arm(side, { squadron, range });
  for (const f of fight.battle.foes) if (!f.small) f.hull = f.hullMax = 1e6;
  w.spawn('command');
  return { w, fight };
}
const run = (w, fight, seconds) => {
  const all = [];
  for (let t = 0; t < seconds; t += 0.05) {
    w.step(0.05);
    fight.step(0.05);
    all.push(...fight.drain());
  }
  return all;
};
const held = (codes) => (code) => Number(codes.includes(code));

describe('where the ship is hit', () => {
  it('has a place on the hull for every system, each battery its own', () => {
    const { w } = ship();
    const mounts = mountsOf(w.ship());
    for (const id of Object.keys(w.ship().systems)) expect(mounts[id]?.size).toBeGreaterThan(0);
    expect(nearestSystem([0, 300, 515])).toBe('bridge');
    expect(nearestSystem([10, -10, 760])).toBe('engines');
    expect(nearestSystem([0, -60, -100])).toBe('hangar');
  });

  it('takes a hit on the shields while they stand, and on the system itself once they are down', () => {
    const { w } = ship();
    const dealt = 40 * TAKEN;
    expect(takeHit(w, 'engines', 'heavy')).toEqual({ system: 'engines', shield: true, amount: dealt * (1 - SHIELDED) });
    expect(w.ship().systems.shields.health).toBeCloseTo(100 - dealt * SHIELDED, 9);
    expect(w.ship().systems.engines.health).toBeCloseTo(100 - dealt * (1 - SHIELDED), 9);
    w.holder.hurt('shields', 1000);
    expect(takeHit(w, 'engines', 'heavy')).toMatchObject({ shield: false, amount: dealt });
    const before = w.ship().systems.engines.health;
    expect(takeHit(w, 'engines', 'ion').amount).toBe(0);
    expect(w.ship().systems.engines.health).toBe(before);
  });
});

describe('the enemy shoots back', () => {
  it('a ship in range lays a heavy bolt on one of the systems in turn, and it lands when it arrives', () => {
    const { w, fight } = ship();
    enemyFire(w, fight, 0);
    const bolt = fight.battle.bolts.find((b) => b.by === 'moncal-1');
    expect(bolt).toMatchObject({ kind: 'heavy', aim: AIMS[0] });
    expect(run(w, fight, 3).filter((e) => e.type === 'struck')).toEqual([]);
    const hits = run(w, fight, 6).filter((e) => e.type === 'struck');
    expect(hits.length).toBeGreaterThan(0);
    expect(hits[0]).toMatchObject({ system: 'shields', shield: true, kind: 'heavy' });
    expect(w.ship().systems.shields.health).toBeLessThan(100);
  });

  it('wears the shields down over a minute or more under a whole line, not in seconds; one cruiser alone the crews hold off', () => {
    release('destroyer');
    const w = createWatch();
    const fight = createFight(w);
    fight.arm({ ships: [{ kind: 'moncal', metres: 1200 }, { kind: 'corvette', metres: 150 }, { kind: 'corvette', metres: 150 }, { kind: 'nebulon', metres: 300 }], fighters: [] }, { squadron: 0, range: 4000 });
    run(w, fight, 30);
    const after = w.ship().systems.shields.health;
    expect(after).toBeGreaterThan(40);
    expect(after).toBeLessThan(100);
    const alone = ship();
    run(alone.w, alone.fight, 30);
    expect(alone.w.ship().systems.shields.health).toBeGreaterThan(95);
  });

  it('fires from the ship’s own guns where its model has them: the few nearest, in turn, in its side’s colour', () => {
    release('destroyer');
    const w = createWatch();
    const fight = createFight(w);
    // a Venator abeam, its turrets as the galaxy measures them
    const guns = [[0.06, -0.02, 0.03], [-0.06, -0.02, 0.03], [0.07, -0.01, 0.24], [-0.07, -0.01, 0.24]];
    fight.arm({ ships: [{ kind: 'venator', metres: 1137, guns, fire: 'republic' }], fighters: [] }, { squadron: 0, range: 4000 });
    const foe = fight.battle.foes[0];
    const starts = new Set();
    for (let i = 0; i < 4; i++) {
      foe.next = 0;
      enemyFire(w, fight, 0);
      const bolt = fight.battle.bolts.at(-1);
      expect(bolt.side).toBe('republic');
      expect(Math.hypot(bolt.at[0] - foe.at[0], bolt.at[1] - foe.at[1], bolt.at[2] - foe.at[2])).toBeGreaterThan(30);
      expect(Math.hypot(bolt.at[0] - foe.at[0], bolt.at[1] - foe.at[1], bolt.at[2] - foe.at[2])).toBeLessThan(1137 / 2);
      starts.add(bolt.at.map((v) => v.toFixed(1)).join());
    }
    expect(starts.size).toBe(4);
    // the first gun taken is the one nearest the ship: on the side that faces her
    expect(foe.guns[nearGun(foe, w.pose.at, 0)][0]).toBeLessThan(0);
    // and the bolts still land
    expect(run(w, fight, 12).some((e) => e.type === 'struck')).toBe(true);
  });

  it('holds its fire out of range, and looks at only a few foes a frame', () => {
    const far = ship({ range: GUN_RANGE + 2000 });
    run(far.w, far.fight, 10);
    expect(far.fight.battle.bolts.filter((b) => b.by !== 'ship')).toEqual([]);
    const { w, fight } = ship({ squadron: 6 });
    enemyFire(w, fight, 0, 2);
    expect(fight.battle.bolts.filter((b) => b.by !== 'ship').length).toBeLessThanOrEqual(2);
  });

  it('fighters go for the batteries and the sensors', () => {
    const { w, fight } = ship({ squadron: 6 });
    for (const id of Object.keys(w.ship().batteries)) w.holder.hurt(`battery:${id}`, 1000);
    const struck = run(w, fight, 40).filter((e) => e.type === 'struck' && e.kind === 'fighter');
    expect(struck.length).toBeGreaterThan(0);
    expect(struck.every((e) => e.system === 'shields' || e.system === 'sensors' || e.system.startsWith('battery:'))).toBe(true);
  });
});

describe('a system knocked out takes its ability with it, in the scene', () => {
  it('engines: the helm’s orders are taken and the ship no longer answers', () => {
    const { w, fight } = ship();
    w.holder.hurt('engines', 1000);
    expect(steer(w, helmInput(held(['KeyD', 'KeyW']), null), 1).ok).toBe(true);
    // (until the crews have it back past a quarter: ten seconds on, at two crews)
    run(w, fight, 5);
    expect(w.ship().motion.yawRate).toBe(0);
    expect(w.ship().motion.speed).toBe(0);
    expect(outWords(w.ship())).toBe('Out of action: engines');
    run(w, fight, 15);
    expect(w.ship().motion.yawRate).toBeGreaterThan(0);
    expect(outWords(w.ship())).toBe('');
  });

  it('engines hurt: a slower turn', () => {
    const whole = ship();
    steer(whole.w, helmInput(held(['KeyD']), null), 1);
    run(whole.w, whole.fight, 20);
    const full = whole.w.ship().motion.yawRate;
    const hurt = ship({ range: 20000 });
    hurt.w.holder.hurt('engines', 60);
    steer(hurt.w, helmInput(held(['KeyD']), null), 1);
    run(hurt.w, hurt.fight, 1);
    for (let t = 0; t < 19; t += 0.05) hurt.w.holder.step(0.05, 0, { crews: 0 });
    expect(hurt.w.ship().motion.yawRate).toBeLessThan(full);
    expect(hurt.w.ship().motion.yawRate).toBeGreaterThan(0);
  });

  it('hangar: no launch, and it says so', () => {
    const { w } = ship();
    w.holder.hurt('hangar', 1000);
    w.stand('hangar');
    expect(w.give({ type: 'launch' })).toEqual({ ok: false, why: 'hangar' });
    expect(whyWords('hangar')).toBe('Hangar out of action');
  });

  it('sensors: blind, the ship’s own batteries fall silent; a gun laid by hand still fires', () => {
    const { w, fight } = ship({ range: 20000 });
    fight.nextTarget();
    fight.battle.foes[0].at = [3000, 0, 0];
    w.holder.hurt('sensors', 1000);
    expect(sensorReach(w.ship())).toBe(0);
    fight.step(0.05);
    expect(fight.battle.bolts.filter((b) => b.by === 'ship')).toEqual([]);
    w.stand('gunnery');
    expect(fireByHand(w, fight.battle, 'starboard-1', [1, 0, 0]).ok).toBe(true);
    expect(sensorReach(createWatch().ship())).toBe(0);
    release('destroyer');
    expect(sensorReach(createWatch().ship())).toBe(SENSORS);
  });

  it('a battery: its gun is refused, and the broadside counts one fewer', () => {
    const { w, fight } = ship();
    w.holder.hurt('battery:starboard-1', 1000);
    w.stand('gunnery');
    expect(fireByHand(w, fight.battle, 'starboard-1', [1, 0, 0])).toEqual({ ok: false, why: 'out' });
    expect(effectsOf(w.ship().systems).batteries).not.toContain('starboard-1');
  });

  it('shields, bridge and tractor: no shield over a hit, no broadside, no hold', () => {
    const { w, fight } = ship();
    fight.nextTarget();
    w.holder.hurt('bridge', 1000);
    expect(readyAttack(w, fight, 'broadside').why).toBe('bridge');
    expect(readyAttack(w, fight, 'tractor').why).toBe('tractor');
    w.holder.hurt('shields', 1000);
    expect(takeHit(w, 'hangar', 'heavy').shield).toBe(false);
  });
});

describe('the crews and the marks', () => {
  it('repair a knocked-out system over time, and it works again only past a quarter', () => {
    const { w, fight } = ship({ range: 20000 });
    w.holder.hurt('hangar', 1000);
    run(w, fight, 5);
    expect(effectsOf(w.ship().systems).launches).toBe(false);
    run(w, fight, 8);
    expect(w.ship().systems.hangar.health).toBeGreaterThan(25);
    expect(effectsOf(w.ship().systems).launches).toBe(true);
    w.stand('hangar');
    expect(w.give({ type: 'launch' }).ok).toBe(true);
    expect(BAY.launch).toBeGreaterThan(0);
  });

  it('leave a scorch, then a hole, then a fire on the hull where the system sits', () => {
    const { w } = ship();
    const marks = () => scarsOf(w.ship().systems, mountsOf(w.ship())).filter((s) => s.id === 'engines').map((s) => s.kind).sort();
    expect(marks()).toEqual([]);
    w.holder.hurt('engines', 30);
    expect(marks()).toEqual(['scorch']);
    w.holder.hurt('engines', 30);
    expect(marks()).toEqual(['hole', 'scorch']);
    w.holder.hurt('engines', 100);
    expect(marks()).toEqual(['fire', 'hole', 'scorch']);
    expect(scarsOf(w.ship().systems, mountsOf(w.ship())).find((s) => s.id === 'engines').at).toEqual(MOUNTS.engines.at);
  });
});
