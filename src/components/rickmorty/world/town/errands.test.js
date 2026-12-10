import { describe, expect, it } from 'vitest';
import { MORTY } from '../rules';
import { TOWN_HOUSES } from './plan';
import { COURIERS, ERRANDS, WORDS, addressOf, doorOf, errandGoal, errandReadout, newErrands, stepErrands, timeFor } from './errands';

const DT = 1 / 60;
const run = (e, input, steps = 1) => {
  const seen = [];
  for (let i = 0; i < steps; i++) {
    e = stepErrands(e, input, DT);
    seen.push(...e.events);
  }
  return { e, seen };
};

describe('the town’s errands', () => {
  it('stands three couriers of its own, each with a name, a model and lines', () => {
    expect(COURIERS.map((c) => c.id)).toEqual(['courier-wheel', 'courier-moth', 'courier-crate']);
    for (const c of COURIERS) {
      expect(c.name.length).toBeGreaterThan(2);
      expect(c.model).toMatch(/\.glb$/);
      expect(c.give('No. 1, Somewhere')).toContain('No. 1, Somewhere');
      expect(c.give('x')).toMatch(/[“”]/);
      expect(c.give('x')).not.toMatch(/!/);
    }
  });

  it('gives every house a doorstep in front of its door and an address of its own', () => {
    const seen = new Set();
    for (const h of TOWN_HOUSES) {
      const d = doorOf(h);
      // (in front: along the way it faces, past half its depth)
      const ahead = (d.x - h.x) * Math.sin(h.turn) + (d.z - h.z) * Math.cos(h.turn);
      expect(ahead, h.id).toBeGreaterThan(Math.min(h.w, h.d) / 2);
      const a = addressOf(h);
      expect(seen.has(a), a).toBe(false);
      seen.add(a);
    }
  });

  it('starts an errand when a courier is asked: a house, a clock, and what the courier says', () => {
    const { e, seen } = run(newErrands(7), { ask: 1 });
    expect(e.phase).toBe('run');
    expect(e.courier).toBe(1);
    expect(TOWN_HOUSES.some((h) => h.id === e.house)).toBe(true);
    expect(e.s).toBe(timeFor(COURIERS[1].stop, doorOf(TOWN_HOUSES.find((h) => h.id === e.house))));
    expect(seen[0]).toMatchObject({ type: 'start', courier: 1, house: e.house, s: e.s });
    expect(errandGoal(e)).toEqual(doorOf(TOWN_HOUSES.find((h) => h.id === e.house)));
    expect(errandReadout(e)).toMatchObject({ on: true, kind: 'errand' });
    expect(errandReadout(newErrands()).on).toBe(false);
    expect(errandGoal(newErrands())).toBe(null);
  });

  it('gives every errand time to run it with a breath to spare, at a fifth less than Morty’s run (as proofs/Proofs/Errands.lean has it)', () => {
    expect(ERRANDS.pace).toBeLessThan(MORTY.run);
    for (const c of COURIERS)
      for (const h of TOWN_HOUSES) {
        const d = doorOf(h);
        expect(timeFor(c.stop, d)).toBeGreaterThan(Math.hypot(d.x - c.stop.x, d.z - c.stop.z) / MORTY.run + ERRANDS.base * 0.99);
      }
  });

  it('is delivered at the doorstep in time, with the seconds to spare; three in a visit is the thing done', () => {
    let e = newErrands(3);
    const all = [];
    for (let k = 0; k < ERRANDS.need; k++) {
      e = run(e, { ask: k % 3 }).e;
      const door = errandGoal(e);
      const r = run(e, { at: door }, 1);
      e = r.e;
      all.push(...r.seen);
    }
    const got = all.filter((x) => x.type === 'delivered');
    expect(got).toHaveLength(ERRANDS.need);
    expect(got.at(-1)).toMatchObject({ n: ERRANDS.need });
    expect(got[0].spare).toBeGreaterThan(0);
    expect(all.filter((x) => x.type === 'done')).toHaveLength(1);
    expect(e.phase).toBe('idle');
  });

  it('runs out at the clock: the parcel goes back, and a courier asked meanwhile says one at a time', () => {
    let e = run(newErrands(5), { ask: 0 }).e;
    const busy = run(e, { ask: 2 });
    expect(busy.seen.map((x) => x.type)).toEqual(['busy']);
    expect(busy.e.courier).toBe(0);
    const late = run(e, { at: { x: 9999, z: 9999 } }, Math.ceil(e.s / DT) + 2);
    expect(late.seen.map((x) => x.type)).toContain('late');
    expect(late.e.phase).toBe('idle');
    expect(late.e.n).toBe(0);
  });

  it('never sends the same courier to the same house twice running', () => {
    let e = newErrands(11);
    let last = null;
    for (let i = 0; i < 30; i++) {
      e = run(e, { ask: 0 }).e;
      expect(e.house).not.toBe(last);
      last = e.house;
      e = run(e, { at: errandGoal(e) }).e;
    }
  });

  it('says its lines in the site’s own words', () => {
    expect(WORDS.delivered('No. 4, Larkspur Lane', 12)).toBe('Delivered to No. 4, Larkspur Lane with 12 seconds to spare.');
    expect(WORDS.late('No. 4, Larkspur Lane', 'Pim')).toContain('Pim');
    for (const w of [WORDS.delivered('a', 1), WORDS.late('a', 'b'), WORDS.busy('a'), WORDS.done]) expect(w).not.toMatch(/'/);
  });
});
