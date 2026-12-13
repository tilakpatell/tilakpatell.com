import { describe, expect, it } from 'vitest';
import { BESTS, SAUCE_FLOOR } from '../arcadeBests';
import { SAUCE, calling, newSauce, paceOf, sauceGoal, sauceReadout, stepSauce } from './sauce';
import { SAUCE_SHELF, TABLES } from './szechuan';

const DT = 1 / 60;
const run = (r, input, steps) => {
  let g = r;
  const events = [];
  for (let i = 0; i < steps; i++) {
    g = stepSauce(g, input(g), DT);
    events.push(...g.events);
  }
  return { g, events };
};
const started = (seed = 7) => stepSauce(newSauce(seed), { start: true }, DT);
const shelf = { x: SAUCE_SHELF.x, z: SAUCE_SHELF.z };
// (a player who goes straight to where the map points: the shelf, then the most urgent table)
const walker = () => {
  let at = { x: -300, z: 1004 };
  return (g) => {
    const goal = sauceGoal(g);
    if (goal) {
      const dx = goal.x - at.x;
      const dz = goal.z - at.z;
      const d = Math.hypot(dx, dz);
      const v = Math.min(d, 6 * DT); // (a run's pace through the room)
      if (d > 0) at = { x: at.x + (dx / d) * v, z: at.z + (dz / d) * v };
    }
    return { at };
  };
};

describe('the Szechuan sauce rush', () => {
  it('starts only when asked, and says so', () => {
    const idle = stepSauce(newSauce(), { at: shelf }, DT);
    expect(idle.phase).toBe('idle');
    expect(idle.held).toBe(0);
    const g = started();
    expect(g.phase).toBe('run');
    expect(g.events).toEqual([{ type: 'start', again: false }]);
    expect(sauceReadout(g)).toMatchObject({ on: true, kind: 'sauce', vitals: { max: 100, low: false } });
    expect(sauceReadout(idle).on).toBe(false);
  });

  it('fills his hands at the shelf, three at most, and only there', () => {
    const far = stepSauce(started(), { at: { x: -305, z: 1004 } }, DT);
    expect(far.held).toBe(0);
    const g = stepSauce(started(), { at: shelf }, DT);
    expect(g.held).toBe(SAUCE.carry);
    expect(g.events).toContainEqual({ type: 'took', n: SAUCE.carry });
    // (no second fill while they're full)
    expect(stepSauce(g, { at: shelf }, DT).events.filter((e) => e.type === 'took')).toEqual([]);
  });

  it('has the tables call, never one twice at once, and serves a calling one he walks up to with sauce', () => {
    const { g } = run(started(), () => ({}), 60 * 6);
    const calls = calling(g);
    expect(calls.length).toBeGreaterThan(0);
    expect(new Set(calls.map((c) => c.id)).size).toBe(calls.length);
    const t = calls[0];
    // (empty-handed: nothing)
    expect(stepSauce(g, { at: { x: t.x, z: t.z + 1.5 } }, DT).served).toBe(0);
    const full = { ...g, held: 2 };
    const served = stepSauce(full, { at: { x: t.x, z: t.z + 1.5 } }, DT);
    expect(served.served).toBe(1);
    expect(served.held).toBe(1);
    expect(served.events).toContainEqual({ type: 'served', id: t.id, n: 1 });
    expect(calling(served).some((c) => c.id === t.id)).toBe(false);
  });

  it('turns a call left too long into a riot, and three riots lock the case', () => {
    const { g, events } = run(started(), () => ({}), 60 * SAUCE.time);
    expect(events.filter((e) => e.type === 'riot').length).toBe(SAUCE.riots);
    expect(g.phase).toBe('lost');
    expect(events.at(-1)).toEqual({ type: 'lost', served: 0 });
    expect(calling(g)).toEqual([]);
    expect(sauceGoal(g)).toBe(null);
  });

  it('calls faster, with less patience, as the clock runs', () => {
    const early = { ...started(), t: 1 };
    const late = { ...started(), t: SAUCE.time - 10 };
    expect(paceOf(early)).toBeLessThan(paceOf(late));
    const callOf = (g) => {
      for (let i = 0; i < 60 * 8; i++) {
        g = stepSauce({ ...g, riots: 0 }, {}, DT);
        const c = g.events.find((e) => e.type === 'call');
        if (c) return g.calls.find((o) => o.id === c.id);
      }
      return null;
    };
    expect(callOf(late).of).toBeLessThan(callOf(early).of);
  });

  it('is won by a player who fetches and serves the most urgent table, with the task’s event', () => {
    const { g, events } = run(started(3), walker(), 60 * SAUCE.time);
    expect(g.phase).toBe('won');
    expect(g.served).toBe(SAUCE.need);
    expect(events.at(-1).type).toBe('won');
    expect(events.at(-1).spare).toBeGreaterThan(0);
    // its time, for the arcade's board: the clock at the twelfth served, to a tenth
    expect(events.at(-1).t).toBeCloseTo(g.t, 1);
    expect(events.at(-1).t + events.at(-1).spare).toBeLessThanOrEqual(SAUCE.time + 1e-9);
  });

  it('can be won no faster than the arcade board says, its calls answered the moment each comes', () => {
    for (const seed of [1, 7, 23]) {
      let g = stepSauce(newSauce(seed), { start: true, at: null }, DT);
      for (let i = 0; i < 60 * SAUCE.time && g.phase === 'run'; i++) {
        const goal = sauceGoal(g);
        g = stepSauce(g, { at: goal ? { x: goal.x, z: goal.z } : null }, DT);
      }
      expect(g.phase).toBe('won');
      expect(g.t).toBeCloseTo(SAUCE_FLOOR, 0);
      expect(g.t).toBeLessThan(BESTS.sauce.marks[2]); // (gold can be had)
    }
  });

  it('points the map at the shelf with his hands empty, else at the table that has waited longest', () => {
    const g = { ...started(), calls: [{ id: TABLES[0].id, left: 9, of: 16 }, { id: TABLES[4].id, left: 3, of: 16 }] };
    expect(sauceGoal(g)).toMatchObject({ id: 'sz-shelf' });
    expect(sauceGoal({ ...g, held: 1 })).toMatchObject({ id: TABLES[4].id });
  });

  it('starts afresh when asked again after a rush ends', () => {
    const { g } = run(started(), () => ({}), 60 * SAUCE.time);
    const again = stepSauce(g, { start: true }, DT);
    expect(again).toMatchObject({ phase: 'run', served: 0, riots: 0, held: 0, t: 0 });
    expect(again.events).toEqual([{ type: 'start', again: true }]);
  });
});
