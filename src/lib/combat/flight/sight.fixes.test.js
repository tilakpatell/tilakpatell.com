import { describe, expect, it } from 'vitest';
import { AIM, aimAngles, dirTo, intercept } from './targeting';
import { WEAPONS } from '../../arms/ship';
import { ahead, createSight, shotReach } from './sight';
import { DT, T, feed, fresh, ship, v } from './fixtures/fight';

describe('the T ring', () => {
  const [a, b, c] = [T('a', 0, 0, -20), T('b', 5, 0, -20), T('c', -9, 0, -20)];
  const facing = (t) => ({ ...ship, heading: aimAngles(dirTo(ship, t.at)).heading });
  const press = (st, sight, s) => ((st.cycle = 1), sight.update(s, [a, b, c], DT, feed()), st.lock.id);
  const start = () => {
    const st = fresh();
    const sight = createSight(st);
    sight.update(ship, [a, b, c], DT, feed());
    return [st, sight, [st.lock.id, press(st, sight, ship)]]; // (the ring a, b, c; the lock b)
  };

  it.each([0.3, 3, 10])('keeps the ring between presses %s s apart', (gap) => {
    const [st, sight, ids] = start();
    for (const t of [b, c]) {
      for (let s = 0; s < gap; s += DT) sight.update(facing(t), [a, b, c], DT, feed());
      ids.push(press(st, sight, facing(t)));
    }
    expect(ids).toEqual(['a', 'b', 'c', 'a']);
  });

  it('starts the ring again when the lock is written from outside, or lost', () => {
    const after = (cut) => {
      const [st, sight] = start();
      cut(st, sight);
      sight.update(facing(b), [a, b, c], DT, feed());
      return press(st, sight, facing(b)); // (round the nose afresh: b, a, c)
    };
    expect(after((st) => (st.lock = { id: 'b', out: 0, manual: true }))).toBe('a'); // (a tap, a pose or a check)
    expect(after((st, sight) => sight.update(facing(b), [], DT, feed()))).toBe('a'); // (lost)
  });
});

describe('the selected weapon', () => {
  const lone = (o, z, vel) => {
    const st = fresh();
    const sight = createSight(st);
    sight.update(ship, [T('a', 0, 0, z, vel)], DT, o);
    return [st, sight];
  };
  it('reads a weapon’s shot speed and life, adding the ship’s forward speed', () => {
    expect([shotReach(WEAPONS.spread, { ...ship, speed: 3.3 }), shotReach(WEAPONS.darkmatter, { ...ship, speed: -2 })]).toEqual([{ speed: 57.3, life: 0.4675 }, { speed: 22.8, life: 2.04 }]);
  });
  it('never calls the spread hot past 0.4675 s; leads dark matter 1.79 s to a hunter 30 out at 6', () => {
    const o = shotReach(WEAPONS.spread, ship, feed());
    const hot = [];
    for (let d = 10; d <= 60; d += 0.5) if (lone(o, -d)[0].hot) hot.push(lone(o, -d)[0].lead.t);
    expect([hot.length, Math.max(...hot) <= 0.4675, lone(feed(), -26)[0].hot]).toEqual([31, true, true]); // (10 to 25 out; the blaster's 26)
    const [st, sight] = lone(shotReach(WEAPONS.darkmatter, ship, feed()), -30, v(0, 0, -6));
    expect([st.lead.t, st.lead.z].map((n) => n.toFixed(9))).toEqual(['1.785714286', '-40.714285714']);
    expect([sight.inReach(), sight.nudge(ship, { turn: 0, climb: 0 }, 1) !== null]).toEqual([true, true]);
  });
  it('is hot by Force Focus’s help at 0.25 rad, assist 2.5, never on a pilot', () => {
    const hotOn = (more) => {
      const st = fresh();
      // (as powers.aim: Focus's 2.5 onto the game's ships, never a pilot)
      createSight(st).update(ship, [{ ...T('a', -20 * Math.sin(0.25), 0, -20 * Math.cos(0.25)), ...more }], DT, feed({ help: () => ({ assist: st.lockTarget?.peer ? 1 : 2.5 }) }));
      return st.hot;
    };
    expect([hotOn({}), hotOn({ peer: 'x' })]).toEqual([true, false]);
  });
  it('follows a weapon changed between two frames', () => {
    // (review focus 3: R, 1 2 3 or a refit mid-fight; the next frame reads the new reach)
    const st = fresh();
    const sight = createSight(st);
    const a = [T('a', 0, 0, -40)];
    const o = shotReach(WEAPONS.darkmatter, ship, feed());
    sight.update(ship, a, DT, o);
    expect(sight.inReach()).toBe(true);
    shotReach(WEAPONS.spread, ship, o);
    sight.update(ship, a, DT, o);
    expect([sight.inReach(), st.hot]).toEqual([false, false]);
  });
});

describe('the whole-map view', () => {
  it('takes the lock with no tick while quiet, and ticks none late', () => {
    const st = fresh();
    const sight = createSight(st);
    const a = T('a', 0, 0, -20);
    expect(sight.update(ship, [a], DT, feed({ quiet: true }))).toBe(false);
    expect([st.lock, st.lockTarget]).toEqual([{ id: 'a', out: 0 }, a]);
    expect(sight.update(ship, [a], DT, feed())).toBe(false);
    expect(sight.update(ship, [T('b', 1, 0, -15)], DT, feed())).toBe(true);
  });
});

describe('the lead from where this frame’s fight carries the lock', () => {
  const moving = T('m', 4, 0, -30, v(6, 0, 0)); // (crossing, 6 units a second)
  const lock = (st) => (st.lock = { id: 'm', out: 0, manual: true });

  it('takes it from where the target will be, `ahead` seconds on along its way', () => {
    const st = fresh();
    const sight = createSight(st);
    lock(st);
    sight.update(ship, [moving], DT, feed({ ahead: () => 0.05 }));
    const there = { x: 4 + 6 * 0.05, y: 0, z: -30 };
    expect(st.lead).toEqual(intercept(ship, AIM.bolt, there, moving.vel));
  });

  it('is the lead from where it is with no `ahead`, or none to go (as it was)', () => {
    for (const o of [feed(), feed({ ahead: () => 0 }), feed({ ahead: () => NaN })]) {
      const st = fresh();
      lock(st);
      createSight(st).update(ship, [moving], DT, o);
      expect(st.lead).toEqual(intercept(ship, AIM.bolt, moving.at, moving.vel));
    }
  });

  it('leaves the target where it is', () => {
    const st = fresh();
    lock(st);
    createSight(st).update(ship, [moving], DT, feed({ ahead: () => 1 }));
    expect(moving.at).toEqual(v(4, 0, -30));
  });

  it('reads a place and a way given as arrays too', () => {
    expect(ahead({ at: [1, 2, 3], vel: [2, 0, -2] }, 0.5, {})).toEqual({ x: 2, y: 2, z: 2 });
    expect(ahead({ at: { x: 1, y: 2, z: 3 }, vel: null }, 0.5, {})).toEqual({ x: 1, y: 2, z: 3 });
  });
});

describe('a friend in the sight', () => {
  const friend = T('f', 0, 0, -12);
  friend.side = 'friend';
  const foe = T('e', 0, 0, -12);

  it('gives no help onto a friend locked by hand: no bend, no nudge, never hot, nor the nose following', () => {
    const st = fresh();
    const sight = createSight(st);
    st.lock = { id: 'f', out: 0, manual: true };
    sight.update(ship, [friend], DT, feed());
    expect(st.lock.id).toBe('f'); // (kept: its card is read)
    expect(st.hot).toBe(false);
    expect(st.trackable).toBe(false);
    const dir = [0.2, 0, -0.98];
    expect(sight.aim(dir, ship, 1)).toBe(dir);
    expect(sight.nudge(ship, { turn: 0, climb: 0 }, 1)).toBeNull();
  });

  it('gives the same foe all of it, as before', () => {
    const st = fresh();
    const sight = createSight(st);
    st.lock = { id: 'e', out: 0, manual: true };
    sight.update(ship, [foe], DT, feed());
    expect(st.hot).toBe(true);
    expect(st.trackable).toBe(true);
  });
});
