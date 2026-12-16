import { afterEach, describe, expect, it, vi } from 'vitest';
import { KINDS, inArc } from '../../../lib/capital/batteries';
import { release } from '../../../lib/capital/flown';
import * as orders from '../../../lib/capital/orders';
import { addFoe, createBattle, GUN_HEALTH, gunAt, gunWorks, RANGE, spawnBolt, stepBattle } from './battle';
import { createFight } from './fight';
import { lineFrom } from './foeLine';
import { boltFrom, fireByHand, layIn, leadOn, shipFire, SLICE } from './gunnery';
import { createWatch } from './watch';

afterEach(() => {
  release('destroyer');
  vi.restoreAllMocks();
});

const gunner = () => {
  const w = createWatch();
  w.spawn('gunnery');
  return w;
};
const STARBOARD = [1, 0, 0];
const run = (battle, seconds, each) => {
  const all = [];
  for (let t = 0; t < seconds; t += 0.02) {
    each?.(0.02);
    all.push(...stepBattle(battle, 0.02));
  }
  return all;
};

describe('a battery laid by hand', () => {
  it('points only where its arc lets it, however far the gunner looks', () => {
    const b = gunner().ship().batteries['starboard-1'];
    expect(inArc(b, layIn(b, STARBOARD))).toBe(true);
    layIn(b, STARBOARD).forEach((v, i) => expect(v).toBeCloseTo(STARBOARD[i], 9));
    // looking to port from a starboard gun: held at its stop, still inside the arc
    const held = layIn(b, [-1, 0, -0.2]);
    expect(inArc(b, held)).toBe(true);
    expect(inArc(b, layIn(b, [0, -1, 0]))).toBe(true);
  });

  it('fires through the ship’s one order, from the gunnery station only', () => {
    const spy = vi.spyOn(orders, 'order');
    const w = gunner();
    const battle = createBattle();
    expect(fireByHand(w, battle, 'starboard-1', STARBOARD)).toEqual({ ok: true, why: null });
    expect(spy.mock.calls.at(-1)[1]).toMatchObject({ type: 'fire', by: 'player', station: 'gunnery', battery: 'starboard-1' });
    expect(battle.bolts).toHaveLength(1);
    w.stand('command');
    expect(fireByHand(w, battle, 'starboard-2', STARBOARD).why).toBe('station');
    expect(battle.bolts).toHaveLength(1);
  });

  it('is refused while it reloads, outside its arc and once it has overheated, and no bolt leaves', () => {
    const w = gunner();
    const battle = createBattle();
    fireByHand(w, battle, 'starboard-1', STARBOARD);
    expect(fireByHand(w, battle, 'starboard-1', STARBOARD).why).toBe('reload');
    expect(fireByHand(w, battle, 'starboard-2', [-1, 0, 0]).why).toBe('arc');
    // a heavy gun sheds a shot's heat in its own reload; a point-defence gun fired flat out does not
    let last, shots = 0;
    for (; shots < 400; shots++) {
      w.step(0.1);
      w.step(0.06);
      last = fireByHand(w, battle, 'defence-1', [0, 1, 0]);
      if (!last.ok) break;
    }
    expect(last.why).toBe('heat');
    expect(shots).toBeGreaterThan(50);
    expect(fireByHand(w, battle, 'no-such', STARBOARD).why).toBe('battery');
    const before = battle.bolts.length;
    fireByHand(w, battle, 'defence-1', [0, 1, 0]);
    expect(battle.bolts).toHaveLength(before);
  });

  it('sends a bolt that takes its real time to arrive, and carries the ship’s own way', () => {
    const w = gunner();
    const battle = createBattle();
    const b = w.ship().batteries['starboard-1'];
    const foe = addFoe(battle, { id: 'cruiser', kind: 'moncal', at: [b.at[0] + 3000, b.at[1], b.at[2]], radius: 100, hull: 500, shields: 0 });
    fireByHand(w, battle, 'starboard-1', STARBOARD);
    // 2,900 m to its skin at 600 m/s: not there after four seconds, there by five
    expect(run(battle, 4)).toEqual([]);
    const hits = run(battle, 1);
    expect(hits).toHaveLength(1);
    expect(hits[0]).toMatchObject({ type: 'hit', kind: 'heavy', shield: false });
    expect(foe.hull).toBe(500 - KINDS.heavy.damage);
    const under = createWatch();
    under.spawn('command');
    under.give({ type: 'course', yaw: 0, pitch: 0, throttle: 1 });
    for (let t = 0; t < 30; t += 0.1) under.step(0.1);
    const v = boltFrom(under, b, STARBOARD).velocity;
    expect(v[0]).toBeCloseTo(KINDS.heavy.speed, 6);
    expect(v[2]).toBeCloseTo(-under.ship().motion.speed, 6);
  });

  it('misses a crossing target fired at straight, and meets it when led', () => {
    const w = gunner();
    const b = w.ship().batteries['starboard-1'];
    const make = () => {
      const battle = createBattle();
      const foe = addFoe(battle, { id: 'corvette', kind: 'corvette', at: [b.at[0] + 3000, b.at[1], b.at[2]], velocity: [0, 0, -150], radius: 45, hull: 100, shields: 0 });
      return { battle, foe };
    };
    const straight = make();
    spawnBolt(straight.battle, boltFrom(w, b, STARBOARD));
    expect(run(straight.battle, 8)).toEqual([]);
    const led = make();
    const aim = leadOn(w, b, led.foe);
    expect(aim.bears).toBe(true);
    expect(aim.t).toBeGreaterThan(4.5);
    spawnBolt(led.battle, boltFrom(w, b, aim.dir));
    expect(run(led.battle, 8).map((e) => e.type)).toEqual(['hit']);
  });
});

describe('what a bolt does', () => {
  const one = (kind, foe) => {
    const battle = createBattle();
    const f = addFoe(battle, { id: 'x', kind: 'x', at: [100, 0, 0], radius: 20, hull: 100, shields: 50, ...foe });
    spawnBolt(battle, { kind, at: [0, 0, 0], velocity: [KINDS[kind].speed, 0, 0] });
    return { f, events: run(battle, 1) };
  };

  it('an ion bolt strips shields and never touches the hull', () => {
    const { f, events } = one('ion');
    expect(f.shields).toBe(50 - KINDS.ion.damage);
    expect(f.hull).toBe(100);
    expect(events[0]).toMatchObject({ type: 'hit', shield: true });
    expect(one('ion', { shields: 0 }).f.hull).toBe(100);
  });

  it('a heavy bolt takes shields first and hull with what is left', () => {
    const { f } = one('heavy', { shields: 10 });
    expect(f.shields).toBe(0);
    expect(f.hull).toBe(100 - (KINDS.heavy.damage - 10));
  });

  it('a point-defence bolt harms a fighter and is spent on a ship', () => {
    expect(one('defence').events[0].type).toBe('spent');
    expect(one('defence').f.hull).toBe(100);
    const fighter = one('defence', { small: true, hull: 6, shields: 0 });
    expect(fighter.f.hull).toBe(6 - KINDS.defence.damage);
  });

  it('kills at no hull, and is spent at the end of its range', () => {
    const { events } = one('heavy', { hull: 10, shields: 0 });
    expect(events[0].type).toBe('kill');
    const battle = createBattle();
    spawnBolt(battle, { kind: 'heavy', at: [0, 0, 0], velocity: [600, 0, 0] });
    run(battle, RANGE / 600 + 0.5);
    expect(battle.bolts).toHaveLength(0);
  });
});

describe('the ship’s own fire', () => {
  const fight = () => {
    const w = createWatch();
    w.spawn('command');
    const battle = createBattle();
    const b = w.ship().batteries['starboard-1'];
    addFoe(battle, { id: 'flag', kind: 'moncal', at: [4000, b.at[1], b.at[2]], radius: 300, hull: 600, shields: 300 });
    addFoe(battle, { id: 'f1', kind: 'xwing', small: true, at: [0, 600, 0], radius: 8, hull: 6 });
    return { w, battle };
  };

  it('looks at only a few batteries a frame, and gets round them all', () => {
    const { w, battle } = fight();
    w.give({ type: 'target', id: 'flag' });
    const spy = vi.spyOn(w.holder, 'give');
    let cursor = shipFire(w, battle, 0);
    expect(cursor).toBe(SLICE);
    expect(spy.mock.calls.length).toBeLessThanOrEqual(SLICE);
    const n = Object.keys(w.ship().batteries).length;
    for (let i = 0; i < n; i++) cursor = shipFire(w, battle, cursor);
    const fired = new Set(spy.mock.calls.map(([o]) => o.battery));
    // all four starboard turrets and the starboard ion gun bear on a flagship to starboard; no port gun does
    expect([...fired].filter((id) => /^(starboard|ion-s)/.test(id)).length).toBe(5);
    expect([...fired].some((id) => /^port|-p\d/.test(id))).toBe(false);
    expect(spy.mock.calls.every(([o]) => o.by === 'officer' && o.type === 'fire')).toBe(true);
  });

  it('fires point-defence only at fighters, and the heavy guns never at one', () => {
    const { w, battle } = fight();
    const spy = vi.spyOn(w.holder, 'give');
    let cursor = 0;
    for (let i = 0; i < 8; i++) cursor = shipFire(w, battle, cursor);
    // no target chosen: only the point-defence guns have fired, at the fighter
    expect(spy.mock.calls.length).toBeGreaterThan(0);
    expect(spy.mock.calls.every(([o]) => o.battery.startsWith('defence') && o.target.small)).toBe(true);
    w.give({ type: 'target', id: 'f1' });
    spy.mockClear();
    for (let i = 0; i < 8; i++) cursor = shipFire(w, battle, cursor);
    expect(spy.mock.calls.some(([o]) => /^(port|starboard|ion)/.test(o.battery))).toBe(false);
  });

  it('lays every point-defence gun on the fighter the player has marked, not the nearest', () => {
    const { w, battle } = fight();
    // a second fighter, far off to port: the nearest is f1 overhead
    addFoe(battle, { id: 'f2', kind: 'xwing', small: true, at: [-2500, 100, 0], radius: 8, hull: 6 });
    const spy = vi.spyOn(w.holder, 'give');
    let cursor = 0;
    for (let i = 0; i < 8; i++) cursor = shipFire(w, battle, cursor, { marked: 'f2' });
    const shots = spy.mock.calls.map(([o]) => o).filter((o) => o.battery.startsWith('defence'));
    expect(shots.length).toBeGreaterThan(0);
    // laid to port (−x), where f2 is, not up at f1
    expect(shots.every((o) => o.target.dir[0] < 0 && Math.abs(o.target.dir[1]) < 0.5)).toBe(true);
  });

  it('goes back to the nearest fighter once the marked one is gone', () => {
    const { w, battle } = fight();
    const f2 = addFoe(battle, { id: 'f2', kind: 'xwing', small: true, at: [-2500, 100, 0], radius: 8, hull: 6 });
    f2.hull = 0;
    const spy = vi.spyOn(w.holder, 'give');
    let cursor = 0;
    for (let i = 0; i < 8; i++) cursor = shipFire(w, battle, cursor, { marked: 'f2' });
    const shots = spy.mock.calls.map(([o]) => o).filter((o) => o.battery.startsWith('defence'));
    expect(shots.length).toBeGreaterThan(0);
    expect(shots.every((o) => o.target.dir[1] > 0.5)).toBe(true);
  });

  it('marks only a fighter, and clears the mark on null', () => {
    const w = createWatch();
    const f = createFight(w);
    addFoe(f.battle, { id: 'x', kind: 'xwing', small: true, at: [0, 0, -900], radius: 8, hull: 6 });
    addFoe(f.battle, { id: 's', kind: 'moncal', at: [3000, 0, 0], radius: 300, hull: 600 });
    expect(f.mark('x')).toBe('x');
    expect(f.mark('s')).toBe(null);
    f.mark('x');
    expect(f.mark(null)).toBe(null);
  });

  it('leaves the gunner’s own battery to the gunner', () => {
    const { w, battle } = fight();
    w.give({ type: 'target', id: 'flag' });
    const spy = vi.spyOn(w.holder, 'give');
    let cursor = 0;
    for (let i = 0; i < 8; i++) cursor = shipFire(w, battle, cursor, { manned: 'starboard-1' });
    expect(spy.mock.calls.some(([o]) => o.battery === 'starboard-1')).toBe(false);
  });
});

describe('who the ship fights', () => {
  const side = { ships: [{ kind: 'moncal', metres: 1200 }, { kind: 'corvette', metres: 150, name: 'Tantive IV' }, { kind: 'nebulon', metres: 300 }], fighters: [{ kind: 'xwing', metres: 13.4 }, { kind: 'ywing', metres: 16 }] };

  it('lays the galaxy’s line off the starboard beam, its flagship abeam, none of them overlapping', () => {
    const line = lineFrom(side, { range: 5000, squadron: 4 });
    const ships = line.filter((f) => !f.small);
    expect(ships.map((f) => f.kind)).toEqual(['moncal', 'corvette', 'nebulon']);
    expect(ships[0].at).toEqual([5000, -120, 0]);
    expect(ships[1].name).toBe('Tantive IV');
    for (const a of ships) for (const b of ships) if (a !== b) expect(Math.hypot(a.at[0] - b.at[0], a.at[2] - b.at[2])).toBeGreaterThan(a.radius + b.radius);
    expect(line.filter((f) => f.small).map((f) => f.kind)).toEqual(['xwing', 'ywing', 'xwing', 'ywing']);
  });

  it('flies its fighters round the ship as it moves', () => {
    let centre = [0, 0, 0];
    const battle = createBattle();
    for (const f of lineFrom(side, { squadron: 2, round: () => centre })) addFoe(battle, f);
    stepBattle(battle, 0.1);
    const f = battle.foes.find((x) => x.small);
    expect(Math.hypot(f.at[0], f.at[2])).toBeCloseTo(f.orbit.r, 6);
    centre = [9000, 0, 0];
    stepBattle(battle, 0.1);
    expect(Math.hypot(f.at[0] - 9000, f.at[2])).toBeCloseTo(f.orbit.r, 6);
  });
});

describe('a ship taken apart by its guns', () => {
  const guns = [[-0.06, 0, 0.03], [0.06, 0, 0.03], [-0.07, 0, 0.24], [0.07, 0, 0.24]];
  function engaged() {
    const w = createWatch();
    const fight = createFight(w);
    fight.arm({ ships: [{ kind: 'venator', metres: 1137, guns, fire: 'republic' }], fighters: [] }, { squadron: 0, range: 3000 });
    const foe = fight.battle.foes[0];
    foe.hull = foe.hullMax = 1e6;
    foe.shields = 0;
    w.spawn('command');
    fight.nextTarget();
    return { w, fight, foe };
  }

  it('takes the target’s guns one after another from the command station, then the whole ship again', () => {
    const { w, fight } = engaged();
    expect(fight.nextPart()).toMatchObject({ ok: true, part: 0, of: 4 });
    expect(w.ship().targetPart).toBe('gun:0');
    expect(fight.nextPart().part).toBe(1);
    fight.nextPart();
    fight.nextPart();
    expect(fight.nextPart()).toMatchObject({ ok: true, part: null });
    expect(w.ship().targetPart).toBeNull();
    w.stand('gunnery');
    expect(fight.nextPart()).toMatchObject({ ok: false, why: 'station' });
  });

  it('lays the batteries on that gun, and the bolts strike it and nothing else of the ship', () => {
    const { w, fight, foe } = engaged();
    fight.nextPart();
    const hull = foe.hull;
    const seen = [];
    for (let t = 0; t < 40 && gunWorks(foe, 0); t += 0.05) {
      w.step(0.05);
      fight.step(0.05);
      seen.push(...fight.drain().filter((e) => e.type === 'part'));
    }
    expect(seen.length).toBeGreaterThan(0);
    expect(seen.every((e) => e.part === 0)).toBe(true);
    // each landed at the gun's own mount, not on the ship's sphere
    const mount = gunAt(foe, 0);
    expect(Math.hypot(...seen[0].at.map((v, i) => v - mount[i]))).toBeLessThan(40);
    expect(foe.gunHealth[0]).toBe(0);
    expect(seen.at(-1).out).toBe(true);
    expect(foe.gunHealth.slice(1)).toEqual([GUN_HEALTH, GUN_HEALTH, GUN_HEALTH]);
    expect(foe.hull).toBe(hull);
  });

  it('a gun knocked out fires no more, and a ship with none left is silent', () => {
    const { w, fight, foe } = engaged();
    foe.gunHealth = [0, 0, 0, GUN_HEALTH];
    const from = new Set();
    for (let i = 0; i < 6; i++) {
      foe.next = 0;
      fight.step(0.01);
      const b = fight.battle.bolts.filter((x) => x.by === foe.id).at(-1);
      from.add(b.at.map((v) => Math.round(v)).join());
    }
    // every shot from the one gun left (the ship drifts a little between them)
    const last = gunAt(foe, 3);
    for (const b of fight.battle.bolts.filter((x) => x.by === foe.id)) expect(Math.abs(b.at[0] - last[0])).toBeLessThan(400);
    foe.gunHealth = [0, 0, 0, 0];
    fight.battle.bolts.length = 0;
    for (let t = 0; t < 30; t += 0.05) {
      w.step(0.05);
      fight.step(0.05);
    }
    expect(fight.battle.bolts.filter((x) => x.by === foe.id)).toEqual([]);
    expect(fight.nextPart()).toMatchObject({ ok: false, why: 'parts' });
    expect(from.size).toBeGreaterThan(0);
  });

  it('a ship’s shields take a hit on its gun first', () => {
    const { w, fight, foe } = engaged();
    foe.shields = foe.shieldsMax = 200;
    fight.nextPart();
    for (let t = 0; t < 8; t += 0.05) {
      w.step(0.05);
      fight.step(0.05);
    }
    expect(foe.shields).toBeLessThan(200);
    expect(foe.gunHealth[0]).toBe(GUN_HEALTH);
  });
});
