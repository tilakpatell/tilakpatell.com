import { describe, expect, it } from 'vitest';
import { flumeAt } from './cruiserFlume';
import { plan } from '../timeline';

const P = plan('cruiser');
const fresh = () => ({ in: 0, cut: null });

describe('the cruiser’s way through its portal', () => {
  it('with no cruise, dives at the launch’s own time and never goes into the flume', () => {
    const s = fresh();
    for (const lt of [0, 1500, 2900, 3200, 3300]) expect(flumeAt(s, { launching: true, lt, plan: P })).toEqual({ at: lt, through: false, exit: 0 });
    expect(flumeAt(s, { launching: false, lt: 0, plan: P }).through).toBe(false);
  });

  it('in a cruise, dives on at the launch’s pace from where its time stands, then is through', () => {
    const s = fresh();
    const span = P.peak - P.cruise;
    expect(flumeAt(s, { launching: true, lt: P.cruise, plan: P, cruise: 0 })).toEqual({ at: P.cruise, through: false, exit: 0 });
    expect(flumeAt(s, { launching: true, lt: P.cruise, plan: P, cruise: span / 2 }).at).toBe(P.cruise + span / 2);
    expect(flumeAt(s, { launching: true, lt: P.cruise, plan: P, cruise: span }).through).toBe(true);
    // (and stays through, the far mouth still far)
    expect(flumeAt(s, { launching: true, lt: P.cruise, plan: P, cruise: 9000 })).toEqual({ at: P.peak, through: true, exit: 0 });
  });

  it('after a cruise it was through, brings the far mouth in from nothing to all of it at the flash', () => {
    const s = fresh();
    flumeAt(s, { launching: true, lt: P.cruise, plan: P, cruise: 5000 });
    const at = (lt) => flumeAt(s, { launching: true, lt, plan: P, cruised: true });
    expect(at(P.cruise).exit).toBe(0);
    expect(at((P.cruise + P.peak) / 2).exit).toBeCloseTo(0.5);
    expect(at(P.peak)).toEqual({ at: P.peak, through: true, exit: 1 });
  });

  it('after a cruise over before it got through, finishes the dive from where it got to, with no jump back', () => {
    const s = fresh();
    const span = P.peak - P.cruise;
    flumeAt(s, { launching: true, lt: P.cruise, plan: P, cruise: span / 4 });
    const at = (lt) => flumeAt(s, { launching: true, lt, plan: P, cruised: true });
    expect(at(P.cruise)).toEqual({ at: P.cruise + span / 4, through: false, exit: 0 });
    expect(at(P.peak).at).toBe(P.peak);
    // a launch begun again starts clean
    flumeAt(s, { launching: false, lt: 0, plan: P });
    expect(s).toEqual({ in: 0, cut: null });
  });
});
