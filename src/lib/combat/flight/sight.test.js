import { describe, expect, it } from 'vitest';
import { AIM, ASSIST_BY, REACH, intercept, nose } from './targeting';
import { TRACK_AFTER_SHOT, createSight } from './sight';
import { DT, T, feed, fight, fresh, ship, v } from './fixtures/fight';

const atLeast = (seen, min) => Object.entries(min).forEach(([k, n]) => expect(seen[k], k).toBeGreaterThanOrEqual(n)); // (the fight took every branch)

describe('the sight', () => {
  it('matches each map’s old lock block, nudge, aim and lean frame for frame through a 30 s fight', () => {
    expect(TRACK_AFTER_SHOT).toBe(1500);
    atLeast(fight('universe'), { ticks: 5, hot: 50, nudges: 500, followed: 100, unfollowed: 1 });
    atLeast(fight('galaxy'), { ticks: 5, hot: 50, nudges: 500, followed: 100 });
  });

  it('locks and ticks once, in reach up to the bolt’s life, reading help after lockTarget and only in reach', () => {
    const st = fresh();
    const sight = createSight(st);
    const a = T('a', 0, 0, -20);
    const saw = [];
    const o = feed({ help: () => saw.push(st.lockTarget) && { assist: 1 } });
    expect(sight.update(ship, [a], DT, o)).toBe(true);
    expect(st).toMatchObject({ lock: { id: 'a', out: 0 }, cycle: 0, trackable: true, lead: { x: 0, y: 0, z: -20, t: 1 / 3 }, hot: true });
    expect(saw[0]).toBe(a);
    expect(sight.update(ship, [T('a', 0, 0, -55)], DT, o)).toBe(false); // (the same id: no tick)
    expect(st.lead.t).toBeCloseTo(0.9166666666666666, 12);
    expect([st.hot, sight.inReach(), sight.nudge(ship, { turn: 0, climb: 0 }, 1), saw.length]).toEqual([false, false, null, 1]);
    const dir = nose(ship);
    expect(sight.aim(dir, ship, 1)).toBe(dir);
    sight.update(ship, [T('a', 0, 0, -51)], DT, o);
    expect([st.lead.t, st.hot, sight.inReach()]).toEqual([AIM.life, true, true]);
    expect(sight.update(ship, [], DT, o)).toBe(false);
    expect([st.lock, st.lockTarget, st.lead, st.hot, st.trackable]).toEqual([null, null, null, false, false]);
  });

  it('finds an id among the ungated foes, then the lock’s own list', () => {
    const sight = createSight(fresh());
    const [a, p, rock] = [T('a', 0, 0, -20), T('p', 5, 0, -20), T('rock', 0, 5, -30)];
    const cands = [a, p];
    sight.update(ship, cands, DT, feed({ foes: [a, rock] }));
    expect([sight.find('rock'), sight.find('p'), sight.find('zz'), sight.find(null)]).toEqual([rock, p, null, null]);
    sight.update(ship, cands, DT, feed());
    expect(sight.cands).toBe(cands);
    expect(sight.foes).toBe(cands);
    expect(sight.find('rock')).toBeNull();
  });

  it('picks the nearest target in front under a tap', () => {
    const project = (x, y, z, out) => Object.assign(out, { x: 400 + x * 10, y: 300 - y * 10, z: -z });
    const sight = createSight(fresh());
    sight.update(ship, [T('c', 0, 0, 20), T('d', 0, 0, -0.3), T('a', 0, 0, -20), T('b', 3, 0, -20)], DT, feed());
    // (c behind and d at depth 0.3, never; 415 a tie, the first; 480 is 50 px off b)
    expect([400, 425, 415, 480].map((x) => sight.pickAt(x, 300, project))).toEqual(['a', 'b', 'a', null]);
    expect(sight.pickAt(480, 300, project, 60)).toBe('b');
  });

  it('holds through a still frame and a 0.05 s spike, and runs with nothing to lock and no hunters', () => {
    // (review focus 1 and 4: a frozen frame, a tab come back, reduced motion)
    const st = fresh();
    const sight = createSight(st);
    const o = feed({ tracks: () => false });
    const a = () => T('a', 0, 0, -20, { x: 4, y: 0, z: 0 });
    sight.update(ship, [a()], DT, o);
    for (const dt of [0, 0.05, 0]) {
      sight.update(ship, [a()], dt, o);
      expect(st.lock.id).toBe('a');
      expect([st.lead.x, st.lead.y, st.lead.z, st.lead.t].every(Number.isFinite)).toBe(true);
    }
    expect(() => sight.update(ship, [], 0.05, o)).not.toThrow();
    expect([st.lock, st.hot, st.trackable, sight.find('a')]).toEqual([null, false, false, null]);
  });
});

describe('the sight with the aiming hand named (the living cast’s lane B)', () => {
  const by = (device, more = {}) => feed({ device: () => device, ...more });
  const near = (deg, d) => T('a', Math.sin((deg * Math.PI) / 180) * d, 0, -Math.cos((deg * Math.PI) / 180) * d);

  it('keeps mouse 100% sovereign (no nudge) and gives pad/touch gentle bounded pull only when pushing toward the lead', () => {
    for (const device of ['mouse', 'pad', 'touch']) {
      const st = fresh();
      const sight = createSight(st);
      sight.update(ship, [near(10, 20)], DT, by(device));
      expect(st.trackable, device).toBe(true);
      if (device === 'mouse') {
        expect(sight.nudge(ship, { turn: 0, climb: 0 }, 1), device).toBeNull();
        expect(sight.nudge(ship, { turn: 0.5, climb: 0 }, 1), device).toBeNull();
      } else {
        expect(sight.nudge(ship, { turn: 0, climb: 0 }, 1), device).toEqual({ turn: 0, climb: 0 });
        const pushed = sight.nudge(ship, { turn: 0.5, climb: 0 }, 1);
        expect(pushed.turn, device).toBeGreaterThan(0);
        expect(pushed.turn, device).toBeLessThanOrEqual(AIM.gatedMax + 1e-9);
      }
    }
  });

  it('gives subtle friction near the lead to pad and touch only: 1 for a mouse', () => {
    for (const device of ['mouse', 'pad', 'touch']) {
      const st = fresh();
      const sight = createSight(st);
      sight.update(ship, [near(0, 20)], DT, by(device));
      if (device === 'mouse') expect(sight.friction(ship, undefined, 1), device).toBe(1);
      else expect(sight.friction(ship, undefined, 1), device).toBeLessThan(1);
    }
  });

  it('gives friction of 1 with no lock, and subtle damping near the lead on pad', () => {
    const st = fresh();
    const sight = createSight(st);
    sight.update(ship, [], DT, by('pad'));
    expect(sight.friction(ship, undefined, 1)).toBe(1);
    sight.update(ship, [near(0, 20)], DT, by('pad'));
    expect(sight.friction(ship, undefined, 1)).toBeLessThan(1);
    expect(sight.friction(ship, undefined, 1)).toBeGreaterThanOrEqual(0.82 - 1e-9);
    expect(sight.friction(ship, undefined, 0)).toBe(1);
  });

  it('bends a shot by the hand’s own cone, never by the old 8°', () => {
    const bent = (device, deg) => {
      const st = fresh();
      const sight = createSight(st);
      sight.update(ship, [near(deg, 20)], DT, device ? by(device) : feed());
      const dir = nose(ship);
      const out = sight.aim(dir, ship, 1);
      return [Math.abs(out[0] - dir[0]) + Math.abs(out[1] - dir[1]) + Math.abs(out[2] - dir[2]) > 1e-12, st.hot];
    };
    expect(bent('mouse', 0.5)).toEqual([true, true]);
    expect(bent('mouse', 3)).toEqual([false, false]);
    expect(bent('pad', 2.5)).toEqual([true, true]);
    expect(bent('pad', 7)).toEqual([false, false]);
    expect(bent('touch', 4.5)).toEqual([true, true]);
    expect(bent('touch', 7)[1]).toBe(false);
    expect(bent(undefined, 7)).toEqual([true, true]); // (no hand named: AIM’s own cones, as they were)
  });

  it('bends a shot onto the lead from where it leaves, so one fired from a muzzle off the middle meets it', () => {
    const st = fresh();
    const sight = createSight(st);
    sight.update(ship, [near(0.5, 20)], DT, feed());
    const lead = st.lead;
    // (how far the line from `from` along `d` passes from the lead)
    const miss = (from, d) => {
      const v = [lead.x - from.x, lead.y - from.y, lead.z - from.z];
      const k = v[0] * d[0] + v[1] * d[1] + v[2] * d[2];
      return Math.hypot(v[0] - d[0] * k, v[1] - d[1] * k, v[2] - d[2] * k);
    };
    const muzzle = { x: ship.x + 0.4, y: ship.y - 0.2, z: ship.z - 0.3 };
    const fromMiddle = sight.aim(nose(ship), ship, 1);
    const fromMuzzle = sight.aim(nose(ship), muzzle, 1);
    expect(miss(muzzle, fromMuzzle)).toBeLessThan(miss(muzzle, fromMiddle) * 0.5);
  });

  it('leads a turning target round its turn once it has watched it, and trusts a jinking one less', () => {
    const o = by('mouse');
    // (a target flown along `path(t)` → [x, z], its velocity the path's own slope)
    const fly = (path, frames = 150) => {
      const st = fresh();
      const sight = createSight(st);
      const tgt = T('a', 0, 0, -30);
      let q = 1;
      for (let f = 0; f <= frames; f++) {
        const [x, z] = path(f * DT);
        const [x1, z1] = path(f * DT + 1e-4);
        tgt.at = v(x, 0, z);
        tgt.vel = v((x1 - x) / 1e-4, 0, (z1 - z) / 1e-4);
        sight.update(ship, [tgt], DT, o);
        if (f > 60) q = Math.min(q, sight.quality());
      }
      return { st, sight, tgt, q };
    };
    // (a steady turn: round a circle at 9 a second, 2.5 rad/s)
    const R = 9 / 2.5;
    const steady = fly((t) => [R * Math.sin(2.5 * t), -30 + R * (1 - Math.cos(2.5 * t))]);
    const line = intercept(ship, AIM.bolt, steady.tgt.at, steady.tgt.vel);
    expect(Math.hypot(steady.st.lead.x - line.x, steady.st.lead.z - line.z)).toBeGreaterThan(0.3); // (off the straight line, toward the inside of the turn)
    expect(steady.q).toBeGreaterThan(0.8);
    // (a jink: on at 9 a second, thrown 14 a second to one side and then the other, half a second each, as a hunter's is)
    const tri = (t) => Math.abs(((t + 0.25) % 1) - 0.5) * 2 - 0.5; // (a zig-zag between −0.5 and 0.5)
    const jink = fly((t) => [9 * t, -30 + 7 * tri(t)]);
    expect(jink.q).toBeLessThan(0.3);
    // (straight on: the straight line’s lead, wholly trusted)
    const straight = fly((t) => [9 * t, -30]);
    const want = intercept(ship, AIM.bolt, straight.tgt.at, straight.tgt.vel);
    expect(Math.hypot(straight.st.lead.x - want.x, straight.st.lead.z - want.z)).toBeLessThan(0.01);
    expect(straight.q).toBeGreaterThan(0.95);
    // Fast curvature estimator: trusted 2nd-order lead within 4 frames (< 0.08 s), no 0.43 s blind wait
    const fast = fly((t) => [R * Math.sin(2.5 * t), -30 + R * (1 - Math.cos(2.5 * t))], 4);
    const fastLine = intercept(ship, AIM.bolt, fast.tgt.at, fast.tgt.vel);
    expect(Math.hypot(fast.st.lead.x - fastLine.x, fast.st.lead.z - fastLine.z)).toBeGreaterThan(0.3);
    expect(fast.sight.quality()).toBeGreaterThan(0.7);
  });

  it('evaluates state.hot from the converged muzzle ray when o.muzzle is supplied', () => {
    const st = fresh();
    const sight = createSight(st);
    // Target dead ahead at convergence distance (40) is hot from a wingtip muzzle aimed through aimPoint
    sight.update(ship, [T('a', 0, 0, -40)], DT, by('mouse', { muzzle: { x: 0.4, y: 0, z: 0 } }));
    expect(st.hot).toBe(true);
  });

  it('gives no help on a slipping lock, and fades past the guns’ effective reach', () => {
    const st = fresh();
    const sight = createSight(st);
    const o = by('touch');
    sight.update(ship, [near(2, 20)], DT, o);
    expect(st.hot).toBe(true);
    sight.update(ship, [near(80, 20)], DT, o); // (out of the hold: the lock slips, its grace running)
    expect(st.lock.out).toBeGreaterThan(0);
    const dir = nose(ship);
    expect([sight.aim(dir, ship, 1), sight.nudge(ship, { turn: 1, climb: 0 }, 1), st.hot]).toEqual([dir, null, false]); // (dir itself: unbent)
    const far = fresh();
    const s2 = createSight(far);
    s2.update(ship, [near(2, REACH.none + 1)], DT, by('touch'));
    expect([s2.aim(dir, ship, 1), far.hot]).toEqual([dir, false]);
    expect(ASSIST_BY.touch.assist).toBeGreaterThan((2 * Math.PI) / 180);
  });

  it('cycles live capital subsystems onto manual lock via cycleSubtarget', () => {
    const st = fresh();
    const sight = createSight(st);
    const parts = [
      { id: 'bridge-1', kind: 'bridge', name: 'Command bridge', at: { x: 0, y: 4, z: -60 }, vel: { x: 0, y: 0, z: 0 }, size: 2 },
      { id: 'dome-1', kind: 'dome', name: 'Port shield dome', at: { x: -3, y: 5, z: -60 }, vel: { x: 0, y: 0, z: 0 }, size: 1.5 },
      { id: 'tur-1', kind: 'turret', name: 'Battery 1', at: { x: 2, y: 2, z: -55 }, vel: { x: 0, y: 0, z: 0 }, size: 1 },
    ];
    const fighter = T('tie-1', 0, 0, -30);
    sight.update(ship, [fighter, ...parts], DT, by('mouse'));
    expect(st.lock?.id).toBe('tie-1');
    const first = sight.cycleSubtarget(parts, 1);
    expect(first?.id).toBe('dome-1');
    expect(st.lock).toEqual({ id: 'dome-1', manual: true, out: 0 });
    expect(sight.cycleSubtarget(parts, 1)?.id).toBe('tur-1');
    expect(sight.cycleSubtarget(parts, 1)?.id).toBe('bridge-1');
    expect(sight.cycleSubtarget(parts, -1)?.id).toBe('tur-1');
  });
});
