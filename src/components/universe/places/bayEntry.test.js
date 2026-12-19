import { describe, expect, it } from 'vitest';
import { ENTRY, LAUNCH_WAYS, LEVEL, SETTLE, entryOf, launchOut, launchPose, launchStep, launchWay, liftRest, restOf, scrapeAt, settleAt, settleOf, wrecked } from './bayEntry';
import { dockPath, dockShipAt, fieldOf } from './dockRun';
import { VENT, bayAt, dockStep, venting } from './dockStates';
import { BAY, mouthAt } from './homeBays';

// a home bay's mouth (homeBays.js's, a station 18 across), facing +x
const mouth = { ...mouthAt([0, 0, 0], 18, Math.PI / 2) };
const ship = (speed) => ({ x: mouth.at[0] + 30, y: mouth.at[1], z: mouth.at[2] + 2, heading: Math.PI / 2, pitch: 0, bank: 0, speed });
const into = (p) => (mouth.at[0] - p.x) * 1; // (how far in past the mouth: the face is +x)

describe('the way in, by how fast', () => {
  it('splits at the cruise and at the boost', () => {
    expect(entryOf(0)).toBe('slow');
    expect(entryOf(3.3)).toBe('slow');
    expect(entryOf(ENTRY.fast)).toBe('fast');
    expect(entryOf(8.9)).toBe('fast');
    expect(entryOf(12)).toBe('hot');
    expect(entryOf(-12)).toBe('hot');
  });

  it('gives the bay a deck under the mouth and room short of its back wall', () => {
    expect(mouth.deck).toBeGreaterThan(0);
    expect(mouth.deck).toBeLessThan(BAY.floor * 18);
    expect(mouth.room).toBeGreaterThan(SETTLE.fast.reach * mouth.r);
    expect(mouth.room).toBeLessThan(BAY.back * 18);
  });

  for (const kind of ['slow', 'fast', 'hot']) {
    it(`${kind}: brakes evenly to a stop in the bay, down on its deck`, () => {
      const st = settleOf(kind, 10, mouth, 1);
      expect(st.D).toBeLessThanOrEqual(mouth.room);
      let was = settleAt(st, 0);
      for (let t = 0.02; t <= st.T + 0.5; t += 0.02) {
        const n = settleAt(st, t);
        expect(n.s).toBeGreaterThanOrEqual(was.s - 1e-9);
        expect(n.v).toBeLessThanOrEqual(was.v + 1e-9);
        expect(n.drop).toBeLessThanOrEqual(st.deck + 1e-9); // (never through the floor)
        was = n;
      }
      expect(was.s).toBeCloseTo(st.D, 6);
      expect(was.v).toBe(0);
      expect(was.drop).toBeCloseTo(st.deck, 6);
      expect(was.touch).toBe(false);
      expect(was.shake).toBeCloseTo(0, 6);
    });
  }

  it('crosses the mouth at the speed it came at, however long the stop is given to be seen in', () => {
    for (const kind of ['slow', 'fast', 'hot'])
      for (const v of [0.5, 2, 6, 12, 16]) {
        const st = settleOf(kind, v, mouth, 1);
        expect(st.T).toBeGreaterThanOrEqual(SETTLE[kind].least);
        expect(st.n).toBeGreaterThanOrEqual(1);
        expect(settleAt(st, 0).v).toBeCloseTo(v, 9); // (no jump in its speed at the mouth)
        expect(settleAt(st, st.T).s).toBeCloseTo(st.D, 9); // (and it stops where it was to, when it was to)
        // (a stop given no longer than braking evenly takes is braked evenly)
        if ((2 * st.D) / v >= SETTLE[kind].least) expect(st.n).toBeCloseTo(1, 9);
      }
    // (a crash at the boost is given seconds it would not take: most of its speed gone in the first of them, the
    // rest a long slide)
    const hot = settleOf('hot', 12, mouth, 1);
    expect(hot.n).toBeGreaterThan(2);
    expect(settleAt(hot, hot.T * 0.25).v).toBeLessThan(12 * 0.5);
    expect(settleAt(hot, hot.T * 0.25).s).toBeGreaterThan(hot.D * 0.5);
  });

  it('slow: sets down gently, no skid, no shake, its nose level as it touches', () => {
    const st = settleOf('slow', 2, mouth, 1);
    for (let t = 0; t <= st.T; t += 0.02) {
      const n = settleAt(st, t);
      expect(n.touch).toBe(false);
      expect(n.shake).toBe(0);
      expect(n.pitch).toBeGreaterThanOrEqual(-1e-9);
    }
    expect(settleAt(st, st.T * SETTLE.slow.land).pitch).toBeCloseTo(0, 6);
  });

  it('fast and hot: skid on the deck, the hot one bouncing and slewing round the way it came', () => {
    const fast = settleOf('fast', 8, mouth, 1);
    const hot = settleOf('hot', 12, mouth, -1);
    const skids = (st) => Array.from({ length: 200 }, (_, i) => settleAt(st, (i / 200) * st.T)).filter((n) => n.touch).length;
    expect(skids(fast)).toBeGreaterThan(50);
    expect(skids(hot)).toBeGreaterThan(30);
    let off = 0;
    for (let i = 0; i < 200; i++) off = Math.max(off, hot.deck - settleAt(hot, (i / 200) * hot.T).drop * (i / 200 > SETTLE.hot.land ? 1 : 0));
    expect(off).toBeGreaterThan(0.05 * mouth.r); // (it bounced)
    expect(settleAt(hot, hot.T).yaw).toBeCloseTo(-SETTLE.hot.slew, 6);
    expect(settleAt(fast, fast.T).yaw).toBeCloseTo(SETTLE.fast.slew, 6);
    expect(Math.max(...Array.from({ length: 100 }, (_, i) => settleAt(hot, (i / 100) * hot.T).shake))).toBeGreaterThan(SETTLE.fast.shake);
    expect(hot.D).toBeGreaterThan(fast.D);
  });

  it('keeps pitch C0-continuous across touchdown for slow, fast and hot entries', () => {
    for (const [kind, v] of [['slow', 2], ['fast', 8], ['hot', 12]]) {
      const st = settleOf(kind, v, mouth, 1);
      const landT = st.T * SETTLE[kind].land;
      const before = settleAt(st, landT - 1e-4).pitch;
      const after = settleAt(st, landT + 1e-4).pitch;
      expect(Math.abs(after - before), kind).toBeLessThan(0.01);
      expect(settleAt(st, st.T).pitch, `${kind} rest pitch`).toBeCloseTo(-SETTLE[kind].dig, 6);
    }
  });
});

describe('how it is left lying', () => {
  it('a glide is left level and square; a crash listing to the side it slewed, nose down', () => {
    const slow = restOf(settleOf('slow', 2, mouth, 1));
    expect(slow).toMatchObject({ kind: 'slow', yaw: 0, bank: 0, across: 0 });
    expect(slow.pitch).toBeCloseTo(0, 6);
    for (const side of [1, -1]) {
      const hot = restOf(settleOf('hot', 12, mouth, side));
      expect(hot.yaw).toBeCloseTo(side * SETTLE.hot.slew, 6);
      expect(hot.bank).toBeCloseTo(side * SETTLE.hot.list, 6);
      expect(hot.pitch).toBeCloseTo(-SETTLE.hot.dig, 6);
      expect(Math.sign(hot.across)).toBe(side);
    }
    expect(Math.abs(restOf(settleOf('fast', 8, mouth, 1)).bank)).toBeLessThan(SETTLE.hot.list);
    expect(restOf(null)).toBeNull();
  });

  it('is where the run in leaves the ship: the last of the skid and the rest are one pose', () => {
    const p = dockPath(ship(12), mouth);
    const end = dockShipAt(p, p.arrive);
    const before = dockShipAt(p, p.time + p.settle.T - 1e-4);
    expect(end.bank).toBeCloseTo(before.bank, 2);
    expect(end.bank).toBeCloseTo(restOf(p.settle).bank, 6);
    expect(Math.abs(end.bank)).toBeGreaterThan(0.1); // (not stood back up level)
  });

  it('rides the lift down and stands on the pad as it was left, and is squared on the way back up', () => {
    const rest = restOf(settleOf('hot', 12, mouth, -1));
    const down = liftRest(rest, { phase: 'lift', room: 2 });
    expect(down.yaw).toBeCloseTo(rest.yaw, 9);
    expect(down.bank).toBeCloseTo(rest.bank, 9);
    expect(liftRest(rest, { phase: 'inside', room: 2 })).toEqual(down);
    expect(Math.abs(down.x)).toBeLessThanOrEqual(2);
    expect(Math.sign(down.x)).toBe(-1); // (the way it slid)
    expect(down.up).toBeGreaterThan(0); // (lifted onto its low side, not through the deck)
    expect(liftRest(rest, { phase: 'rise', k: 0, room: 2 })).toEqual(down); // (no jump as the rise starts)
    let was = Math.abs(down.yaw);
    for (let k = 0; k <= 1; k += 0.05) {
      const now = Math.abs(liftRest(rest, { phase: 'rise', k, room: 2 }).yaw);
      expect(now).toBeLessThanOrEqual(was + 1e-9);
      was = now;
    }
    for (const k of [LEVEL, 0.8, 1]) expect(liftRest(rest, { phase: 'rise', k, room: 2 })).toEqual({ yaw: 0, bank: 0, pitch: 0, x: 0, z: 0, up: 0 });
    expect(liftRest(rest, { phase: 'vent' }).yaw).toBe(0);
  });

  it('leaves a glide, and a bay with no settle, as they always stood', () => {
    const square = { yaw: 0, bank: 0, pitch: 0, x: 0, z: 0, up: 0 };
    expect(liftRest(null, { phase: 'lift', room: 2 })).toEqual(square);
    expect(liftRest(restOf(settleOf('slow', 2, mouth, 1)), { phase: 'lift', room: 2 })).toEqual(square);
  });

  it('says how hard it came in', () => {
    expect(wrecked(null)).toBe(0);
    expect(wrecked({ kind: 'slow' })).toBe(0);
    expect(wrecked({ kind: 'fast' })).toBeGreaterThan(0);
    expect(wrecked({ kind: 'hot' })).toBe(1);
  });
});

describe('the run in, fast and hot', () => {
  it('keeps the speed it came at to the mouth, and stops past it on the deck', () => {
    for (const v of [6, 12]) {
      const p = dockPath(ship(v), mouth);
      expect(p.entry).toBe(entryOf(v));
      expect(p.time).toBeCloseTo(p.distance / v, 6);
      const at = dockShipAt(p, p.time);
      expect(Math.hypot(at.x - mouth.at[0], at.y - mouth.at[1], at.z - mouth.at[2])).toBeLessThan(1e-6);
      expect(dockShipAt(p, p.time * 0.5).speed).toBeCloseTo(v, 6);
      const end = dockShipAt(p, p.arrive);
      expect(into(end)).toBeCloseTo(p.settle.D, 3);
      expect(mouth.at[1] - end.y).toBeCloseTo(mouth.deck, 6);
      expect(end.speed).toBe(0);
      expect(end.touch).toBeNull();
      // (the field is where the run crosses it)
      const f = dockShipAt(p, p.field);
      expect(f.x - mouth.at[0]).toBeCloseTo(fieldOf(mouth), 0);
    }
  });

  it('slow at a home bay: the run as it was, then set down on the deck', () => {
    const p = dockPath(ship(1), mouth);
    expect(p.entry).toBe('slow');
    const end = dockShipAt(p, p.arrive);
    expect(mouth.at[1] - end.y).toBeCloseTo(mouth.deck, 6);
    expect(into(end)).toBeCloseTo(SETTLE.slow.reach * mouth.r, 3);
  });
});

describe('the way out', () => {
  const from = { x: mouth.at[0] - 3, y: mouth.at[1] - mouth.deck, z: mouth.at[2] + 0.4, heading: 0 };
  const run = (way, secs, boostAt = Infinity) => {
    let o = { t: 0, s: 0, v: 0, way };
    for (let t = 0; t < secs; t += 1 / 60) o = launchStep(o, 1 / 60, t >= boostAt ? 'fast' : way);
    return o;
  };

  it('picks its way by the boost, and the doors', () => {
    expect(launchWay(false)).toBe('slow');
    expect(launchWay(false, true)).toBe('slow');
    expect(launchWay(true)).toBe('fast');
    expect(launchWay(true, true)).toBe('burst');
  });

  it('lifts off the deck onto the mouth’s line and goes out along its face', () => {
    const o = run('slow', 3);
    const p = launchPose(from, mouth, o);
    expect(p.y).toBeCloseTo(mouth.at[1], 6);
    expect(p.z).toBeCloseTo(mouth.at[2], 6);
    expect(o.v).toBeCloseTo(LAUNCH_WAYS.slow.speed, 6);
    expect(launchOut(from, mouth, o)).toBeCloseTo(p.x - mouth.at[0], 6);
    const still = launchPose(from, mouth, { t: 0, s: 0, v: 0, way: 'slow' });
    expect([still.x, still.y, still.z]).toEqual([from.x, from.y, from.z]); // (from where it stopped)
  });

  it('goes out fast with the boost, and the boost pressed mid-taxi takes it on from there', () => {
    expect(run('fast', 1.5).s).toBeGreaterThan(run('slow', 1.5).s * 3);
    expect(run('fast', 2).v).toBeCloseTo(LAUNCH_WAYS.fast.speed, 6);
    const late = run('slow', 2, 1);
    expect(late.way).toBe('fast');
    expect(late.s).toBeGreaterThan(run('slow', 2).s);
    expect(launchStep({ t: 0, s: 0, v: 0, way: 'fast' }, 0.1, 'slow').way).toBe('fast'); // (never back to a taxi)
  });

  it('scrapes doors still shut a little and more, at the mouth only', () => {
    expect(scrapeAt(mouth, 0, 0.8)?.k).toBeGreaterThan(scrapeAt(mouth, 0, 0.4).k);
    expect(scrapeAt(mouth, 0, 0.1)).toBeNull();
    expect(scrapeAt(mouth, mouth.r, 0.9)).toBeNull();
  });

  it('bursts out of the vent only once the doors are on their way open, and they go on opening behind it', () => {
    const v = venting({ id: 'x', type: 'home' }, 0);
    expect(dockStep(v, { type: 'burst', now: VENT.burst - 0.1 })).toBe(v);
    const b = dockStep(v, { type: 'burst', now: VENT.burst + 0.1 });
    expect(b.phase).toBe('launch');
    expect(b.burst).toBe(true);
    const doors = bayAt(b, VENT.burst + 0.3);
    expect(doors.stage).toBe('opening');
    expect(doors.shut).toBeGreaterThan(0);
    expect(doors.shut).toBeLessThan(1);
    expect(bayAt(b, VENT.burst + 0.1 + (VENT.open[1] - VENT.burst) / VENT.jam + 0.1)).toBeNull();
    // (shoved: slower than the vent would have opened them)
    expect(bayAt(b, VENT.burst + 0.6).shut).toBeGreaterThan(bayAt(v, VENT.burst + 0.6).shut);
    expect(bayAt(dockStep(v, { type: 'tick', now: VENT.time }), VENT.time + 0.1)).toBeNull(); // (a launch that waited: open)
  });
});
