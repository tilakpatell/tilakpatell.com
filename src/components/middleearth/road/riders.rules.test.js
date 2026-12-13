import { describe, expect, it } from 'vitest';
import { HAIL, KEEP, LANE, MOST, NEAR, ROOM, SIDE, companyLine, companyOf, hailsOf, ridersOf, stepOf } from './riders.rules';
import { STAGES } from './stages/index';
import { readStep, writeStep } from '../towns/travellers';

describe('where you are on the Road, to the others', () => {
  it('is the stage as the area and the metres along it, off the company’s files', () => {
    const [h, flags] = stepOf({ stage: 'moria', index: 7, local: 120 }, 2.5);
    expect(h).toEqual({ x: SIDE, z: 120, face: 0, speed: 2.5 });
    expect(flags).toEqual({ area: 'moria' });
  });

  it('faces back up the road walking back, and stands still at a hold', () => {
    expect(stepOf({ stage: 'bree', local: 10 }, -1.5)[0]).toMatchObject({ face: Math.PI, speed: 1.5 });
    expect(stepOf({ stage: 'bree', local: 10 })[0]).toMatchObject({ face: 0, speed: 0 });
  });

  it('has a room every stage fits in, each an area the link takes', () => {
    for (const st of STAGES) {
      expect(st.length).toBeLessThanOrEqual(ROOM.bound);
      expect(st.id).toMatch(/^[a-z0-9-]{1,24}$/);
      // (the far end of the stage comes back as it was sent)
      const sent = writeStep(...stepOf({ stage: st.id, local: st.length }, 2.5));
      expect(readStep(sent, ROOM.bound)).toMatchObject({ z: st.length, area: st.id, moving: true });
    }
  });
});

describe('the riders drawn', () => {
  const row = (id, z) => ({ id, name: id, x: SIDE, z, face: 0, moving: true });

  it('are the nearest along the road, no more than the stage can afford', () => {
    const list = Array.from({ length: 10 }, (_, i) => row(`r${i}`, i * 30));
    const got = ridersOf(list, 95);
    expect(got).toHaveLength(MOST);
    expect(got.map((p) => p.id)).toEqual(['r3', 'r4', 'r2', 'r5', 'r1', 'r6']);
    expect(ridersOf(list, 95, 2).map((p) => p.id)).toEqual(['r3', 'r4']);
    expect(ridersOf([], 0)).toEqual([]);
  });

  it('each stand in a lane of their own, the same every time, clear of the company', () => {
    const [a, b] = ridersOf([row('alpha', 50), row('bravo', 50)], 50);
    expect(a.x).not.toBe(b.x);
    for (const p of [a, b]) {
      expect(Math.abs(p.x - SIDE)).toBeLessThanOrEqual(LANE);
      expect(p.x).toBeGreaterThan(0.9); // (the company walks at ±0.45)
    }
    expect(ridersOf([row('alpha', 50)], 50)[0].x).toBe(a.x);
    expect(a).toMatchObject({ id: 'alpha', z: 50, face: 0, moving: true });
  });
});

describe('the riders drawn, steadily', () => {
  const row = (id, z) => ({ id, name: id, x: SIDE, z, face: 0, moving: true });

  it('keep their place at the cut: one drawn stays until another is clearly nearer', () => {
    // (seven riders, the sixth and seventh a step apart: walking between them traded one for the other every frame)
    const list = [0, 10, 20, 30, 40, 50.4, -50].map((z, i) => row(`r${i}`, z));
    const first = ridersOf(list, 0).map((p) => p.id);
    expect(first).toContain('r6');
    expect(first).not.toContain('r5');
    const drawn = new Set(first);
    // (a metre on, r5 is the nearer of the two by a little: r6 is kept)
    expect(ridersOf(list, 1, MOST, drawn).map((p) => p.id)).toContain('r6');
    // (and let go once r5 is nearer by more than KEEP)
    const far = ridersOf(list, 1 + KEEP, MOST, drawn).map((p) => p.id);
    expect(far).toContain('r5');
    expect(far).not.toContain('r6');
  });

  it('are the same six without anyone drawn before', () => {
    const list = Array.from({ length: 10 }, (_, i) => row(`r${i}`, i * 30));
    expect(ridersOf(list, 95, MOST, new Set()).map((p) => p.id)).toEqual(ridersOf(list, 95).map((p) => p.id));
  });
});

describe('who rides with you', () => {
  const row = (id, z, more = {}) => ({ id, name: id, x: SIDE, z, face: 0, moving: true, ...more });

  it('is everyone within NEAR along the road, the nearest first', () => {
    const list = [row('Pip', 100 + NEAR - 1), row('Sam', 98), row('Far', 100 + NEAR + 1), row('In', 100, { inside: true })];
    expect(companyOf(list, 100)).toEqual(['Sam', 'Pip']);
    expect(companyOf([], 100)).toEqual([]);
  });

  it('is said in one short line', () => {
    expect(companyLine([])).toBe('');
    expect(companyLine(['Sam'])).toBe('Riding with Sam');
    expect(companyLine(['Sam', 'Pip'])).toBe('Riding with Sam and Pip');
    expect(companyLine(['Sam', 'Pip', 'Merry'])).toBe('Riding with Sam and 2 others');
  });
});

describe('a hail on the Road', () => {
  const at = 50000; // ms, the hearer's clock
  const row = (id, z, emote, t = at) => ({ id, name: id, x: SIDE, z, face: 0, moving: false, at: t, ...(emote ? { emote } : {}) });

  it('goes out with your step, as the wire takes it, and ends with its time', () => {
    const [, flags] = stepOf({ stage: 'bree', local: 10 }, 0, { emote: { id: HAIL.id, at: 4 }, t: 4.5 });
    expect(flags).toEqual({ area: 'bree', emote: [HAIL.id, 0.5] });
    const back = readStep(writeStep(...stepOf({ stage: 'bree', local: 10 }, 0, { emote: { id: HAIL.id, at: 4 }, t: 4.5 })), ROOM.bound);
    expect(back).toMatchObject({ area: 'bree', emote: { id: HAIL.id, age: 0.5 } });
    expect(stepOf({ stage: 'bree', local: 10 }, 0, { emote: { id: HAIL.id, at: 4 }, t: 60 })[1]).toEqual({ area: 'bree' });
    expect(stepOf({ stage: 'bree', local: 10 }, 0, { emote: null, t: 5 })[1]).toEqual({ area: 'bree' });
  });

  it('is heard once from each who raises one, within its reach', () => {
    const list = [row('Sam', 60, { id: HAIL.id, age: 0.2 }), row('Far', 60 + HAIL.reach + 5, { id: HAIL.id, age: 0.2 }), row('Quiet', 55)];
    const a = hailsOf(list, 50, new Map());
    expect(a.said).toEqual(['Sam']);
    // (the same hail, heard again a packet later, a little older: not said twice)
    const again = [row('Sam', 60, { id: HAIL.id, age: 0.4 }, at + 200)];
    const b = hailsOf(again, 50, a.heard);
    expect(b.said).toEqual([]);
    // (a new one, seconds on, is)
    const next = [row('Sam', 60, { id: HAIL.id, age: 0.1 }, at + 6000)];
    expect(hailsOf(next, 50, b.heard).said).toEqual(['Sam']);
  });

  it('is not heard late, nor from another kind of emote', () => {
    // (come into a stage where someone hailed a while ago; or one cheering a deed done)
    expect(hailsOf([row('Old', 60, { id: HAIL.id, age: HAIL.fresh + 1 })], 50, new Map()).said).toEqual([]);
    expect(hailsOf([row('Glad', 60, { id: 'cheer', age: 0.1 })], 50, new Map()).said).toEqual([]);
  });

  it('forgets who has gone', () => {
    const a = hailsOf([row('Sam', 60, { id: HAIL.id, age: 0.2 })], 50, new Map());
    expect(hailsOf([], 50, a.heard).heard.size).toBe(0);
  });
});
