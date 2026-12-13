import { describe, expect, it } from 'vitest';
import { reserve, slotOf, taken } from '../../../lib/ai/needs';
import { abandonRoutine, actorKey, activeThreat, interruptRoutine, resumeRoutine, witnesses } from './actorRoutine';

const fresh = () => ({ x: 2, z: 3, yaw: 0, to: [8, 9], wait: 0, leg: 3, last: null });
const bench = () => ({ id: 'bench', at: [8, 9], slots: 1, base: 'sit', zone: null });

describe('an interrupted ordinary routine', () => {
  it('keeps the first destination and leg through repeated interruptions', () => {
    const b = fresh();
    interruptRoutine(b, {});
    b.to = [-50, 40];
    b.leg = 8;
    interruptRoutine(b, {});
    expect(resumeRoutine(b, {}, [])).toBe(true);
    expect(b.to).toEqual([8, 9]);
    expect(b.leg).toBe(3);
    expect(b.interrupted).toBeNull();
  });

  it('frees a seat immediately, walks back to a reserved spot and keeps only unfinished dwell', () => {
    const b = fresh();
    const q = bench();
    reserve(q, b);
    Object.assign(b, { to: null, use: { want: q, face: 1 }, wait: 7 });
    interruptRoutine(b, {});
    expect(taken(q)).toBe(0);
    expect(b.use).toBeNull();
    expect(b.riseAfter).toBe(true);
    b.x = 50;
    b.z = 60;
    expect(resumeRoutine(b, {}, [q])).toBe(true);
    expect(slotOf(q, b)).toBe(0);
    expect(b.to).toEqual([8, 9]);
    expect(b.use).toBeNull();
    expect(b.resumeWait).toBe(7);
    expect([b.x, b.z]).toEqual([50, 60]);
  });

  it('gives up a taken, removed or wrong-zone place without a second reservation', () => {
    for (const why of ['taken', 'removed', 'zone']) {
      const b = fresh();
      const q = bench();
      reserve(q, b);
      b.want = q;
      interruptRoutine(b, {});
      if (why === 'taken') reserve(q, 'other');
      expect(resumeRoutine(b, why === 'zone' ? { zone: 'room' } : {}, why === 'removed' ? [] : [q])).toBe(false);
      expect(slotOf(q, b)).toBe(-1);
      expect(b.to).toBeNull();
      expect(b.interrupted).toBeNull();
    }
  });

  it('retains the remaining dwell when scared again while walking back', () => {
    const b = fresh();
    const q = bench();
    reserve(q, b);
    Object.assign(b, { to: null, use: { want: q }, wait: 6 });
    interruptRoutine(b, {});
    resumeRoutine(b, {}, [q]);
    interruptRoutine(b, {});
    resumeRoutine(b, {}, [q]);
    expect(b.resumeWait).toBe(6);
  });

  it('does not interrupt a fixed actor and abandons all reservations on hide or disposal', () => {
    const b = fresh();
    const q = bench();
    b.want = q;
    reserve(q, b);
    expect(interruptRoutine(b, { still: true })).toBe(false);
    expect(slotOf(q, b)).toBe(0);
    abandonRoutine(b);
    expect(slotOf(q, b)).toBe(-1);
    expect(b.to).toBeNull();
  });

  it('treats a startle, escape and chase as urgent but not an expired reaction', () => {
    expect(activeThreat({ hold: 5 }, 4)).toBe(true);
    expect(activeThreat({ flee: { until: 5 } }, 4)).toBe(true);
    expect(activeThreat({ chase: { until: 5 } }, 4)).toBe(true);
    expect(activeThreat({ hold: 5, flee: { until: 5 } }, 5)).toBe(false);
  });
});

describe('recognition is separate from hearing', () => {
  const me = { x: 0, y: 0, z: 0, yaw: 0, zone: null };
  const shot = { at: { x: 0, y: 1.4, z: 10 }, zone: null, by: 'player' };
  it('requires an explicit player source, a visible face and the same floor and zone', () => {
    expect(witnesses(me, shot, () => true)).toBe(true);
    expect(witnesses(me, { ...shot, by: null }, () => true)).toBe(false);
    expect(witnesses(me, shot, () => false)).toBe(false);
    expect(witnesses({ ...me, yaw: Math.PI }, shot, () => true)).toBe(false);
    expect(witnesses({ ...me, y: 15 }, shot, () => true)).toBe(false);
    expect(witnesses({ ...me, zone: 'inside' }, shot, () => true)).toBe(false);
    expect(witnesses(me, { ...shot, at: { x: 0, z: 10 } }, () => true)).toBe(false);
  });
  it('keeps stable named identities within their world, and separates anonymous placements', () => {
    expect(actorKey('tatooine', { id: 'owen', kind: 'villager' }, 0, 0)).toBe(actorKey('tatooine', { id: 'owen', kind: 'villager' }, 9, 0));
    expect(actorKey('tatooine', { id: 'owen' }, 0, 0)).not.toBe(actorKey('bespin', { id: 'owen' }, 0, 0));
    expect(actorKey('tatooine', { kind: 'villager', at: [2, 3] }, 0, 0)).not.toBe(actorKey('tatooine', { kind: 'villager', at: [2, 3] }, 0, 1));
  });
});
